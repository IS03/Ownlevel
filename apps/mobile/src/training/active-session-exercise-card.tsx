import { memo, type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Keyboard, Pressable, Platform, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { AppTextInput, AppIcon, AppText, Button, GlassSurface, radius, sizes, spacing, useOwnlevelTheme, useReduceMotion, brandTokens, motionDurations, PressFeedback, useKeyboardDone } from '@/design-system';
import Animated, { FadeIn, FadeInUp, LinearTransition, ZoomIn, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { SessionNextOptions } from './session-next-options';
import { SessionNextTrigger } from './session-next-trigger';
import type { NextSessionDecision } from './session-next-options.types';
import { SessionGlassButton } from './session-glass-button';
import { haptics, triggerHaptic } from '@/platform/haptics';
import type { ActiveSessionController, ExercisePhase } from './active-session-controller';
import { appendSessionSet, completionValues, draftIncomplete, knowsSetKinds, nextReminder, removeSessionSet, resetSessionSet, setOrdinal, setProgress, SET_STEPS, stepSetValue, stopwatchSeconds, TIME_MODE, toggleSetKind, type SessionExerciseDraft } from './active-session-model';
import { SessionRestDuration } from './session-rest-duration';
import { restSeconds } from './active-session-model';
import { loadColumn, weightModeUnit } from './history-model';
import { usesPlates } from './plates';
import { repsGoalLabel, spokenLoad, usableRange } from './session-today-model';
import { SessionPlates } from './session-plates';
import { LoadStepMenu } from './load-step-menu';
import { LOAD_STEP_UNSAVED, useLoadStep } from './load-step-storage';
import { formatRest, muscleGroupLabel } from './exercise-library-model';
import { SessionNoteSheet } from './active-session-sheets';
import { ExerciseVariantRow } from './exercise-variant';
import { sessionRecord, type SessionRecord } from './session-record';
import type { RecordReferenceBlock } from '../../../../src/lib/mobile-api/training-record-reference';
import type { ExerciseConfigurationJournal } from '@/api/training-exercise-configuration';
import { NativeDragHandle, NativeReorderItem, NativeReorderList, NativeSwipeActions } from './session-native-interactions';

const statusLabels: Partial<Record<ExercisePhase, string>> = {
  validation: 'Revisá los valores', conflict: 'Cambio en otro dispositivo', retryable: 'No se pudo guardar', unconfirmed: 'Pendiente de conexión · Guardado sin confirmar',
   stale: 'Cambios pendientes de revisar', closed: 'Solo lectura', removed: 'Ejercicio quitado',
};
// Brand `error` only for real failures (a save that failed, invalid values). A conflict,
// a pending/unconfirmed write, a read-only or removed exercise are states to know about.
export function phaseIsFailure(phase: ExercisePhase): boolean {
  return phase === 'retryable' || phase === 'validation';
}
// Header and data rows share the same cells. Do not put flex styles on
// Text in the header and View in rows: Text measurement can change the columns.
/**
 * How far the numbers of the table follow Dynamic Type: as long as «102,25» (57 pt at the base size) is whole in its field. An iOS field
 * does not shrink its text, it cuts it, and a cut «20» reads as «2».
 */
export function setNumberScale(screenWidth: number, timed: boolean): number {
  const row = screenWidth - 2 * spacing.lg - sizes.touchTarget;
  const column = timed ? (row - sizes.touchTarget - 4 * spacing.sm) / 3 : (row - sizes.touchTarget - 4 * spacing.sm) / 2;
  return Math.max(1, (column - 2 * spacing.xs - 2) / 57);
}
function SeriesColumns({ ordinal, kg, reps, stopwatch, completed, header = false }: {
  ordinal: ReactNode; kg: ReactNode; reps: ReactNode; stopwatch?: ReactNode; completed: ReactNode; header?: boolean;
}) {
  return <View style={styles.columns} accessibilityElementsHidden={header} testID={header ? 'series-column-header' : 'series-column-row'}>
    <View style={styles.ordinalColumn}>{ordinal}</View>
    <View style={styles.numericColumn}>{kg}</View>
    <View style={styles.numericColumn}>{reps}</View>
    {stopwatch ? <View style={styles.numericColumn}>{stopwatch}</View> : null}
    <View style={stopwatch ? styles.completedColumn : styles.completedWideColumn}>{completed}</View>
  </View>;
}
export const ActiveExerciseCard = memo(function ActiveExerciseCard({ controller, id, expanded, locked, refreshing = false, sessionStorageError = false, reorderDisabled = false, addToRoutineName, onToggle, onHistory, onRemove, configurations, recordReference, onSheetChange, onReveal, reveal = 0 }: {
  /** Bumped after "Usar": the set rows remount and cascade in with the copied values. */
  reveal?: number;
  controller: ActiveSessionController; id: string; expanded: boolean; locked: boolean; refreshing?: boolean; sessionStorageError?: boolean; reorderDisabled?: boolean; addToRoutineName?: string | null;
  /** #931: today's variant and the earlier marks, for the provisional record. Without either there is no trophy. */
  configurations?: ExerciseConfigurationJournal; recordReference?: readonly RecordReferenceBlock[]; onSheetChange?: (id: string, open: boolean) => void; onReveal?: (id: string, top: number) => void;
  onToggle: (id: string) => void; onHistory: (id: string) => void; onRemove: (id: string, name: string) => void;
}) {
  const subscribe = useCallback((listener: () => void) => controller.subscribeExercise(id, listener), [controller, id]);
  const get = useCallback(() => controller.getExercise(id), [controller, id]);
  const state = useSyncExternalStore(subscribe, get, get);
  const { colors } = useOwnlevelTheme();
  const loadStep = useLoadStep(state?.exercise.exerciseId, state?.exercise.weightModeSnapshot ?? null);
  const { fontScale, width: screenWidth } = useWindowDimensions(), large = fontScale > 1.3, numberScale = setNumberScale(screenWidth, state?.exercise.weightModeSnapshot === TIME_MODE);
  const [noteOpen, setNoteOpen] = useState(false), [durationOpen, setDurationOpen] = useState(false), [dialogOpen, setDialogOpen] = useState(false), [platesOpen, setPlatesOpen] = useState(false);
  const card = useRef<View>(null);
  const [nextOpen, setNextOpen] = useState(false);
  const [nextRequest, setNextRequest] = useState(0);
  useEffect(() => { onSheetChange?.(id, noteOpen || nextOpen || durationOpen || dialogOpen || platesOpen); return () => onSheetChange?.(id, false); }, [id, noteOpen, nextOpen, durationOpen, dialogOpen, platesOpen, onSheetChange]);
  const [addedSet, setAddedSet] = useState<string | null>(null);
  const reducedMotion = useReduceMotion();
  const pendingSet = state?.draft.sets.find(set => !set.isCompleted)?.localId;
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: withTiming(expanded ? '90deg' : '0deg', { duration: reducedMotion ? 0 : 220 }) }] }), [expanded, reducedMotion]);
  const enabled = expanded && !locked && !!state && state.phase !== 'closed' && state.phase !== 'removed';
  const [previousEnabled, setPreviousEnabled] = useState(enabled);
  if (previousEnabled !== enabled) {
    setPreviousEnabled(enabled);
    if (!enabled) { setNextOpen(false); setAddedSet(null); }
  }
  const timer = useSyncExternalStore(controller.subscribeTimer, controller.getTimer, controller.getTimer);
  useSyncExternalStore(configurations?.subscribe ?? subscribeNothing, configurations?.getSnapshot ?? readNothing, configurations?.getSnapshot ?? readNothing);
  const tapHeader = useCallback(() => { Keyboard.dismiss(); haptics.selection(); onToggle(id); }, [id, onToggle]);
  if (!state) return null;
  const { exercise, draft } = state;
  const editable = !locked && controller.canEdit(id);
  const contextual = !locked && state.storageReady && state.phase !== 'closed' && state.phase !== 'removed';
  const canDiscard = state.dirty || state.stale;
  // A value cleared while typing (an empty rep in a ticked set) is not an error yet: it is only said once the exercise is
  // folded, and finishing names it. A rejection from the server is always shown.
  const editingIncomplete = expanded && state.phase === 'validation' && draftIncomplete(draft);
  const completion = setProgress(draft);
  const reminder = nextReminder(exercise);
  const timed = exercise.weightModeSnapshot === TIME_MODE, column = loadColumn(exercise.weightModeSnapshot);
  // #994: the range the routine had when the session started, next to the pending working set. It changes no value and says nothing at the top.
  const pendingIndex = draft.sets.findIndex(set => set.localId === pendingSet), range = usableRange(exercise.repsRangeSnapshot, exercise.weightModeSnapshot);
  const pendingText = !pendingSet ? 'Series completadas' : range && !setOrdinal(draft.sets, pendingIndex).warmup ? `${pendingLabel(draft.sets, pendingIndex)} · ${repsGoalLabel(range)} reps` : pendingLabel(draft.sets, pendingIndex);
  // Only in the open exercise. A variant not read yet, or two of them in this session, gives no record.
  const variantView = expanded ? configurations?.view(id) : undefined;
  const record = expanded ? sessionRecord(exercise, draft.sets, variantView?.item && !configurations!.mixed(id) ? variantView.value : undefined, recordReference) : null;
  const identity = [exercise.muscleGroupLabelSnapshot || muscleGroupLabel(exercise.muscleGroupSnapshot), exercise.implementSnapshot, exercise.weightModeSnapshot].filter(Boolean).join(' · ');
  const discardChanges = () => {
    if (!contextual || !canDiscard || refreshing) return;
    setDialogOpen(true);
    Alert.alert('¿Descartar cambios?', 'Se descartarán los cambios de este ejercicio que todavía no están guardados.', [
         { text: 'Seguir editando', style: 'cancel', onPress: () => setDialogOpen(false) }, { text: 'Descartar cambios', style: 'destructive', onPress: () => { setDialogOpen(false); void controller.useSaved(id); } },
      ]);
  };
  const moveExercise = (direction: number) => {
    if (reorderDisabled) return;
    const ids = controller.getSnapshot().detail?.exercises.map(row => row.id) ?? [], index = ids.indexOf(id), to = index + direction;
    if (to < 0 || to >= ids.length || !controller.beginExerciseDrag()) return;
    ids.splice(index, 1); ids.splice(to, 0, id);
    void controller.dropExercises(ids).then(confirmed => { if (confirmed) haptics.selection(); });
  };
  return <View ref={card} onLayout={() => { if (expanded && onReveal) requestAnimationFrame(() => card.current?.measureInWindow((_x, top) => onReveal(id, top))); }} style={styles.card} testID={`session-exercise-${id}`}>
    <NativeSwipeActions label={exercise.nameSnapshot} disabled={!contextual} actions={[
      { label: draft.notes.trim() ? 'Editar nota' : 'Agregar nota', disabled: !editable, onPress: () => { Keyboard.dismiss(); setNoteOpen(true); } },
       ...(canDiscard ? [{ label: 'Descartar cambios', disabled: refreshing, onPress: discardChanges }] : []),
      { label: 'Quitar', destructive: true, disabled: !editable || refreshing, onPress: () => onRemove(id, exercise.nameSnapshot) },
    ]}>
    <NativeDragHandle testID={`exercise-header-${id}`} disabled={locked} accessibilityRole="button" accessibilityLabel={`${expanded ? 'Contraer' : 'Expandir'} ${exercise.nameSnapshot}`} accessibilityState={{ expanded }}
      accessibilityHint={`${reminder ? `Próxima sesión: ${reminder}. ` : ''}Mantené presionado para mover. Deslizá a la izquierda para más acciones.`}
      accessibilityActions={contextual ? [...(reorderDisabled ? [] : [{ name: 'moveUp', label: 'Mover arriba' }, { name: 'moveDown', label: 'Mover abajo' }]),
         { name: 'note', label: draft.notes.trim() ? 'Editar nota' : 'Agregar nota' }, ...(canDiscard && !refreshing ? [{ name: 'discard', label: 'Descartar cambios' }] : []), ...(refreshing ? [] : [{ name: 'remove', label: 'Quitar de la sesión' }])] : undefined}
      onAccessibilityAction={event => {
        const action = event.nativeEvent.actionName;
        if (action === 'moveUp') moveExercise(-1); else if (action === 'moveDown') moveExercise(1);
         else if (action === 'note' && editable) setNoteOpen(true); else if (action === 'discard' && !refreshing) discardChanges(); else if (action === 'remove' && editable && !refreshing) onRemove(id, exercise.nameSnapshot);
      }}
      onTap={tapHeader} style={styles.header}>
      <View style={styles.flex}>
        <AppText numberOfLines={2} variant="label" style={styles.exerciseName}>{exercise.nameSnapshot}</AppText>
        <AppText muted numberOfLines={2} variant="caption">{identity}</AppText>
        {reminder ? <View style={[styles.reminder, { backgroundColor: colors.surfaceRaised }]} accessibilityLabel={`Próxima sesión · ${reminder}`}>
          <AppText muted variant="caption">↑</AppText><AppText muted variant="caption" style={styles.flex}>Próxima sesión · {reminder}</AppText>
        </View> : null}
        {draft.notes.trim() ? <View style={styles.noteIndicator} accessibilityLabel="Este ejercicio tiene una nota">
          <AppIcon name="note" color={colors.textMuted} size={13} /><AppText muted variant="caption">Nota</AppText></View> : null}
      </View>
      {/* Done reads at a glance: a champagne pill with a check. Pending stays a quiet number on the background, never the same pill. */}
      {completion.complete ? <View testID={`exercise-progress-done-${id}`} accessibilityLabel={`Completo, ${completion.completed} de ${completion.total} series`} style={[styles.badge, styles.badgeDone, { backgroundColor: colors.brandSubtle }]}>
        <AppIcon name="checkmark" color={colors.primary} size={13} /><AppText numeric style={{ color: colors.primary, fontWeight: '600' }} variant="caption">{completion.completed}/{completion.total}</AppText></View>
        : <View testID={`exercise-progress-${id}`} accessibilityLabel={`${completion.completed} de ${completion.total} series`} style={styles.badge}><AppText numeric muted variant="caption">{completion.completed}/{completion.total}</AppText></View>}
      {/* Saving shows as «Sincronizando» in the session header: the counter and chevron never move. Failures stay below. */}
      <Animated.View style={chevron}><AppIcon name="chevronRight" color={colors.textMuted} size={15} /></Animated.View>
    </NativeDragHandle></NativeSwipeActions>
    {!(sessionStorageError && !state.storageReady) && (state.error || statusLabels[state.phase]) && !editingIncomplete ? <View style={styles.recovery}>
      <AppText accessibilityLiveRegion="polite" style={{ color: phaseIsFailure(state.phase) || !statusLabels[state.phase] ? colors.danger : colors.text }} variant="caption">{statusLabels[state.phase] ?? state.error}</AppText>
      {state.error && statusLabels[state.phase] ? <AppText accessibilityRole="alert" style={{ color: colors.danger }} variant="caption">{state.error}</AppText> : null}
      {['conflict', 'stale', 'retryable', 'unconfirmed'].includes(state.phase) ? <>
        <Button disabled={locked || refreshing} label="Comprobar cambios" onPress={() => void controller.checkExercise(id)} variant="secondary" />
         {canDiscard ? <Button disabled={locked || refreshing} label="Descartar cambios" onPress={discardChanges} variant="quiet" /> : null}
      </> : state.error && (!state.storageReady || state.phase === 'scheduled') ? <Button label="Reintentar lectura" onPress={() => void controller.refresh()} variant="secondary" /> : null}
    </View> : null}
    {expanded ? <View style={styles.body}>
      <View style={[styles.row, large && styles.wrap]}><AppText muted numeric accessibilityLabel={spokenLoad(pendingText)} style={large ? styles.full : styles.flex} variant="caption">
        {pendingText}
      </AppText>
        {loadStep ? <LoadStepMenu name={exercise.nameSnapshot} setting={loadStep} disabled={locked} /> : null}
        <PressFeedback variant="text" accessibilityRole="button" accessibilityLabel={`Historial de ${exercise.nameSnapshot}`} disabled={locked}
          onPress={() => { Keyboard.dismiss(); onHistory(id); }} style={[styles.historyTrigger, { opacity: locked ? 0.45 : 1 }]}>
          <AppIcon name="clock" color={colors.textMuted} size={17} /><AppText muted variant="caption">Historial</AppText>
        </PressFeedback></View>
      {loadStep?.unsaved ? <AppText accessibilityLiveRegion="polite" muted variant="footnote">{LOAD_STEP_UNSAVED}</AppText> : null}
      {usesPlates(exercise.implementSnapshot, exercise.weightModeSnapshot) ? <SessionPlates name={exercise.nameSnapshot} onOpenChange={setPlatesOpen} sets={draft.sets} /> : null}
      <View>
      <SeriesColumns header ordinal={<AppText muted maxFontSizeMultiplier={numberScale} style={styles.columnTitle} variant="caption">#</AppText>}
        kg={<AppText muted maxFontSizeMultiplier={numberScale} style={styles.columnTitle} variant="caption">{column.title}</AppText>} reps={<AppText muted maxFontSizeMultiplier={numberScale} style={styles.columnTitle} variant="caption">REPS</AppText>}
        stopwatch={timed ? <View accessible accessibilityLabel="Cronómetro" style={styles.columnIcon}><AppIcon name="timer" color={colors.textMuted} size={15} /></View> : undefined}
        completed={<AppText muted maxFontSizeMultiplier={numberScale} style={styles.columnTitle} variant="caption">✓</AppText>} />
      <NativeReorderList ids={draft.sets.map(set => set.localId)} onLift={() => { const accepted = controller.beginSetDrag(id); if (accepted) Keyboard.dismiss(); return accepted; }}
        onDrop={ids => controller.dropSets(id, ids)} onCancel={() => controller.cancelDrag()}>
        {draft.sets.map((set, index) => <NativeReorderItem key={set.localId} id={set.localId} gap={0} floating>
          <ActiveSetRow key={reveal} controller={controller} id={id} name={exercise.nameSnapshot} set={set} current={set.localId === pendingSet} index={index} count={draft.sets.length} editable={editable} entering={addedSet === set.localId ? 0 : Math.min(index, 8) * 55} reducedMotion={reducedMotion} onDialogChange={setDialogOpen}
            record={record?.localId === set.localId ? record : null} ordinal={setOrdinal(draft.sets, index)} kinds={knowsSetKinds(draft)} timed={timed} mode={exercise.weightModeSnapshot} loadStep={loadStep?.step} loadStepLabel={loadStep?.label} />
        </NativeReorderItem>)}
      </NativeReorderList>
      </View>
      {state.phase !== 'closed' && state.phase !== 'removed' ? <Animated.View layout={reducedMotion ? undefined : LinearTransition.duration(300)} style={styles.row}>
        <SessionGlassButton style={styles.flex} disabled={!editable || draft.sets.length >= 50} label="+ Agregar serie" onPress={() => {
          if (controller.getSnapshot().interaction || !controller.canEdit(id)) return;
          haptics.selection();
          controller.change(id, appendSessionSet, true);
          const appended = controller.getExercise(id)?.draft.sets.at(-1);
          if (appended) setAddedSet(appended.localId);
        }} />
        {/* UIKit's passthrough region must remain this trigger's native container. */}
        <View collapsable={false} style={styles.nextAnchor}>
          <SessionNextTrigger open={nextOpen} disabled={!editable}
            label={draft.decision === 'increase_weight' ? 'Más peso' : draft.decision === 'increase_reps' ? 'Más reps' : draft.decision === 'custom' ? 'Recordatorio' : 'Próxima vez'}
            onPress={() => { if (controller.getSnapshot().interaction) return; Keyboard.dismiss(); haptics.selection(); setNextRequest(value => value + 1); if (Platform.OS !== 'ios') setNextOpen(value => !value); }}
            testID={`exercise-next-${id}`} />
          <SessionNextOptions open={nextOpen} toggleRequest={nextRequest} onOpen={() => setNextOpen(true)} editable={editable} name={exercise.nameSnapshot} decision={draft.decision} decisionNote={draft.decisionNote}
            applyToRoutine={draft.applyToRoutine} routineLinked={!!exercise.routineExerciseId} addToRoutineName={addToRoutineName} onClose={() => setNextOpen(false)}
            onDecision={(decision: NextSessionDecision) => {
              if (!controller.canEdit(id) || controller.getSnapshot().interaction) return;
              haptics.selection(); controller.change(id, current => ({ ...current, decision: current.decision === decision ? 'maintain' : decision, decisionNote: '' }), true);
            }}
            onApply={value => {
              if (!controller.canEdit(id) || controller.getSnapshot().interaction) return;
              haptics.selection(); controller.change(id, current => ({ ...current, applyToRoutine: value }), true);
            }} />
        </View>
      </Animated.View> : null}
      <View>
      {configurations ? <ExerciseVariantRow journal={configurations} sessionExerciseId={id} name={exercise.nameSnapshot} editable={editable} /> : null}
      <View style={[styles.restRow, large && styles.restRowLarge]} testID={`exercise-rest-${id}`}>
        <View style={[styles.restText, !large && styles.flex]}><AppIcon name="clock" color={colors.textMuted} size={17} />
        <AppText numeric muted variant="caption" style={styles.shrink}>Descanso · {[exercise.restMinSecondsSnapshot, exercise.restMaxSecondsSnapshot].filter((value, i, array) => value !== null && (i === 0 || value !== array[0])).map(formatRest).join(' – ') || 'sin rango'}</AppText></View>
        <View style={large ? styles.leading : styles.trailing}><Button disabled={!editable} label={timer?.exerciseId === id ? 'Saltar descanso' : 'Iniciar descanso'} onPress={() => { haptics.selection(); if (timer?.exerciseId === id) controller.skipRest(); else if (restSeconds(exercise) === null) setDurationOpen(true); else controller.startRest(id); }} variant="quiet" /></View>
      </View>
      </View>
    </View> : null}
     {durationOpen ? <SessionRestDuration onClose={() => setDurationOpen(false)} onStart={seconds => controller.startRest(id, seconds)} /> : null}
     {noteOpen ? <SessionNoteSheet name={exercise.nameSnapshot} value={draft.notes} editable={editable}
       onSave={async notes => {
         if (!controller.canEdit(id)) return false;
         controller.change(id, current => ({ ...current, notes }), true); await controller.flush(id);
         const latest = controller.getExercise(id);
         return latest?.phase === 'saved' && !latest.dirty && latest.draft.notes === notes;
       }}
       onClose={() => { Keyboard.dismiss(); setNoteOpen(false); }} /> : null}
  </View>;
});
/**
 * Only a local tap animates the tick. A restored or remotely updated row appears still.
 */
