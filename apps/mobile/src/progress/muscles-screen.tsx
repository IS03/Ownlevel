import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useMobileApi } from '@/api';
import type { MobileApiClient } from '@/api/client';
import { isDeniedRead } from '@/api/resource';
import { fetchTrainingHistoryExercises } from '@/api/training-history';
import { useCachedRead } from '@/api/use-cached-read';
import { useMobileAuth } from '@/auth';
import { AppIcon, AppText, BlockError, Button, ChipGroup, EmptyState, LinkRow, PreviousReading, ScrollScreen, Skeleton, SkeletonRows, SkeletonText, UnavailableState, spacing, useOwnlevelTheme } from '@/design-system';
import { plural } from '@/home/format';
import { homeDay } from '@/home/home-day';
import { ScrollHeaderScreen } from '@/navigation/scroll-header-screen';
import { useNoticePreferences } from '@/notices/notice-preferences';
import { ExerciseSegmented } from '@/training/exercise-segmented';
import { useFocusedRead } from '@/training/use-read';
import { watchedMuscles, watchedNote } from './muscle-notices';
import { averageText, fetchMuscleWeek, muscleRows, muscleWeek, rowSpoken, weekNote, weekSummary, type MuscleRow, type WeekChoice } from './muscle-week';
import { useProgressRange } from './progress-range-context';
import { useWeeklyGoal, WEEKLY_GOAL_UNSAVED } from './weekly-goal';
import { WeeklyGoalMenu } from './weekly-goal-menu';

