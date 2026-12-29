import { memo, type ComponentProps, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { FadeIn, FadeInUp, FadeOut, LinearTransition, ReduceMotion, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { RepsRange, RoutineDetail } from '@/api/routine-editor';
import { AppIcon, AppText, GlassSurface, PressFeedback, SheetWithConfirm, TextField, brandTokens, motionDurations, radius, spacing, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { setOrdinal, TIME_MODE } from './active-session-model';
import { addSet, exerciseIdentity, removeSet, routineKnowsSetKinds, toggleAdjustment, toggleRoutineSetKind, type TargetsDraft } from './routine-editor-model';
import { RoutineEditorSheet } from './routine-editor-sheet';
import { RoutineRepsRangePicker } from './routine-reps-range-picker';
import { RoutineRestPicker } from './routine-rest-picker';
import { RoutineSheetButton } from './routine-sheet-button';
import { SessionGlassButton } from './session-glass-button';
import { repsGoalLabel } from './session-today-model';
import { weightModeUnit } from './history-model';

/** The load column by what the exercise records in it (#645 seconds, ingot stacks): title on screen and how it is spoken. */
const LOAD_COLUMN: Record<string, { title: string; spoken: string }> = { kg: { title: 'KG', spoken: 'peso' }, placas: { title: 'PLACAS', spoken: 'placas' }, s: { title: 'SEG', spoken: 'segundos' } };

const PreparedRestPicker = memo(RoutineRestPicker, (before, after) => before.disabled === after.disabled && before.onChange === after.onChange
  && before.draft.restMin === after.draft.restMin && before.draft.restMax === after.draft.restMax);

export function RoutineTargetsSheet({ item, draft, dirty, pending, errors, onChange, onSave, onClose, onHistory, open, onDismissed }: {
  open: boolean; onDismissed: () => void; item: RoutineDetail['items'][number]; draft: TargetsDraft; dirty: boolean; pending: boolean; errors: Record<string, string>;
  onChange: (draft: TargetsDraft) => void; onSave: () => void; onClose: () => void; onHistory: () => void;
}) {
  const { colors } = useOwnlevelTheme();
  const reduceMotion = useReduceMotion();
  const scroll = useRef<ScrollView>(null), notesFocused = useRef(false);
  const revealNotes = useCallback(() => { if (notesFocused.current) scroll.current?.scrollToEnd({ animated: !reduceMotion }); }, [reduceMotion]);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', revealNotes);
    return () => show.remove();
  }, [revealNotes]);
  // Local presentation IDs survive deleting a middle row; they never enter the payload.
  const [setKeys, setSetKeys] = useState(() => draft.sets.map((_, index) => index));
  const nextSetKey = useRef(draft.sets.length);
  const [addedSet, setAddedSet] = useState<number | null>(null);
  const append = () => {
    if (pending || draft.sets.length >= 50) return;
    const key = nextSetKey.current++;
    setSetKeys(keys => [...keys, key]); setAddedSet(key); onChange(addSet(draft));
  };
  const remove = (index: number) => {
    if (pending || draft.sets.length <= 1) return;
    setSetKeys(keys => keys.filter((_, position) => position !== index)); onChange(removeSet(draft, index));
  };
  // #537: a warm-up is marked from the row's swipe, next to «Quitar»; only when the server knows kinds.
  const kinds = routineKnowsSetKinds(draft);
  const toggleKind = (index: number) => { if (!pending && kinds) onChange(toggleRoutineSetKind(draft, index)); };
  const updateSet = (index: number, field: 'targetWeightKg' | 'targetReps', value: string) =>
    onChange({ ...draft, sets: draft.sets.map((set, position) => position === index ? { ...set, [field]: value } : set) });
  // With large text the two values of a set go one under the other, each with its own title.
  const large = useWindowDimensions().fontScale > 1.3;
  const timed = item.exercise.weightMode === TIME_MODE;
  const load = LOAD_COLUMN[weightModeUnit(item.exercise.weightMode) ?? 'kg']!;
  // #994: the range is a reference for every set, so it is also read where the reps are typed.
  const range = timed ? undefined : draft.repsRange;
  const columns = [
    { field: 'targetWeightKg', title: load.title, spoken: load.spoken, keyboard: 'decimal-pad' },
    { field: 'targetReps', title: range ? `REPS · ${repsGoalLabel(range)}` : 'REPS', spoken: 'reps', keyboard: 'number-pad' },
  ] as const;
  return <RoutineEditorSheet open={open} onDismissed={onDismissed} pending={pending} dirty={dirty} onClose={onClose}>
    <SheetWithConfirm><View style={styles.root} testID="routine-targets-sheet">
      <View style={styles.header}>
        <RoutineSheetButton label="Cerrar ejercicio" icon="close" onPress={onClose} disabled={pending} />
        <GlassSurface interactive style={styles.history}>
          <PressFeedback variant="control" radius={radius.full} accessibilityLabel="Historial del ejercicio" accessibilityRole="button" disabled={pending} onPress={onHistory} style={styles.history}>
            <AppIcon name="clock" color={colors.textMuted} size={20} /><AppText variant="body">Historial</AppText>
          </PressFeedback>
        </GlassSurface>
        <RoutineSheetButton label={pending ? 'Guardando…' : 'Guardar objetivos'} icon="checkmark" accent pending={pending} disabled={pending || !dirty} onPress={onSave} />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} ref={scroll} automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={styles.content}>
        <View style={styles.identity}><AppText accessibilityRole="header" variant="title2">{item.exercise.name}</AppText>
          {exerciseIdentity(item.exercise) ? <AppText muted variant="subheadline">{exerciseIdentity(item.exercise)}</AppText> : null}</View>
        <View style={styles.table}>
          {large ? null : <View style={styles.setRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <AppText muted style={styles.number} variant="caption">#</AppText>
            <View style={styles.fields}>{columns.map(column => <AppText key={column.field} muted numeric style={styles.cell} variant="caption">{column.title}</AppText>)}</View>
          </View>}
          {draft.sets.map((set, index) => { const ordinal = setOrdinal(draft.sets, index), label = ordinal.warmup ? 'Calentamiento' : `Serie ${ordinal.number}`;
            return <Animated.View key={setKeys[index]} style={styles.setGap}
            entering={addedSet === setKeys[index] ? (reduceMotion ? FadeIn.duration(motionDurations.fast) : FadeInUp.duration(motionDurations.base)) : undefined}
            exiting={FadeOut.duration(motionDurations.fast)} layout={reduceMotion ? undefined : LinearTransition.duration(motionDurations.base)}>
            <Swipeable enabled={!pending && (draft.sets.length > 1 || kinds)} overshootRight={false}
            animationOptions={{ ...brandTokens.motion.spring, reduceMotion: ReduceMotion.System }} childrenContainerStyle={{ backgroundColor: colors.background }}
            renderRightActions={() => <View style={styles.actions}>
              {kinds ? <PressFeedback variant="control" radius={radius.button} accessibilityLabel={ordinal.warmup ? `Marcar ${label.toLocaleLowerCase('es-AR')} como serie de trabajo` : `Marcar ${label.toLocaleLowerCase('es-AR')} como calentamiento`}
                accessibilityRole="button" disabled={pending} onPress={() => toggleKind(index)}
                style={[styles.remove, { backgroundColor: colors.brandSubtle }]}>
                <AppText variant="footnote" style={{ color: colors.primary }}>{ordinal.warmup ? 'Serie de trabajo' : 'Calentamiento'}</AppText></PressFeedback> : null}
              <PressFeedback variant="control" radius={radius.button} accessibilityLabel={`Quitar ${label.toLocaleLowerCase('es-AR')}`} accessibilityRole="button" disabled={pending || draft.sets.length <= 1}
                onPress={() => remove(index)} style={[styles.remove, { backgroundColor: colors.danger, opacity: draft.sets.length <= 1 ? 0.4 : 1 }]}>
                <AppIcon name="trash" color={colors.onPrimary} size={17} /><AppText variant="footnote" style={{ color: colors.onPrimary }}>Quitar</AppText></PressFeedback>
            </View>}>
            <View style={styles.setRow} testID={`routine-set-${index + 1}`}>
              {/* A warm-up shows «C» in grey; the working sets keep 1, 2, 3. */}
              <View style={styles.ordinal}><AppText muted numeric style={styles.number} variant="footnote" accessibilityLabel={label}>{ordinal.warmup ? 'C' : ordinal.number}</AppText></View>
              <View style={large ? styles.fieldsStacked : styles.fields}>
                {columns.map(({ field, title, spoken, keyboard }) => <TextField key={field} label={title} accessibilityLabel={`${label}, ${spoken}`}
                  hideLabel={!large} numeric disabled={pending} keyboardType={keyboard} selectTextOnFocus placeholder="—"
                  value={set[field]} onChangeText={value => updateSet(index, field, value)} error={errors[`sets.${index}.${field}`]}
                  style={large ? undefined : styles.cell} inputStyle={errors[`sets.${index}.${field}`] ? styles.inputInvalid : styles.input} />)}
              </View>
            </View>
          </Swipeable></Animated.View>; })}
          <Animated.View layout={reduceMotion ? undefined : LinearTransition.duration(motionDurations.base)}>
            <SessionGlassButton label="+ Agregar serie" accessibilityLabel="Agregar serie" disabled={pending || draft.sets.length >= 50} onPress={append} />
          </Animated.View>
        </View>
        {/* #994: only when the server knows ranges, and only for sets counted in reps. */}
        {draft.repsRange !== undefined && item.exercise.weightMode !== TIME_MODE ? <RangeSection range={draft.repsRange} pending={pending} onChange={repsRange => onChange({ ...draft, repsRange })} /> : null}
        <RestSection draft={draft} pending={pending} onChange={onChange} error={errors.rest} />
        <View style={styles.group}>
          <AppText variant="headline" accessibilityLabel={draft.nextAdjustment === 'custom' ? 'Próxima vez. Ajuste personalizado anterior conservado.' : undefined}>Próxima vez</AppText>
          <View style={styles.adjustments}>
            {([['increase_weight', 'Más peso'], ['increase_reps', 'Más reps']] as const).map(([value, label]) => <AdjustmentButton key={value} label={label}
              selected={draft.nextAdjustment === value} pending={pending} onPress={() => onChange({ ...draft, nextAdjustment: toggleAdjustment(draft.nextAdjustment, value) })} />)}
          </View>
        </View>
        <TextField label="Notas" hideLabel accessibilityLabel="Observaciones del ejercicio" placeholder="Notas: técnica, agarre o posición" multiline disabled={pending}
          onFocus={() => { notesFocused.current = true; if (Keyboard.isVisible()) revealNotes(); }} onBlur={() => { notesFocused.current = false; }}
          value={draft.notes} onChangeText={value => onChange({ ...draft, notes: value })} error={errors.notes} />
        {errors.write ? <AppText accessibilityRole="alert" style={{ color: colors.danger }} variant="footnote">{errors.write}</AppText> : null}
      </ScrollView>
    </View></SheetWithConfirm>
  </RoutineEditorSheet>;
}
function AdjustmentButton({ label, selected, pending, onPress }: { label: string; selected: boolean; pending: boolean; onPress: () => void }) {
  const { colors } = useOwnlevelTheme();
  const selection = useSharedValue(selected ? 1 : 0);
  useEffect(() => { selection.value = withTiming(selected ? 1 : 0, { duration: motionDurations.fast }); }, [selected, selection]);
  const animatedStyle = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(selection.value, [0, 1], [colors.surface, colors.brandSubtle]),
    borderColor: interpolateColor(selection.value, [0, 1], [colors.border, colors.primary]) }));
  return <Animated.View style={[styles.adjustment, animatedStyle]}><PressFeedback variant="control" radius={radius.button} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled: pending }} disabled={pending}
    onPress={onPress} style={styles.adjustmentContent}>
    <Animated.View key={selected ? 'selected' : 'clear'} entering={FadeIn.duration(motionDurations.fast)} exiting={FadeOut.duration(motionDurations.fast)}>
      <AppIcon name={selected ? 'checkmark' : 'plus'} size={17} color={selected ? colors.primary : colors.textMuted} />
    </Animated.View>
    <AppText style={{ color: selected ? colors.primary : colors.text }} variant="headline">{label}</AppText>
  </PressFeedback></Animated.View>;
}
function RestSection({ draft, pending, onChange, error }: { draft: TargetsDraft; pending: boolean; onChange: (draft: TargetsDraft) => void; error?: string }) {
  const latest = useRef({ draft, onChange }); useLayoutEffect(() => { latest.current = { draft, onChange }; });
  const changeRest = useCallback((next: TargetsDraft) => latest.current.onChange({ ...latest.current.draft, restMin: next.restMin, restMax: next.restMax }), []);
  return <WheelSection icon="clock" title="Descanso" action="Cambiar descanso" value={draft.restMin || draft.restMax ? `${draft.restMin || '—'} – ${draft.restMax || '—'}` : 'Sin descanso'} pending={pending} error={error}>
    <PreparedRestPicker draft={draft} disabled={pending} onChange={changeRest} />
  </WheelSection>;
}
/** #994 · A reference for the whole exercise: the reps of each set above stay as they are. */
function RangeSection({ range, pending, onChange }: { range: RepsRange | null; pending: boolean; onChange: (range: RepsRange | null) => void }) {
  return <WheelSection icon="repeat" title="Rango de reps" action="Cambiar rango de repeticiones" value={range ? repsGoalLabel(range) : 'Sin rango'} pending={pending}>
    <RoutineRepsRangePicker range={range} disabled={pending} onChange={onChange} />
  </WheelSection>;
}
/** A row with its value that opens the wheels under it. */
function WheelSection({ icon, title, action, value, pending, error, children }: { icon: ComponentProps<typeof AppIcon>['name']; title: string; action: string; value: string; pending: boolean; error?: string; children: ReactNode }) {
  const { colors } = useOwnlevelTheme();
  const reduceMotion = useReduceMotion(), [expanded, setExpanded] = useState(false), [height, setHeight] = useState(0);
  const reveal = useSharedValue(0), angle = useSharedValue(0);
  useEffect(() => {
    reveal.value = withTiming(expanded ? 1 : 0, { duration: motionDurations.fast });
    angle.value = reduceMotion ? (expanded ? 90 : 0) : withTiming(expanded ? 90 : 0, { duration: motionDurations.fast });
  }, [expanded, reduceMotion, reveal, angle]);
  const bodyStyle = useAnimatedStyle(() => ({ height: reduceMotion ? (expanded ? height : 0) : height * reveal.value, opacity: reveal.value }));
  const arrowStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));
  return <View style={[styles.rest, { backgroundColor: colors.surface }]}>
    <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel={action} accessibilityValue={{ text: value }} accessibilityState={{ expanded, disabled: pending }} disabled={pending}
      onPress={() => { Keyboard.dismiss(); setExpanded(value => !value); }} style={styles.restRow}>
      <AppIcon name={icon} color={colors.textMuted} size={20} /><AppText style={styles.restTitle} variant="body">{title}</AppText>
      <AppText muted numeric variant="subheadline">{value}</AppText>
      <Animated.View style={arrowStyle}><AppIcon name="chevronRight" color={colors.textMuted} size={17} /></Animated.View>
    </PressFeedback>
    <Animated.View style={[styles.restWindow, bodyStyle]} pointerEvents={expanded ? 'auto' : 'none'} accessibilityElementsHidden={!expanded} importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}>
      <View style={styles.preparedRest} onLayout={event => setHeight(event.nativeEvent.layout.height)}>
        {children}
      </View>
    </Animated.View>
    {error ? <AppText accessibilityRole="alert" variant="footnote" style={{ color: colors.danger }}>{error}</AppText> : null}
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, padding: spacing.lg },
  history: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, minHeight: brandTokens.layout.minTouch, borderRadius: radius.full, paddingHorizontal: spacing.sm },
  content: { gap: spacing.xl, paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl }, identity: { gap: spacing.xs }, table: { gap: spacing.xs },
  setGap: { paddingVertical: spacing.xs }, setRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }, number: { minWidth: brandTokens.space.lg, textAlign: 'center' },
  ordinal: { minHeight: brandTokens.layout.inputHeight, justifyContent: 'center' },
  fields: { flex: 1, flexDirection: 'row', gap: spacing.xs }, fieldsStacked: { flex: 1, gap: spacing.xs },
  cell: { flex: 1, minWidth: 0, textAlign: 'center' }, input: { ...brandTokens.typeScale.title2, textAlign: 'center', paddingHorizontal: spacing.xs, borderWidth: 0 },
  // The field keeps its outline only when its value is wrong: the message alone does not say which box.
  inputInvalid: { ...brandTokens.typeScale.title2, textAlign: 'center', paddingHorizontal: spacing.xs, borderWidth: 1 },
  actions: { flexDirection: 'row', alignItems: 'center' },
  remove: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: spacing.xs, paddingHorizontal: spacing.md, marginLeft: spacing.sm, minHeight: brandTokens.layout.inputHeight, borderRadius: radius.button },
  rest: { borderRadius: radius.card, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  restRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: brandTokens.layout.minTouch, paddingVertical: spacing.sm },
  restTitle: { flex: 1 },
  restWindow: { overflow: 'hidden' }, preparedRest: { position: 'absolute', top: 0, left: 0, right: 0 },
  group: { gap: spacing.sm }, adjustments: { flexDirection: 'row', gap: spacing.xs }, adjustment: { flex: 1, borderRadius: radius.button, borderWidth: 1 },
  adjustmentContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, minHeight: brandTokens.layout.inputHeight },
});
