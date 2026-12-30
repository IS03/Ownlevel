import { useEffect, useRef, useState, type ComponentProps, type RefObject } from 'react';
import { sleepNightCaption } from '../../../../src/lib/daily-metrics/sleep-night';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon, AppSheet, AppText, Button, GlassSurface, PressFeedback, useAppSheetDismiss, useOwnlevelTheme, brandTokens, type AppIconName, DoneTextInput, SheetWithConfirm } from '@/design-system';
import type { NutritionDayMetric } from '@/api/nutrition-day';
import { triggerHaptic } from '@/platform/haptics';
import { ExerciseSegmented } from '@/training/exercise-segmented';
import type { DayWriteController, DayWriteState } from './day-write-controller';
import { metricValue } from './day-details';
import { findDayMetric, metricEntryCandidate, metricRaw, type MetricEntryAction, type MetricEntryMode } from './metric-entry-model';
import { metricInputValue, type DayWriteDraft, type MetricInput } from './day-write-model';
import { MetricDuration } from './metric-duration';

function SheetControl({ label, icon, disabled, accent, pending, onPress }: {
  label: string; icon: 'close' | 'checkmark'; disabled: boolean; accent?: boolean; pending?: boolean; onPress: () => void;
}) {
  const { colors } = useOwnlevelTheme();
  // The press response lives inside the glass: the glass itself is never scaled or faded (Diseño 2.0).
  return <GlassSurface interactive style={[styles.control, accent && { backgroundColor: colors.action }, disabled && !pending && { opacity: 0.4 }]}>
    <PressFeedback variant="control" radius={brandTokens.radius.full} surface={accent ? 'fill' : 'default'} accessibilityLabel={label} accessibilityRole="button" accessibilityState={{ disabled, busy: pending }} disabled={disabled} onPress={onPress} style={styles.controlHit}>
      {pending ? <ActivityIndicator color={accent ? colors.onAction : colors.text} /> : <AppIcon name={icon} color={accent ? colors.onAction : colors.text} size={20} />}
    </PressFeedback>
  </GlassSurface>;
}
/** iOS moves a constant-size sheet with the keyboard, never an animated layout spacer. */
function KeyboardMetricSheet(props: ComponentProps<typeof AppSheet>) {
  const insets = useSafeAreaInsets();
  return <AppSheet {...props} nativeKeyboard keyboardInset={Math.max(insets.bottom, 16) - 8} />;
}
type MetricPreparation = {
  date: string;
  metric: Pick<NutritionDayMetric, 'label' | 'valueType' | 'unit' | 'systemKey'> & { icon?: AppIconName };
  error?: string;
  onRetry?: () => void;
  onDismissStart: () => void;
};

export function MetricEntrySheet({ id, controller, state, onClose, preparation, reserveBody = false, initial }: {
  id: string; controller: DayWriteController; state: DayWriteState; onClose: () => void;
  preparation?: MetricPreparation; reserveBody?: boolean;
  /** A total to start from, in replace mode: visible, editable and saved only with Guardar. */
  initial?: number;
}) {
  const draft = state.draft;
  const metric = preparation?.metric ?? (draft?.kind === 'metrics' ? findDayMetric(draft.baseline, id) : undefined);
  const date = preparation?.date ?? draft?.baseline.date;
  const { colors } = useOwnlevelTheme();
  const input = useRef<TextInput>(null);
  if (!date || !metric) return null;
  const duration = metric.valueType === 'duration';
  const running = !preparation && (state.phase === 'pending' || (state.phase === 'confirmed' && !state.message));
  const props = { dismissKeyboardOnClose: true, locked: running, onClose, closeLabel: 'Cerrar carga de métrica', style: { backgroundColor: colors.background, maxHeight: '90%' as const } };
  const beforeDismiss = preparation ? (proceed: () => void) => {
    preparation.onDismissStart();
    proceed();
  } : undefined;
  const content = preparation
    ? <PreparingMetricForm preparation={preparation} />
    : <MetricForm id={id} controller={controller} state={state} input={input} reserveBody={reserveBody} initial={initial} />;
  const key = `${date}:${id}`;
  if (reserveBody) {
    return <ReservedMetricSheet key={key} {...props} duration={duration} input={input} beforeDismiss={beforeDismiss}
      canFocus={!preparation && !state.intent && ['idle', 'conflict'].includes(state.phase)}>{content}</ReservedMetricSheet>;
  }
  const Sheet = Platform.OS === 'ios' && !duration && !preparation ? KeyboardMetricSheet : AppSheet;
  return <Sheet key={key} {...props} beforeDismiss={beforeDismiss}>{content}</Sheet>;
}