const UNAVAILABLE = { status: 'unavailable' as const, reason: 'network' as const, meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' as const } };
const WEEKS: { value: WeekChoice; label: string }[] = [{ value: 'current', label: 'Esta semana' }, { value: 'previous', label: 'Semana pasada' }];

/** Progreso → Músculos: the sets of each group this week or the last one, beside its own average, and when it last had any (#639, #918). */
export function MusclesScreen() {
  const router = useRouter();
  const { client } = useMobileApi();
  const { fontScale } = useWindowDimensions();
  const { state: period, setState: setPeriod } = useProgressRange();
  const [choice, setChoice] = useState<WeekChoice>('current');
  const today = homeDay().today;
  const week = useMemo(() => muscleWeek(choice, today), [choice, today]);
  const loadExercises = useCallback((signal: AbortSignal) => client ? fetchTrainingHistoryExercises(client, signal) : Promise.resolve(UNAVAILABLE), [client]);
  const exercises = useFocusedRead(loadExercises);
  const loadWeek = useCallback((c: MobileApiClient, signal: AbortSignal) => fetchMuscleWeek(c, week, signal), [week]);
  const sets = useCachedRead(client, 'training', `muscle-week|${week.range.start}`, loadWeek, { keepPrevious: true, previousScope: 'muscle-week' });
  const reading = sets.data ?? null;
  const goal = useWeeklyGoal();
  const { colors } = useOwnlevelTheme();
  // Read on this device; until then no group is marked nor said to be out.
  const { session } = useMobileAuth();
  const { preferences, ready } = useNoticePreferences(session?.user.id);
  const retry = () => { void exercises.reload(); void sets.refresh(); };
  const rows = exercises.state.status === 'ready' ? muscleRows(exercises.state.data, reading, today) : [];
  const watched = ready ? watchedMuscles(preferences) : null, note = ready ? watchedNote(preferences, rows.map(row => row.key)) : null;
  const Selector = fontScale > 1.3 ? ChipGroup : ExerciseSegmented;
  // The same week in Entrenamiento, through the period every Progreso screen shares.
  const openDetail = () => { setPeriod({ ...period, unit: 'week', anchor: week.range.start, custom: null }); router.push('/(tabs)/progress/trends/training'); };

  return <ScrollHeaderScreen title="Músculos"><ScrollScreen contentContainerStyle={{ gap: spacing.lg }}>
    {exercises.state.status === 'loading' || (sets.state.status === 'loading' && !reading)
      ? <Skeleton label="Cargando tus músculos" testID="muscles-loading"><SkeletonText width="72%" /><SkeletonRows count={6} /></Skeleton>
      : exercises.state.status !== 'ready' || isDeniedRead(sets.state)
        ? <UnavailableState title="No pudimos cargar tus músculos" description="Tus datos siguen seguros. Revisá la conexión e intentá nuevamente." action={<Button label="Reintentar" onPress={retry} />} />
        : !rows.length && !reading?.sessions ? <EmptyState title="Todavía no hay grupos con series" description="Aparecen acá cuando completás series de ejercicios con grupo muscular." />
        : <>
          <View style={styles.selector}><Selector accessibilityLabel="Semana" value={choice} options={WEEKS} onChange={setChoice} /></View>
          {sets.state.status === 'ready' || sets.isPrevious ? null
            : <BlockError message={reading ? 'No se pudo actualizar. Mostramos la última lectura confirmada.' : 'No pudimos leer las series de la semana.'} onRetry={() => void sets.refresh()} testID="muscles-week-error" />}
          <PreviousReading active={sets.isPrevious} label="Cargando la semana elegida">
            {reading ? <View style={styles.summary} testID="muscles-week">
              <AppText numeric variant="headline">{weekSummary(reading, goal?.goal)}</AppText>
              <AppText muted numeric variant="footnote">{weekNote(reading, today)}</AppText>
            </View> : null}
            <View testID="muscles-list">{rows.map((row, index) => <Row key={row.key} row={row} watched={!!watched?.has(row.key)} first={index === 0} stacked={fontScale > 1.3} />)}</View>
            {note ? <View accessible accessibilityLabel={note.text} style={styles.note} testID="muscles-notices">
              {note.marked ? <AppIcon color={colors.textMuted} name="bell" size={13} /> : null}
              <AppText muted numeric style={styles.flex} variant="footnote">{note.text}</AppText>
            </View> : null}
            {reading?.cardio ? <AppText muted variant="footnote">El total incluye tu cardio.</AppText> : null}
          </PreviousReading>
          <View>
            {choice === 'current' && goal ? <WeeklyGoalMenu setting={goal} /> : null}
            {choice === 'current' && goal?.unsaved ? <AppText muted variant="footnote">{WEEKLY_GOAL_UNSAVED}</AppText> : null}
            <LinkRow label="Ver detalle" accessibilityHint="Abre Entrenamiento en la misma semana" onPress={openDetail} testID="muscles-detail" />
          </View>
        </>}
  </ScrollScreen></ScrollHeaderScreen>;
}

function Row({ row, first, stacked, watched }: { row: MuscleRow; first: boolean; stacked: boolean; watched: boolean }) {
  const { colors } = useOwnlevelTheme();
  const { sets, average, last } = row;
  return <View accessible accessibilityLabel={rowSpoken(row, watched)} testID={`muscle-${row.key}`}
    style={[styles.row, stacked && styles.stacked, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
    <View style={!stacked && styles.flex}>
      <View style={styles.name}>
        <AppText style={styles.label} variant="headline">{row.label}</AppText>
        {watched ? <View testID={`muscle-${row.key}-notices`}><AppIcon color={colors.textMuted} name="bell" size={15} /></View> : null}
      </View>
      {average === null ? null : <AppText muted numeric variant="footnote">{averageText(average)}</AppText>}
    </View>
    <View style={!stacked && styles.right}>
      {sets === null ? null : <AppText numeric variant="headline">{plural(sets, 'serie')}</AppText>}
      {last === null ? null : <AppText muted numeric variant="footnote">{last}</AppText>}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  flex: { flex: 1 }, right: { alignItems: 'flex-end' }, summary: { gap: spacing.xs }, selector: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 56, paddingVertical: spacing.sm },
  name: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs }, label: { flexShrink: 1 },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: spacing.xs },
});
