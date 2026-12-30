import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, StyleSheet, type TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { BODY_MEASUREMENT_LABELS, type BodyMeasurementField } from '@/api/body';
import { AppIcon, AppSheet, AppText, GlassPressTarget, PressFeedback, TextField, appIconSize, brandTokens, radius, sizes, spacing, useAppSheetDismiss, useKeyboardDone, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { haptics } from '@/platform/haptics';
import type { BodyController, BodyState } from './body-controller';
import { GUIDE_COMMON, MEASURE_GUIDES } from './body-measure-guides';
import { buildMeasurementLayout, referenceText, MEASURES, type MeasureReference, type PlannedMeasure } from './body-measure-layout';
import { formatBodyDate, formatCm } from './body-model';
import type { MeasurementEditor } from './body-storage';

const { duration, spring } = brandTokens.motion;
const ZONES = [
  { key: 'trunk', label: 'Tronco', keys: ['waist', 'abdomen', 'chest', 'hip'] },
  { key: 'arms', label: 'Brazos', keys: ['arm'] },
  { key: 'thighs', label: 'Muslos', keys: ['thigh'] },
  { key: 'calves', label: 'Pantorrillas', keys: ['calf'] },
].map(zone => {
  const measures = MEASURES.filter(m => zone.keys.includes(m.key)).map(measure => ({ measure, fields: [...measure.fields] }));
  return { ...zone, measures, fields: measures.flatMap(m => m.fields) };
});
const FIELDS = ZONES.flatMap(zone => zone.fields);
function referenceDate(date: string, today?: string) {
  const full = formatBodyDate(date);
  return date.slice(0, 4) === today?.slice(0, 4) ? full.replace(/ \d{4}$/, '') : full;
}
type FieldsContext = {
  draft: MeasurementEditor['draft']; errors: Record<string, string>;
  references: Partial<Record<BodyMeasurementField, MeasureReference>>; editable: boolean; largeText: boolean;
  today?: string;
  onChange: (field: BodyMeasurementField, value: string) => void;
  input: (field: BodyMeasurementField, node: TextInput | null) => void;
  onFocus: (field: BodyMeasurementField) => void;
  onBlur: (field: BodyMeasurementField) => void;
  onNext: (field: BodyMeasurementField) => void;
  onGuide: (measure: PlannedMeasure['measure']['key']) => void;
};

function Field({ field, ctx }: { field: BodyMeasurementField; ctx: FieldsContext }) {
  const reference = ctx.references[field];
  const label = BODY_MEASUREMENT_LABELS[field];
  const following = FIELDS[FIELDS.indexOf(field) + 1];
  // One bar per field, as in the active session (#814): iOS ties an accessory to the first input with its ID, so the fields cannot share it.
  const bar = useKeyboardDone('decimal-pad', undefined, following ? <NextField label={BODY_MEASUREMENT_LABELS[following]} onPress={() => ctx.onNext(field)} /> : undefined, true, 'label');
  return <View style={styles.field}>
    <TextField label={label} hideLabel inputRef={node => ctx.input(field, node)} value={ctx.draft[field]} onChangeText={v => ctx.onChange(field, v)} error={ctx.errors[field]}
      disabled={!ctx.editable} keyboardType="decimal-pad" placeholder="—" autoCorrect={false}
      selectTextOnFocus numeric accessibilityHint={reference ? referenceText(reference) : undefined} testID={`body-field-${field}`}
      returnKeyType={following ? 'next' : 'done'} submitBehavior="submit" onFocus={() => ctx.onFocus(field)} onBlur={() => ctx.onBlur(field)}
      onSubmitEditing={() => ctx.onNext(field)} inputAccessoryViewID={bar.id} />
    {reference ? <AppText muted numeric variant="caption">Anterior · {referenceDate(reference.date, ctx.today)}: {formatCm(reference.value)}</AppText> : null}
    {bar.accessory}
  </View>;
}

function GuideClose() {
  const dismiss = useAppSheetDismiss();
  const { colors } = useOwnlevelTheme();
  return <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel="Cerrar guía" onPress={() => dismiss()} style={styles.info}>
    <AppIcon name="close" color={colors.textMuted} />
  </PressFeedback>;
}

/** «Brazo derecho» → «Derecho», «Pantorrilla izquierda» → «Izquierda». */
function sideLabel(field: BodyMeasurementField) {
  const side = BODY_MEASUREMENT_LABELS[field].split(' ').at(-1)!;
  return side[0].toUpperCase() + side.slice(1);
}
/** Name, unit and guide on one line above the field. In a pair the region already names the measure, so only the side is shown. */
function MeasureGroup({ planned, ctx }: { planned: PlannedMeasure; ctx: FieldsContext }) {
  const { colors } = useOwnlevelTheme();
  const { measure, fields } = planned;
  // One guide per measure: at the end of the line, or next to the first name when the fields are stacked.
  const withGuide = ctx.largeText ? 0 : fields.length - 1;
  return <View style={[styles.pair, ctx.largeText && styles.stacked]} testID={`body-pair-${measure.key}`}>
    {fields.map((field, index) => <View key={field} style={[styles.field, !ctx.largeText && styles.fieldInRow]}>
      <View style={[styles.measureHeader, styles.measureLine]}>
        <AppText variant="subheadline" style={styles.measureName}>{fields.length > 1 ? sideLabel(field) : measure.label} <AppText muted variant="subheadline">cm</AppText></AppText>
        {index === withGuide ? <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel={`Cómo medir ${measure.label.toLowerCase()}`}
          style={[styles.info, styles.infoInLine]} onPress={() => ctx.onGuide(measure.key)} testID={`body-guide-${measure.key}`}>
          <AppIcon name="info" color={colors.textMuted} size={appIconSize.inline} />
        </PressFeedback> : null}
      </View>
      <Field field={field} ctx={ctx} />
    </View>)}
  </View>;
}

function RegionSection({ zone, open, filled, onToggle, ctx }: {
  zone: (typeof ZONES)[number]; open: boolean; filled: number; onToggle: () => void; ctx: FieldsContext;
}) {
  const { colors } = useOwnlevelTheme();
  const reduced = useReduceMotion();
  const { label, key, fields, measures } = zone;
  const previous = useRef(filled);
  useEffect(() => {
    if (filled === fields.length && previous.current < fields.length) haptics.selection();
    previous.current = filled;
  }, [fields.length, filled]);
  const arrow = useAnimatedStyle(() => ({
    transform: [{ rotate: withTiming(open ? '180deg' : '0deg', { duration: reduced ? 0 : duration.fast }) }],
  }));
  const layout = reduced ? undefined : LinearTransition.springify().damping(spring.damping).stiffness(spring.stiffness).mass(spring.mass);
  return <Animated.View layout={layout} style={[styles.zone, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel={`${label}, ${filled} de ${fields.length} medidas`} accessibilityState={{ expanded: open }}
      onPress={onToggle} testID={`body-region-${key}`} style={styles.region}>
      <View style={[styles.regionTitle, ctx.largeText && styles.regionTitleStacked]}>
        <AppText variant="headline" style={!ctx.largeText && styles.regionText}>{label}</AppText>
        <Animated.View key={filled} entering={FadeIn.duration(duration.fast)} style={styles.count} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {/* The ✓ goes first so the counts stay in one column, complete or not. */}
          {filled === fields.length ? <AppIcon name="checkmark" color={colors.textMuted} size={appIconSize.inline} /> : null}
          <AppText muted numeric variant="footnote">{filled} de {fields.length}</AppText>
        </Animated.View>
      </View>
      <Animated.View style={arrow}><AppIcon name="chevronDown" color={colors.textMuted} size={appIconSize.row} /></Animated.View>
    </PressFeedback>
    {open ? <Animated.View layout={layout} exiting={FadeOut.duration(duration.fast)} style={styles.regionBody}>
      <View style={[styles.measures, measures.length > 1 && !ctx.largeText && styles.grid]}>
        {measures.map((m, index) => <Animated.View key={m.measure.key} entering={FadeIn.duration(duration.fast).delay(reduced ? 0 : index * (duration.base - duration.fast) / measures.length)}
          style={measures.length > 1 && !ctx.largeText ? styles.gridCell : undefined}><MeasureGroup planned={m} ctx={ctx} /></Animated.View>)}
      </View>
    </Animated.View> : null}
  </Animated.View>;
}

export function MeasurementFields({ editor, state, controller, editable, initialField }: { editor: MeasurementEditor; state: BodyState; controller: BodyController; editable: boolean; initialField?: BodyMeasurementField }) {
  const { fontScale, width } = useWindowDimensions();
  const { draft, baseline, mode } = editor;
  const { measurements, measurementsCursor, overview } = state.read;
  const editedId = baseline?.id ?? null, today = overview?.today;
  // Pure derivation from what the controller already loaded; recomputed when the draft date changes, with no network.
  const layout = useMemo(() => buildMeasurementLayout({ history: measurements, hasMore: measurementsCursor !== null, selectedDate: draft.date, editedId, mode, today }),
    [measurements, measurementsCursor, draft.date, editedId, mode, today]);
  const hasValue = (field: BodyMeasurementField) => draft[field].trim() !== '';
  const [openKey, setOpenKey] = useState(() => ZONES.find(zone => initialField && zone.fields.includes(initialField))?.key
    ?? (mode === 'edit' ? ZONES.find(zone => zone.fields.some(hasValue))?.key : undefined) ?? 'trunk');
  const [focused, setFocused] = useState<BodyMeasurementField | null>(null);
  const [requested, setRequested] = useState<BodyMeasurementField | null>(null);
  const [guide, setGuide] = useState<PlannedMeasure['measure']['key'] | null>(null);
  const inputs = useRef<Partial<Record<BodyMeasurementField, TextInput>>>({});
  useEffect(() => {
    const invalid = ZONES.find(zone => zone.fields.some(field => state.errors[field]));
    if (!invalid) return;
    const frame = requestAnimationFrame(() => setOpenKey(invalid.key));
    return () => cancelAnimationFrame(frame);
  }, [state.errors]);
  useEffect(() => {
    if (!requested || !editable) return;
    const frame = requestAnimationFrame(() => {
      inputs.current[requested]?.focus();
      setRequested(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [editable, requested]);
  const next = (field: BodyMeasurementField) => {
    const following = FIELDS[FIELDS.indexOf(field) + 1];
    if (!following) { Keyboard.dismiss(); setFocused(null); return; }
    const zone = ZONES.find(item => item.fields.includes(following));
    if (zone) setOpenKey(zone.key);
    setRequested(following);
  };
  const ctx: FieldsContext = { draft, errors: state.errors, references: layout.references, editable, today, largeText: fontScale > 1.3 || width < 375,
    onChange: (field, value) => { setOpenKey(ZONES.find(zone => zone.fields.includes(field))?.key ?? openKey); controller.change(field, value); },
    input: (field, node) => { if (node) inputs.current[field] = node; else delete inputs.current[field]; },
    onFocus: setFocused, onNext: next,
    onBlur: field => setFocused(current => current === field ? null : current),
    onGuide: key => { Keyboard.dismiss(); setGuide(key); } };
  return <View style={styles.root} testID="body-measure-fields">
    {ZONES.map(zone => {
      const filled = zone.fields.filter(hasValue).length;
      const open = openKey === zone.key;
      return <RegionSection key={zone.key} zone={zone} open={open} filled={filled} ctx={ctx} onToggle={() => {
        setOpenKey(open ? '' : zone.key);
        if (!open && editable) setRequested(zone.fields[0]);
        else if (focused && zone.fields.includes(focused)) { Keyboard.dismiss(); setFocused(null); }
      }} />;
    })}
    {guide ? <GuideSheet measure={guide} onClose={() => setGuide(null)} /> : null}
  </View>;
}

function GuideSheet({ measure, onClose }: { measure: PlannedMeasure['measure']['key']; onClose: () => void }) {
  const { colors } = useOwnlevelTheme();
  const guide = MEASURE_GUIDES[measure];
  return <AppSheet onClose={onClose} closeLabel="Cerrar guía" style={{ backgroundColor: colors.background }}>
    <View style={styles.guideBody} testID={`body-guide-${measure}-text`}>
      <View style={styles.measureHeader}><AppText variant="headline">{guide.title}</AppText><GuideClose /></View>
      {guide.steps.map(step => <AppText key={step}>{step}</AppText>)}
      <AppText muted variant="footnote">{GUIDE_COMMON}</AppText>
    </View>
  </AppSheet>;
}

/** Next to «Listo»: goes on to the following measure, opening its zone if needed. */
function NextField({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useOwnlevelTheme();
  return <GlassPressTarget height={sizes.touchTarget} radius={sizes.touchTarget / 2} accessibilityRole="button" accessibilityLabel="Siguiente medida" accessibilityHint={`Pasa a ${label}`}
    onPress={onPress} style={styles.next} glassStyle={styles.nextFace}><AppText variant="headline" style={{ color: colors.primary }}>Siguiente</AppText></GlassPressTarget>;
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  gridCell: { width: '47%', flexGrow: 1 },
  zone: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: brandTokens.layout.cardPadding, paddingVertical: spacing.xs },
  pair: { flexDirection: 'row', gap: spacing.md },
  stacked: { flexDirection: 'column' },
  field: { gap: spacing.xs },
  fieldInRow: { flex: 1, minWidth: 0 },
  region: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.touchTarget, borderRadius: radius.card },
  regionTitle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  regionTitleStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: spacing.xs },
  regionText: { flex: 1 },
  count: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  // With the zone's own padding it adds up to the card padding below.
  regionBody: { paddingTop: spacing.xs, paddingBottom: brandTokens.layout.cardPadding - spacing.xs },
  measures: { gap: spacing.md },
  measureHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  /** One height with or without the guide, so both sides of a pair line up. */
  measureLine: { flexWrap: 'nowrap', minHeight: sizes.touchTarget - spacing.sm * 2 },
  measureName: { flexShrink: 1 },
  // The 44 pt target reaches past the line, so it neither pushes the field down nor pulls the icon in from its edge.
  infoInLine: { marginVertical: -spacing.sm, marginRight: (appIconSize.inline - sizes.touchTarget) / 2 },
  info: { minWidth: sizes.touchTarget, minHeight: sizes.touchTarget, alignItems: 'center', justifyContent: 'center' },
  guideBody: { gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xxl },
  next: { alignSelf: 'flex-start' },
  nextFace: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
});