function SetCheck({ checked, current, animate, reducedMotion }: { checked: boolean; current: boolean; animate: boolean; reducedMotion: boolean }) {
  const { colors } = useOwnlevelTheme();
  const entering = !animate ? undefined : reducedMotion ? FadeIn.duration(200) : checked ? ZoomIn.springify().damping(13).stiffness(260) : FadeIn.duration(200);
  return checked
    ? <Animated.View key="done" testID="set-check-done" entering={entering}><AppIcon name="check" color={colors.textMuted} size={26} /></Animated.View>
    : <Animated.View key="open" testID="set-check-open" entering={entering} style={[styles.unchecked, { borderColor: current ? colors.primary : colors.textMuted }, current && styles.uncheckedCurrent]} />;
}
/**
 * #931 · The set holds the record so far. It fades in and never scales; a tap says what it beat. VoiceOver hears both on the check, so
 * the trophy itself is left out of its order.
 */
function SetRecordMark({ open, onPress, testID }: { open: boolean; onPress: () => void; testID: string }) {
  const { colors } = useOwnlevelTheme();
  return <Animated.View entering={FadeIn.duration(motionDurations.fast)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <PressFeedback variant="control" radius={radius.chip} accessible={false} accessibilityState={{ expanded: open }} testID={testID} onPress={onPress} style={styles.controlTrack}>
      <AppIcon name="trophy" color={colors.primary} size={17} />
    </PressFeedback>
  </Animated.View>;
}
const subscribeNothing = () => () => undefined, readNothing = () => null;
/** «Serie 2 de 3» counts working sets only (#537); a pending warm-up reads «Calentamiento». */
function pendingLabel(sets: SessionExerciseDraft['sets'], index: number) {
  const ordinal = setOrdinal(sets, index);
  return ordinal.warmup ? 'Calentamiento' : `Serie ${ordinal.number} de ${ordinal.total}`;
}
/** m:ss, tabular: the same reading as the Live Activity's count. */
const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
/**
 * #645 · A set of an exercise measured in time («Tiempo (segundos)») has its own stopwatch column. Iniciar
 * counts up from an absolute start (also on the Lock Screen and the Dynamic Island); Parar records the seconds in the set and
 * completes it like a tap. One stopwatch at a time.
 */
function SetStopwatchCell({ controller, id, set, label, editable, onCompleted }: { controller: ActiveSessionController; id: string; set: SessionExerciseDraft['sets'][number]; label: string; editable: boolean; onCompleted: () => void }) {
  const { colors } = useOwnlevelTheme();
  const watch = useSyncExternalStore(controller.subscribeTimer, controller.getStopwatch, controller.getStopwatch);
  const mine = watch?.exerciseId === id && watch.set.localId === set.localId;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!mine) return;
    const update = () => setNow(Date.now());
    const first = setTimeout(update, 0), tick = setInterval(update, 1000);
    return () => { clearTimeout(first); clearInterval(tick); };
  }, [mine]);
  if (mine) {
    const seconds = stopwatchSeconds(watch, now);
    return <Pressable testID={`set-stopwatch-${set.localId}`} accessibilityRole="button" accessibilityLabel={`Parar cronómetro de ${label.toLocaleLowerCase('es-AR')}: ${clockText(seconds)}`}
      accessibilityHint="Guarda el tiempo y completa la serie" disabled={!editable}
      onPress={() => { if (controller.stopSetStopwatch() !== null) onCompleted(); }} style={styles.controlTrack}>
      <AppText numeric variant="label" style={{ color: colors.primary, fontWeight: '600' }}>{clockText(seconds)}</AppText>
    </Pressable>;
  }
  const disabled = !editable || set.isCompleted || !!watch;
  return <Pressable testID={`set-stopwatch-${set.localId}`} accessibilityRole="button" accessibilityLabel={`Iniciar cronómetro de ${label.toLocaleLowerCase('es-AR')}`}
    accessibilityState={{ disabled }} disabled={disabled} onPress={() => { if (controller.startSetStopwatch(id, set.localId)) haptics.selection(); }}
    style={[styles.controlTrack, disabled && styles.dim]}>
    <AppIcon name="playFilled" color={set.isCompleted ? colors.textMuted : colors.primary} size={17} />
  </Pressable>;
}
/** #814 (13): − and + for the field being typed, next to «Listo». They write the draft like typing does; nothing completes or saves by itself. */
function SetSteppers({ value, kind, step = SET_STEPS[kind].step, amount = `${String(step).replace('.', ',')} ${SET_STEPS[kind].unit}`, target, editable, onStep }: { value: string; kind: keyof typeof SET_STEPS; /** The exercise's own load step, and how it reads. */ step?: number; amount?: string; target: string; editable: boolean; onStep: (direction: 1 | -1) => void }) {
  const { colors } = useOwnlevelTheme();
  return <GlassSurface interactive style={styles.steppers}>{([-1, 1] as const).map((direction, index) => {
    const disabled = !editable || stepSetValue(value, kind, direction, step) === null;
    return <View key={direction} style={styles.stepperGroup}>{index ? <View style={[styles.stepperDivider, { backgroundColor: colors.border }]} /> : null}<PressFeedback variant="control" radius={radius.full} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      accessibilityLabel={`${direction < 0 ? 'Restar' : 'Sumar'} ${amount} a ${target}`} accessibilityValue={{ text: value.trim() || 'Sin valor' }}
      onPress={() => onStep(direction)} style={[styles.stepper, disabled && styles.dim]}>
      <AppText numeric variant="label">{direction < 0 ? '−' : '+'}{amount}</AppText>
    </PressFeedback></View>;
  })}</GlassSurface>;
}
function ActiveSetRow({ controller, id, name, set, current, index, count, editable, entering, reducedMotion, onDialogChange, record, ordinal, kinds, timed = false, mode = null, loadStep, loadStepLabel }: {
  controller: ActiveSessionController; id: string; name: string; set: SessionExerciseDraft['sets'][number]; /** The first pending set: the one that comes now. */ current: boolean; index: number; count: number; editable: boolean; /** Entering delay in ms: rows cascade in one under the other. */ entering: number; reducedMotion: boolean; onDialogChange: (open: boolean) => void;
  /** This set holds the exercise's record so far. */ record: SessionRecord | null;
  /** Working sets are numbered among themselves; a warm-up shows «C». */ ordinal: ReturnType<typeof setOrdinal>; /** The server knows set kinds (#537). */ kinds: boolean;
  /** Measured in time (#645): seconds in the load field and a stopwatch. */ timed?: boolean; mode?: string | null;
  /** What − and + move the load of this exercise; absent, the factory step. */ loadStep?: number; loadStepLabel?: string;
}) {
  const { colors } = useOwnlevelTheme();
  const [tapped, setTapped] = useState(false);
  const [typing, setTyping] = useState<'load' | 'reps' | null>(null);
  const { fontScale, width: screenWidth } = useWindowDimensions(), large = fontScale > 1.3, numberScale = setNumberScale(screenWidth, timed);
  const [beforeOpen, setBeforeOpen] = useState(false);
  if (beforeOpen && !record) setBeforeOpen(false); // It left; if it comes back, nothing opens by itself.
  const recordMark = record ? <SetRecordMark open={beforeOpen} onPress={() => setBeforeOpen(value => !value)} testID={`set-record-${set.localId}`} /> : null;
  // Only this row's direct action gives feedback; a reload or server confirmation cannot replay it.
  const repsInput = useRef<TextInput>(null);
  // Its own stopwatch is running: the time that counts is the one running, not the planned one.
  const timing = useSyncExternalStore(controller.subscribeTimer, () => { const watch = controller.getStopwatch(); return watch?.exerciseId === id && watch.set.localId === set.localId; });
  const shown = completionValues(set);
  /**
   * One tap (Entrenamiento 2.0, D2): a pending set is completed with the values its row shows, through the Lock Screen's own path.
   * Without reps there is nothing to save: the tap opens that field. Undoing never changes a value.
   */
  const tapCompleted = useCallback(() => {
    const row = controller.getExercise(id)?.draft.sets.find(item => item.localId === set.localId);
    if (!row || !controller.canEdit(id)) return;
    if (!row.isCompleted && !completionValues(row).reps) { repsInput.current?.focus(); return; }
    const wasCompleted = row.isCompleted;
    if (wasCompleted) controller.toggleSetCompleted(id, row.localId);
    else if (timing) controller.stopSetStopwatch();
    else controller.completeShownSet(id, row.localId);
    const changed = controller.getExercise(id)?.draft.sets.find(item => item.localId === row.localId)?.isCompleted !== wasCompleted;
    if (changed) {
      setTapped(true);
      if (!wasCompleted) triggerHaptic('setComplete');
    }
  }, [controller, id, set.localId, timing]);
  const stopwatchCompleted = useCallback(() => { setTapped(true); triggerHaptic('setComplete'); }, []);
  const mutate = (operation: (draft: SessionExerciseDraft, position: number) => SessionExerciseDraft) => controller.change(id, current => operation(current, current.sets.findIndex(row => row.localId === set.localId)), true);
  const reset = () => mutate(resetSessionSet);
  // #537: marking a warm-up only changes the kind; the values stay as they are.
  const toggleKind = () => { if (kinds) { mutate(toggleSetKind); haptics.selection(); } };
  const label = ordinal.warmup ? 'Calentamiento' : `Serie ${ordinal.number}`;
  const kindLabel = ordinal.warmup ? 'Serie de trabajo' : 'Calentamiento';
  const remove = () => {
    if (count <= 1) return;
    onDialogChange(true);
    Alert.alert(`¿Eliminar serie ${index + 1}?`, 'Se quitará sólo de este ejercicio en la sesión actual.', [
      { text: 'Conservar serie', style: 'cancel', onPress: () => onDialogChange(false) }, { text: 'Eliminar', style: 'destructive', onPress: () => { onDialogChange(false); mutate(removeSessionSet); } },
    ]);
  };
  const move = (direction: number) => {
    const ids = controller.getExercise(id)?.draft.sets.map(row => row.localId) ?? [], from = ids.indexOf(set.localId), to = from + direction;
    if (from < 0 || to < 0 || to >= ids.length || !controller.beginSetDrag(id)) return;
    ids.splice(from, 1); ids.splice(to, 0, set.localId); void controller.dropSets(id, ids).then(confirmed => { if (confirmed) haptics.selection(); });
  };
  const actions = [{ name: 'moveUp', label: 'Mover arriba' }, { name: 'moveDown', label: 'Mover abajo' },
    ...(kinds ? [{ name: 'kind', label: ordinal.warmup ? 'Marcar como serie de trabajo' : 'Marcar como calentamiento' }] : []), { name: 'reset', label: 'Resetear serie' },
    ...(count > 1 ? [{ name: 'delete', label: 'Eliminar serie' }] : [])];
  const accessibilityAction: View['props']['onAccessibilityAction'] = event => {
    const action = event.nativeEvent.actionName;
    if (action === 'moveUp') move(-1); else if (action === 'moveDown') move(1); else if (action === 'kind') toggleKind(); else if (action === 'reset') reset(); else if (action === 'delete') remove();
  };
  const updateActual = (key: 'actualReps' | 'actualWeightKg', value: string) => controller.change(id, current => ({ ...current,
    sets: current.sets.map(row => row.localId === set.localId ? { ...row, [key]: value } : row) }));
  // One bar over the numeric keyboard per field (#814): iOS ties an accessory to the first input with its ID, so two fields cannot share it.
  const step = (field: 'actualWeightKg' | 'actualReps', kind: keyof typeof SET_STEPS, direction: 1 | -1, by?: number) => {
    const current = controller.getExercise(id)?.draft.sets.find(row => row.localId === set.localId)?.[field];
    const next = current === undefined || !controller.canEdit(id) ? null : stepSetValue(current, kind, direction, by);
    if (next === null) return;
    triggerHaptic('stepperChange'); updateActual(field, next);
  };
  // An empty field of a pending set shows, muted, the planned value the tap would save.
  const planned = (typed: string, value: string) => set.isCompleted || typed.trim() || !value ? null : value;
  const plannedLoad = timing ? null : planned(set.actualWeightKg, shown.weight), plannedReps = planned(set.actualReps, shown.reps);
  const plannedHint = (value: string | null) => value === null ? undefined : `Vacío. Si completás la serie se guarda el objetivo, ${value}`;
  const saves = set.isCompleted ? undefined : !shown.reps ? 'Faltan las reps. Abre el campo'
    : `Guarda ${timing ? 'el tiempo del cronómetro por ' : shown.weight ? `${shown.weight} ${timed ? 'segundos' : weightModeUnit(mode) ?? 'kg'} por ` : ''}${shown.reps} ${shown.reps === '1' ? 'rep' : 'reps'}`;
  // Done: the numbers alone, nothing left to fill in. Pending: a field. The one being typed, outlined.
  const field = (name: 'load' | 'reps') => typing === name ? { backgroundColor: colors.field, borderColor: colors.primary }
    : set.isCompleted ? styles.doneInput : { backgroundColor: colors.field, borderColor: colors.fieldBorder };
  const loadName = loadColumn(mode).spoken, loadTitle = loadName.charAt(0).toLocaleUpperCase('es-AR') + loadName.slice(1);
  const loadKind = timed ? 'seconds' : 'kg';
  const loadBar = useKeyboardDone('decimal-pad', undefined, <SetSteppers value={set.actualWeightKg} kind={loadKind} step={loadStep} amount={loadStepLabel} editable={editable}
    target={`${loadName} de ${label.toLocaleLowerCase('es-AR')}`} onStep={direction => step('actualWeightKg', loadKind, direction, loadStep)} />, large, true);
  const repsBar = useKeyboardDone('number-pad', undefined, <SetSteppers value={set.actualReps} kind="reps" editable={editable}
    target={`reps de ${label.toLocaleLowerCase('es-AR')}`} onStep={direction => step('actualReps', 'reps', direction)} />, large, true);
  return <View><NativeSwipeActions label={label} disabled={!editable} actions={[
    ...(kinds ? [{ label: kindLabel, onPress: toggleKind }] : []), { label: 'Resetear', onPress: reset }, { label: 'Eliminar', destructive: true, disabled: count <= 1, onPress: remove }]}>
    <Animated.View testID={`session-set-${set.localId}`} entering={reducedMotion ? FadeIn.duration(200) : FadeInUp.delay(entering).duration(260)}
      style={[styles.setBlock, current && { backgroundColor: colors.brandSubtle }]}>
      <SeriesColumns ordinal={<NativeDragHandle testID={`set-handle-${set.localId}`} disabled={!editable} accessibilityRole="button" accessibilityLabel={`Mover ${label.toLocaleLowerCase('es-AR')}`}
        accessibilityHint={`Mantené presionado para arrastrar. Deslizá a la izquierda para ${kinds ? 'marcar calentamiento, ' : ''}resetear o eliminar.`} accessibilityActions={actions} onAccessibilityAction={accessibilityAction} style={styles.controlTrack}>
        {/* A warm-up shows «C» in grey, never a number: the working sets keep 1, 2, 3. */}
        <AppText testID={`set-ordinal-${set.localId}`} maxFontSizeMultiplier={numberScale} numeric muted={!current} style={current && { color: colors.primary, fontWeight: '600' }} variant="subheadline">{ordinal.warmup ? 'C' : ordinal.number}</AppText></NativeDragHandle>}
        kg={<AppTextInput accessibilityLabel={`${loadTitle} ${label.toLocaleLowerCase('es-AR')} de ${name}`} editable={editable} keyboardType="decimal-pad" selectTextOnFocus maxFontSizeMultiplier={numberScale} inputAccessoryViewID={loadBar.id}
          placeholder={plannedLoad ?? '—'} accessibilityHint={plannedHint(plannedLoad)} placeholderTextColor={colors.textMuted} value={set.actualWeightKg} onChangeText={value => updateActual('actualWeightKg', value)}
          onFocus={() => setTyping('load')} onBlur={() => setTyping(null)} onEndEditing={() => void controller.flush(id)} style={[styles.numberInput, plannedLoad !== null && styles.plannedInput, field('load'), { color: colors.text }]} />}
        reps={<View style={styles.repsCell}><AppTextInput ref={repsInput} accessibilityLabel={`Reps ${label.toLocaleLowerCase('es-AR')} de ${name}`} editable={editable} keyboardType="number-pad" selectTextOnFocus maxFontSizeMultiplier={numberScale} inputAccessoryViewID={repsBar.id}
          placeholder={plannedReps ?? '—'} accessibilityHint={plannedHint(plannedReps)} placeholderTextColor={colors.textMuted} value={set.actualReps} onChangeText={value => updateActual('actualReps', value)}
          onFocus={() => setTyping('reps')} onBlur={() => setTyping(null)} onEndEditing={() => void controller.flush(id)} style={[styles.numberInput, styles.flex, plannedReps !== null && styles.plannedInput, field('reps'), { color: colors.text }]} />{large ? null : recordMark}</View>}
        stopwatch={timed ? <SetStopwatchCell controller={controller} id={id} set={set} label={label} editable={editable} onCompleted={stopwatchCompleted} /> : undefined}
        completed={<NativeDragHandle testID={`set-check-${set.localId}`} accessibilityRole="checkbox" accessibilityLabel={record ? `${label}, completada, récord por ahora. ${record.spoken}` : `${label} completada`} accessibilityHint={saves} accessibilityState={{ checked: set.isCompleted, disabled: !editable }} disabled={!editable}
          accessibilityActions={actions} onAccessibilityAction={accessibilityAction}
          onTap={tapCompleted} style={[styles.controlTrack, styles.completeTrack]}>
          <SetCheck checked={set.isCompleted} current={current} animate={tapped} reducedMotion={reducedMotion} /></NativeDragHandle>} />
      {/* With large text the trophy goes under the row instead of squeezing the reps. */}
      {record && (beforeOpen || large) ? <View style={styles.recordLine} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {beforeOpen ? <Animated.View entering={FadeIn.duration(motionDurations.fast)} style={styles.recordText}><AppText muted numeric variant="footnote" testID={`set-record-before-${set.localId}`}>{record.before}</AppText></Animated.View> : null}
        {large ? recordMark : null}
      </View> : null}
    </Animated.View>
  </NativeSwipeActions>{loadBar.accessory}{repsBar.accessory}</View>;
}
const styles = StyleSheet.create({
  card: { paddingVertical: spacing.sm, gap: spacing.xs }, flex: { flex: 1 },
  header: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', minHeight: 56 }, exerciseName: {},
  badge: { borderRadius: 10, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, minWidth: 40, alignItems: 'center' },
  badgeDone: { flexDirection: 'row', gap: 3 },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: 10, marginTop: spacing.xs },
  noteIndicator: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs }, body: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, wrap: { flexWrap: 'wrap' }, full: { width: '100%' },
  columns: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, ordinalColumn: { width: sizes.touchTarget }, numericColumn: { flex: 1, minWidth: 0 }, trailing: { marginRight: -spacing.lg }, leading: { marginLeft: -spacing.lg },
  completedColumn: { width: sizes.touchTarget }, completedWideColumn: { width: sizes.touchTarget + spacing.sm }, columnTitle: { textAlign: 'center' },
  controlTrack: { minHeight: sizes.touchTarget, width: sizes.touchTarget, justifyContent: 'center', alignItems: 'center' },
  completeTrack: { width: '100%' }, repsCell: { flexDirection: 'row', alignItems: 'center' },
  recordLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingTop: spacing.xs, paddingRight: spacing.sm }, recordText: { flexShrink: 1 }, unchecked: { borderWidth: 1.5, borderRadius: radius.pill, height: 26, width: 26 },
  /** Planned, not typed: lighter as well as muted. */ plannedInput: { fontWeight: '400' },
  numberInput: { borderRadius: radius.input, borderWidth: 1, minHeight: sizes.touchTarget, fontSize: brandTokens.typeScale.headline.fontSize, fontWeight: '600', textAlign: 'center', paddingHorizontal: spacing.xs, fontVariant: ['tabular-nums'] },
  doneInput: { backgroundColor: 'transparent', borderColor: 'transparent' }, uncheckedCurrent: { borderWidth: 2 },
  setBlock: { borderRadius: radius.inner, paddingVertical: spacing.xs }, dim: { opacity: 0.45 }, columnIcon: { alignItems: 'center' },
  steppers: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: radius.full },
  stepperGroup: { flexDirection: 'row', alignItems: 'center' },
  stepperDivider: { width: StyleSheet.hairlineWidth, height: spacing.lg },
  stepper: { minHeight: sizes.touchTarget, minWidth: sizes.touchTarget, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  restRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: sizes.touchTarget }, restRowLarge: { flexDirection: 'column', alignItems: 'flex-start', gap: 0 }, shrink: { flexShrink: 1 }, restText: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, recovery: { gap: spacing.sm },
  // Fixed width: the label changes with the choice and must not move the popover's anchor.
  nextAnchor: { width: 148 },
  historyTrigger: { minHeight: sizes.touchTarget, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