/** UIKit's keyboard sheet waits for an input to open. Inicio presents the same AppSheet before the field exists. */
function ReservedMetricSheet({ duration, canFocus, input, beforeDismiss, style, ...props }: ComponentProps<typeof AppSheet> & {
  duration: boolean; canFocus: boolean; input: RefObject<TextInput | null>;
}) {
  const { height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { layout, space, typeScale } = brandTokens;
  const [shown, setShown] = useState(false);
  const [keyboardOverlap, setKeyboardOverlap] = useState(0);
  const focused = useRef(false);
  const leaving = useRef(false);
  const followsKeyboard = Platform.OS === 'ios' && !duration;
  useEffect(() => {
    if (!followsKeyboard) return;
    const change = Keyboard.addListener('keyboardWillChangeFrame', event => {
      // Clear the margin on keyboard dismissal so the sheet can finish its exit below the window.
      Keyboard.scheduleLayoutAnimation(event);
      setKeyboardOverlap(Math.max(0, height - event.endCoordinates.screenY));
    });
    return () => change.remove();
  }, [followsKeyboard, height]);
  useEffect(() => {
    if (duration || !shown || !canFocus || focused.current || leaving.current || !input.current) return;
    focused.current = true;
    input.current.focus();
  }, [canFocus, duration, input, shown]);
  // Reserve space for the title, mode and preview even before the read. Extra rows scroll inside the same sheet.
  const fieldHeight = duration ? layout.rowHeight * 5 : typeScale.heroNumber.lineHeight;
  const preferredHeight = fieldHeight + (layout.minTouch + typeScale.footnote.lineHeight) * Math.max(1, fontScale)
    + layout.rowHeight + space.xxxl + space.xxl + space.xl;
  const maxHeight = Math.max(0, Math.min(height * 0.9, height - insets.top - keyboardOverlap));
  return <AppSheet {...props} testID="nutrition-metric-editor" onShow={() => setShown(true)} beforeDismiss={proceed => {
    if (leaving.current) return;
    leaving.current = true;
    if (beforeDismiss) beforeDismiss(proceed);
    else proceed();
  }} style={[style, { height: Math.min(preferredHeight, maxHeight), maxHeight, marginBottom: keyboardOverlap }]} />;
}

function PreparingMetricForm({ preparation }: { preparation: MetricPreparation }) {
  const dismiss = useAppSheetDismiss();
  const { colors } = useOwnlevelTheme();
  const { metric, error, onRetry } = preparation;
  return <ScrollView style={styles.reservedBody} contentContainerStyle={[styles.content, styles.preparingContent]} showsVerticalScrollIndicator={false}>
    <View style={styles.header}>
      <SheetControl label={`Cerrar ${metric.label} sin guardar`} icon="close" disabled={false} onPress={() => dismiss()} />
      <View style={[styles.title, styles.preparingTitle]}>
        {metric.icon ? <AppIcon name={metric.icon} color={colors.textMuted} /> : null}
        <AppText accessibilityRole="header" variant="headline" style={styles.center}>{metric.label}</AppText>
      </View>
      <View style={styles.control} />
    </View>
    {error ? <View style={[styles.status, styles.preparingStatus]}>
      <AppText accessibilityRole="alert" style={styles.center}>{error}</AppText>
      {onRetry ? <Button label="Reintentar" variant="quiet" onPress={onRetry} /> : null}
    </View> : <View testID="nutrition-metric-preparing" style={[styles.status, styles.preparingStatus]}>
      <ActivityIndicator color={colors.textMuted} />
      <AppText accessibilityLiveRegion="polite" muted variant="footnote" style={styles.center}>Cargando el valor del día…</AppText>
    </View>}
  </ScrollView>;
}

/** What the person typed and how («Sumar» or «Reemplazar»), by the draft it was sent as: the sheet leaves with the write (#1038), and a
 * refusal brings it back as it was. */
const sent = new WeakMap<DayWriteDraft, { action: MetricEntryAction; raw: MetricInput }>();

/** Sent without this sheet (a tap on Inicio, «Deshacer»): it opens with the value that was about to be written, never empty. */
function entered(draft: DayWriteDraft, metric: NutritionDayMetric): { action: MetricEntryAction; raw: MetricInput } | undefined {
  const raw = draft.metrics[metric.id], value = raw && metricInputValue(raw, metric.valueType);
  return value === undefined || value === metric.value ? undefined : { action: value === null ? 'clear' : 'replace', raw };
}

function MetricForm({ id, controller, state, input, reserveBody, initial }: { id: string; controller: DayWriteController; state: DayWriteState; input: RefObject<TextInput | null>; reserveBody: boolean; initial?: number }) {
  const draft = state.draft!, data = draft.baseline, metric = findDayMetric(data, id)!;
  const { colors } = useOwnlevelTheme(), insets = useSafeAreaInsets(),dismiss=useAppSheetDismiss();
  const onClose=()=>dismiss();
  const [back] = useState(() => sent.get(draft) ?? entered(draft, metric));
  const [action, setAction] = useState<MetricEntryAction>(back?.action ?? (metric.value === null || initial !== undefined ? 'replace' : 'add'));
  const mode = action === 'add' ? 'add' : 'replace';
  const duration = metric.valueType === 'duration';
  const { fontScale } = useWindowDimensions();
  // A typed number starts empty with a grey "0" behind it: typing 500 gives 500, never 0500.
  // Durations keep their wheels at 0 h 0 min when there is something to add to.
  const [raw, setRaw] = useState<MetricInput>(() => back?.raw ?? metricRaw(initial ?? (duration && metric.value !== null ? 0 : null), duration));
  // The duration sheet covers the tab bar, so only the window's home indicator is below it (#400, as #358): inside a
  // tab the screen's own inset also counts the tab bar (83 instead of 34 pt). The app is portrait-only. The keyboard
  // sheet keeps its own inset pairing with the native keyboard motion.
  const restInset = Math.max(duration || reserveBody ? initialWindowMetrics?.insets.bottom ?? insets.bottom : insets.bottom, 16);
  // Sent, or confirmed while the day is re-read: still saving for the user (no recovery choice flashing by).
  const running = state.phase === 'pending' || (state.phase === 'confirmed' && !state.message);
  const locked = !!state.intent || !['idle', 'conflict'].includes(state.phase);
  const candidate = metricEntryCandidate(data, id, action, raw);
  const dayLabel = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', weekday: 'long', day: 'numeric' }).format(new Date(`${data.date}T12:00:00Z`))
    .replace(/,/gu, '').replace(/^./u, c => c.toLocaleUpperCase('es-AR'));
  const relative = data.date === data.today ? 'hoy' : 'este día';
  const subtitle = `${dayLabel} · ${metric.value === null ? `sin dato ${relative}` : `llevás ${metricValue(metric, metric.value)}${metric.target === null ? '' : ` de ${metricValue(metric, metric.target)}`}`}`;
  useEffect(() => { if (state.phase === 'uncertain' || state.phase === 'blocked') triggerHaptic('systemError'); }, [state.phase]);
  const apply = (next: MetricInput, nextAction: MetricEntryAction, baseline = data) => {
    const nextCandidate = metricEntryCandidate(baseline, id, nextAction, next);
    const current = findDayMetric(baseline, id);
    // An invalid entry never changes the canonical draft to null or zero.
    const value = nextCandidate?.value;
    if (current && value !== undefined) {
      const canonical = metricRaw(value, current.valueType === 'duration');
      for (const field of ['value', 'hours', 'minutes'] as const) controller.changeMetric(id, field, canonical[field]);
    }
    setAction(nextAction);
    setRaw(next);
  };
  // A value that came with the request (a total) goes into the draft as if it had been typed.
  const prefilled = useRef(!!back);
  useEffect(() => {
    if (initial === undefined || prefilled.current || locked) return;
    prefilled.current = true;
    apply(metricRaw(initial, duration), 'replace');
  });
  const changeMode = (next: MetricEntryMode) => {
    if (locked) return;
    // Replace starts empty too (the current value stays visible as the grey placeholder); the keyboard stays up.
    apply(metricRaw(duration ? next === 'replace' ? metric.value : 0 : null, duration), next);
    if (!duration) input.current?.focus();
  };
  const review = () => {
    controller.reviewWithServerVersion();
    const next = controller.getSnapshot();
    if (next.phase !== 'idle' || !next.draft) return;
    apply(raw, action, next.draft.baseline);
  };
  const truth = state.truth ? findDayMetric(state.truth, id) : undefined;
  const saveDisabled = locked || state.phase !== 'idle' || !candidate?.valid;
  const blank = duration ? !raw.hours.trim() && !raw.minutes.trim() : !raw.value.trim();
  let preview = 'Ingresá un valor válido';
  if (candidate && !candidate.error) {
    preview = candidate.value === null ? 'Quedaría sin registro' : `Quedaría en ${metricValue(metric, candidate.value)}`;
  } else if (blank && action !== 'clear') {
    preview = mode === 'add' ? 'Escribí cuánto sumar'
      : duration ? metric.value === null ? `Elegí cuánto fue ${relative}. El 0 también cuenta.` : 'Elegí el nuevo valor'
      : metric.value === null ? `Escribí el valor de ${relative}` : 'Escribí el nuevo valor';
  }
  return <SheetWithConfirm><KeyboardAvoidingView enabled={Platform.OS === 'android'} behavior="height" style={reserveBody && styles.reservedBody}>
      <View style={[{ paddingBottom: restInset }, reserveBody && styles.reservedBody]} testID="nutrition-metric-sheet">
        {/* "always": a tap on the native Sumar/Reemplazar control must not drop the keyboard. */}
        <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <SheetControl label={`Cerrar ${metric.label} sin guardar`} icon="close" disabled={running} onPress={onClose} />
            <View style={styles.title}><AppText accessibilityRole="header" variant="headline" style={styles.center}>{metric.label}</AppText>
              <AppText muted numeric variant="caption" style={styles.center}>{subtitle}</AppText>
              {metric.systemKey === 'sleep' ? <AppText muted variant="caption" style={styles.center}>{sleepNightCaption(data.date, data.today)}</AppText> : null}</View>
            <SheetControl label={`Guardar ${metric.label}`} icon="checkmark" disabled={saveDisabled} accent pending={running} onPress={() => { sent.set(draft, { action, raw }); void controller.save(true); }} />
          </View>
          {metric.value !== null ? <View pointerEvents={locked ? 'none' : 'auto'} accessibilityElementsHidden={locked} style={styles.mode}>
            <ExerciseSegmented accessibilityLabel="Cómo cargar la métrica" value={mode} options={[{ value: 'add', label: `Sumar a ${relative}` }, { value: 'replace', label: 'Reemplazar' }]} onChange={changeMode} />
          </View> : null}
          {metric.valueType === 'duration' ? <MetricDuration value={raw} disabled={locked} allowEmpty={mode === 'replace' && metric.value === null} onChange={next => apply(next, mode)} />
            : <View style={[styles.numberRow, reserveBody && fontScale > 1.3 && styles.largeNumberRow]}><DoneTextInput ref={input} accessibilityLabel={`Valor de ${metric.label}`} autoFocus={!reserveBody && Platform.OS !== 'ios'} editable={!locked} keyboardType={metric.valueType === 'decimal' ? 'decimal-pad' : 'number-pad'}
              value={raw.value} placeholder={mode === 'replace' && metric.value !== null ? metricRaw(metric.value, false).value : '0'} placeholderTextColor={colors.textMuted} onChangeText={value => apply({ ...raw, value }, mode)}
              style={[styles.number, { color: colors.text }]} /><AppText muted variant="title2">{metric.unit}</AppText></View>}
          <AppText accessibilityLiveRegion="polite" muted numeric variant="footnote" style={styles.center} testID="nutrition-metric-preview">
            {preview}
          </AppText>
          {mode === 'replace' && metric.isActive && metric.value !== null && action !== 'clear' ? <Button label="Quitar el valor" variant="destructive" disabled={locked}
            onPress={() => apply(metricRaw(null, duration), 'clear')} /> : null}
          {state.errors[id] || state.errors.form ? <AppText accessibilityRole="alert">{state.errors[id] ?? state.errors.form}</AppText> : null}
          {state.message ? <AppText accessibilityLiveRegion="polite">{state.waiting?state.message:state.phase==='uncertain'?'Tu cambio sigue acá. Comprobá si se guardó.':state.phase==='confirmed'?'Se guardó. Falta actualizar el día.':state.phase==='blocked'?'No pudimos recuperar el cambio en este teléfono.':state.phase==='conflict'?'El valor cambió en otro lado. Lo que escribiste sigue acá.':state.truth?'Revisá el valor antes de guardar.':state.message}</AppText> : null}
          {state.phase === 'conflict' ? <View style={styles.status}>
            <AppText variant="headline">El valor cambió</AppText>
            <AppText numeric>{truth ? `Ahora: ${metricValue(truth, truth.value)}` : 'No pudimos confirmar el valor actual. Tu entrada sigue guardada.'}</AppText>
            <Button label="Actualizar el valor" variant="quiet" onPress={() => void controller.refreshConflict()} />
            {truth ? <Button label="Revisar lo que escribí" variant="secondary" onPress={review} /> : null}
          </View> : null}
          {['uncertain', 'confirmed', 'blocked'].includes(state.phase) && !running ? <Button label={state.waiting ? 'Comprobar el anterior' : state.intent?.receipt ? 'Actualizar el día' : 'Comprobar cambio'} onPress={() => void controller.recover()} /> : null}
        </ScrollView>
      </View>
    </KeyboardAvoidingView></SheetWithConfirm>;
}
const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' }, scrim: { backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: { maxHeight: '90%', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 8 },
  content: { padding: 16, gap: 16 }, header: { flexDirection: 'row', alignItems: 'center', gap: 12 }, mode: { marginTop: 8 },
  // Name and day sit a little above the buttons' center line.
  title: { flex: 1, gap: 4, alignSelf: 'flex-start', marginTop: -6 }, center: { textAlign: 'center' }, control: { width: 44, height: 44, borderRadius: 999, overflow: 'hidden' },
  controlHit: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  numberRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8, paddingTop: 8 },
  number: { fontSize: brandTokens.typeScale.heroNumber.fontSize, fontWeight: '700', fontVariant: ['tabular-nums'], textAlign: 'center', minWidth: 32, minHeight: 64, padding: 0 }, status: { gap: 12 },
  reservedBody: { flex: 1 },
  preparingContent: { flexGrow: 1 },
  preparingStatus: { flexGrow: 1, justifyContent: 'center' },
  preparingTitle: { alignSelf: 'center', alignItems: 'center', marginTop: 0 },
  largeNumberRow: { flexDirection: 'column', alignItems: 'center' },
});
