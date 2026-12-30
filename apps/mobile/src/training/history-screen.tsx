import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useMobileApi } from '@/api';
import { settledWrites } from '@/api/confirmed-read-cache';
import { readHistorySession } from '@/api/history-session';
import type { MobileApiClient } from '@/api/client';
import { fetchTrainingDay, fetchTrainingHistory, fetchTrainingHistoryExercises, fetchTrainingHistoryMonth, type TrainingHistoryExercise, type TrainingHistorySession } from '@/api/training-history';
import { AppIcon, AppText, BlockError, EmptyState, PressFeedback, Surface, TextField, brandTokens, spacing, useOwnlevelTheme, Skeleton, SkeletonText } from '@/design-system';
import { formatDuration } from '@/home/format';
import { SessionPreviewLink, useHistorySessionHref } from './session-preview';
import { ReturnToHistoryDay } from '@/history/return-to-day';
import { buildTrainingMonth, isoDateForDate } from './calendar';
import { monthCells, pickerYears, weekMarks } from './training-hub-model';
import { TrainingWeekCalendar } from './training-week-calendar';
import { TrainingContextMenu } from './routine-context-menu';
import { RoutineSheetButton } from './routine-sheet-button';
import { exerciseSetLabel } from './exercise-detail-model';
import { MUSCLE_GROUP_OPTIONS } from './exercise-library-model';
import { ExerciseSegmented } from './exercise-segmented';
import { GroupChip } from './group-chip';
import { HistoryRowsSkeleton, HistoryScroll, ListCard, SessionRow, StaleNotice, useCompactRows } from './history-components';
import { dayTotalsLabel, groupSessionsByDate, historyDayLabel, mergeHistoryPage, mondayOf, shiftDay, shortDate, volumeLabel } from './history-model';
import { useFocusedRead } from './use-read';

type Tab = 'sessions' | 'exercises';
const TABS = [{ value: 'sessions', label: 'Sesiones' }, { value: 'exercises', label: 'Ejercicios' }] as const;
const UNAVAILABLE = { status: 'unavailable' as const, reason: 'auth' as const, meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' as const } };
const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const validDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
type Level = 1 | 2 | 3 | 4;
type Sort = 'recent' | 'az';
const SORTS: Record<Sort, string> = { recent: 'Recientes', az: 'A–Z' };
type MonthState = { levels: Map<string, Level> } | 'unavailable';

/** Intensity for the months on screen; a failed month keeps its last confirmed read. */
function useHistoryMonths(client: MobileApiClient | null, months: readonly string[]) {
  const [data, setData] = useState<Record<string, MonthState>>({});
  const current = useRef(data);
  // Per month: the latest reading of a month wins. A visible-months change must not drop a forced reload of a
  // month it skips (it already has data), or that month would keep its pre-write level.
  const generations = useRef(new Map<string, number>());
  const writes = useRef(settledWrites(client));
  useEffect(() => { current.current = data; }, [data]);
  const key = months.join(',');
  const load = useCallback(async (force = false) => {
    if (!client) return;
    await Promise.all(key.split(',').map(async month => {
      if (!force && current.current[month] && current.current[month] !== 'unavailable') return;
      const reading = (generations.current.get(month) ?? 0) + 1;
      generations.current.set(month, reading);
      const result = await fetchTrainingHistoryMonth(client, month);
      if (generations.current.get(month) !== reading) return;
      setData(old => ({ ...old, [month]: result.status === 'ok' ? { levels: new Map(result.data.days.map(day => [day.date, day.level])) }
        : old[month] && old[month] !== 'unavailable' ? old[month] : 'unavailable' }));
    }));
  }, [client, key]);
  useEffect(() => { void load(); }, [load]);
  useFocusEffect(useCallback(() => {
    const latest = settledWrites(client);
    if (latest !== writes.current) void load(true);
    writes.current = latest;
  }, [client, load]));
  const reload = useCallback(() => load(true), [load]);
  const states = months.map(month => data[month]);
  const levels: ReadonlyMap<string, Level> | null = states.every(state => state && state !== 'unavailable')
    ? new Map(states.flatMap(state => [...(state as { levels: Map<string, Level> }).levels])) : null;
  return { levels, unavailable: states.some(state => state === 'unavailable'), reload };
}

/** «Ver todo» is 20 pt tall: 44 with the slop, mostly upwards: what follows starts 4 pt below and would take the touch. */
const LINK_SLOP = { top: 20, bottom: 4, left: spacing.sm, right: spacing.sm };
function Stat({ value, label }: { value: string; label: string }) {
  const compact = useCompactRows();
  return <Surface style={[styles.stat, compact && styles.compactStat]}><AppText numeric variant="headline" numberOfLines={1} adjustsFontSizeToFit>{value}</AppText><AppText muted variant="caption">{label}</AppText></Surface>;
}

/** HI2: one chosen day — its totals and sessions, with "Ver todo" back to the full list. */
function DaySessions({ client, date, today, onAll, onOpen }: { client: MobileApiClient | null; date: string; today: string; onAll: () => void; onOpen: (id: string) => void; }) {
  const hrefOf = useHistorySessionHref();
  const { colors } = useOwnlevelTheme(), compact = useCompactRows();
  const load = useCallback((signal: AbortSignal) => client ? fetchTrainingDay(client, date, signal) : Promise.resolve(UNAVAILABLE), [client, date]);
  const { state, reload } = useFocusedRead(load);
  const header = <View style={[styles.dayHeader, compact && styles.compactHeader]}>
    <AppText variant="title2">{historyDayLabel(date, today)}</AppText>
    <PressFeedback variant="text" accessibilityRole="button" hitSlop={LINK_SLOP} onPress={onAll}><AppText variant="subheadline" style={{ color: colors.primary }}>Ver todo</AppText></PressFeedback>
  </View>;
  if (state.status !== 'ready') return <View style={[styles.group, compact && styles.compactGroup]}>{header}{state.status === 'loading' ? <Skeleton label="Cargando el día"><HistoryRowsSkeleton count={2} /></Skeleton>
    : <BlockError message="No pudimos cargar este día." onRetry={() => void reload()} testID="history-day-error" />}</View>;
  const { sessions, summary } = state.data, volume = volumeLabel(summary.volumeKg), duration = formatDuration(summary.durationMilliseconds);
  return <View style={[styles.group, compact && styles.compactGroup]} testID="history-day">
    {header}
    {state.stale ? <StaleNotice onRetry={() => void reload()} /> : null}
    {sessions.length === 0 ? <EmptyState title="No entrenaste este día" description="Elegí otro día en el calendario o mirá todas tus sesiones." /> : <>
      <View style={styles.stats}>
        <Stat value={String(summary.sessionCount)} label={summary.sessionCount === 1 ? 'sesión' : 'sesiones'} />
        {duration ? <Stat value={duration} label="duración" /> : null}
        <Stat value={String(summary.completedSets)} label="series" />
        {volume ? <Stat value={volume} label="volumen" /> : null}
      </View>
      <View>{sessions.map((session, index) => <SessionPreviewLink key={session.id} client={client} sessionId={session.id} href={hrefOf(session.id)} exercises={session.exercisesCompleted}>
        <SessionRow session={session} divided={index > 0} onPress={() => onOpen(session.id)} /></SessionPreviewLink>)}</View>
    </>}
  </View>;
}

type More = { base: unknown; sessions: TrainingHistorySession[]; cursor: string | null; loading: boolean; failed: boolean };
/** HI1: every finished session, grouped by day with the day's totals. */
function AllSessions({ client, today, refreshKey, endKey, onOpen }: { client: MobileApiClient | null; today: string; refreshKey: number; endKey: number; onOpen: (id: string) => void; }) {
  const hrefOf = useHistorySessionHref();
  const load = useCallback((signal: AbortSignal) => client ? fetchTrainingHistory(client, null, signal) : Promise.resolve(UNAVAILABLE), [client]);
  const { state, reload } = useFocusedRead(load);
  const compact = useCompactRows();
  const [more, setMore] = useState<More | null>(null);
  useEffect(() => { if (refreshKey) void reload(); }, [refreshKey, reload]);
  if (state.status !== 'ready') return state.status === 'loading' ? <Skeleton label="Cargando sesiones"><SkeletonText variant="caption" width="30%" /><HistoryRowsSkeleton count={5} /></Skeleton>
    : <BlockError message="No pudimos cargar tus sesiones. Tus datos siguen seguros." onRetry={() => void reload()} testID="history-sessions-error" />;
  const extra = more?.base === state.data ? more : null;
  const sessions = extra ? mergeHistoryPage(state.data.sessions, extra.sessions) : state.data.sessions;
  const cursor = extra ? extra.cursor : state.data.nextCursor;
  const loadMore = async () => {
    if (!client || !cursor) return;
    const base = state.data;
    setMore({ base, sessions: extra?.sessions ?? [], cursor, loading: true, failed: false });
    const result = await fetchTrainingHistory(client, cursor);
    setMore(previous => previous?.base !== base ? previous : result.status === 'ok'
      ? { base, sessions: mergeHistoryPage(previous.sessions, result.data.sessions), cursor: result.data.nextCursor, loading: false, failed: false }
      : { ...previous, loading: false, failed: true });
  };
  return <>
    <LoadOnEnd endKey={endKey} ready={!!cursor && !extra?.loading && !extra?.failed} onLoad={() => void loadMore()} />
    {state.stale ? <StaleNotice onRetry={() => void reload()} /> : null}
    {sessions.length === 0 ? <EmptyState title="Todavía no terminaste ningún entrenamiento" description="Cuando finalices uno, va a aparecer acá con su día." />
      : groupSessionsByDate(sessions).map(group => <View key={group.date} style={[styles.group, compact && styles.compactGroup]}>
        <View style={[styles.dayHeader, compact && styles.compactHeader]}><AppText variant="title2">{historyDayLabel(group.date, today)}</AppText>
          <AppText muted numeric variant="footnote">{dayTotalsLabel(group.sessions)}</AppText></View>
        <View>{group.sessions.map((session, index) => <SessionPreviewLink key={session.id} client={client} sessionId={session.id} href={hrefOf(session.id)} exercises={session.exercisesCompleted}>
          <SessionRow session={session} divided={index > 0} onPress={() => onOpen(session.id)} /></SessionPreviewLink>)}</View>
      </View>)}
    {extra?.failed ? <BlockError message="No pudimos cargar más sesiones." onRetry={() => void loadMore()} testID="history-more-error" />
      : extra?.loading ? <AppText muted variant="caption" style={styles.loadingMore}>Cargando más sesiones…</AppText> : null}
  </>;
}

/** Reaching the end of the list (each new endKey) loads the next page: no "Ver más" button. */
function LoadOnEnd({ endKey, ready, onLoad }: { endKey: number; ready: boolean; onLoad: () => void }) {
  const last = useRef(endKey);
  useEffect(() => { if (endKey !== last.current) { last.current = endKey; if (ready) onLoad(); } }, [endKey, ready, onLoad]);
  return null;
}

const sixWeeks = <T,>(weeks: T[][]): (T | null)[][] => [...weeks, ...Array.from({ length: Math.max(0, 6 - weeks.length) }, () => Array<null>(7).fill(null))];
/**
 * The same native calendar as Entrenar (SwiftUI glass that grows into the month), painted with
 * the intensity scale. It floats over the list: opening never pushes the sessions, and the
 * month is always six weeks tall, so changing months never resizes it.
 */
function SessionsTab({ initialDate, today, refreshKey, endKey, expanded, onExpanded, onOpen }: {
  initialDate: string | null; today: string; refreshKey: number; endKey: number; expanded: boolean; onExpanded: (open: boolean) => void; onOpen: (id: string) => void;
}) {
  const { client } = useMobileApi();
  const { isDark } = useOwnlevelTheme();
  const [selected, setSelected] = useState<string | null>(initialDate);
  const [month, setMonth] = useState((initialDate ?? today).slice(0, 7));
  // The day redirect can reuse this mounted route; only a new route date replaces a local calendar choice.
  const [routeDate, setRouteDate] = useState(initialDate);
  if (routeDate !== initialDate) { setRouteDate(initialDate); setSelected(initialDate); setMonth((initialDate ?? today).slice(0, 7)); }
  const [collapsedHeight, setCollapsedHeight] = useState(106);
  const week = mondayOf(selected ?? today);
  const days = Array.from({ length: 7 }, (_, index) => shiftDay(week, index));
  const months = expanded ? [month] : [...new Set([week.slice(0, 7), days[6]!.slice(0, 7)])];
  const intensity = useHistoryMonths(client, months);
  const { levels, reload: reloadIntensity } = intensity;
  // Only a new pull-to-refresh: reloadIntensity also changes with the visible months, which must not force a reload.
  const refreshed = useRef(refreshKey);
  useEffect(() => {
    if (refreshed.current === refreshKey) return;
    refreshed.current = refreshKey;
    void reloadIntensity();
  }, [refreshKey, reloadIntensity]);
  const trained = new Set(levels?.keys() ?? []);
  const marks = weekMarks(days, today, trained, new Set(levels ? months : [])).map(mark => ({ ...mark, level: levels?.get(mark.date) }));
  const cells = sixWeeks(monthCells(buildTrainingMonth(month), today, levels ? trained : null)).map(row => row.map(cell => cell && { ...cell, level: levels?.get(cell.date) }));
  const choose = (date: string) => { setSelected(current => current === date ? null : date); setMonth(date.slice(0, 7)); onExpanded(false); };
  return <View style={styles.tab} testID="history-sessions">
    <View style={[styles.calendarSlot, { height: collapsedHeight }]}>
      {expanded ? <Pressable accessibilityLabel="Cerrar calendario" onPress={() => onExpanded(false)} style={[styles.backdrop, { backgroundColor: isDark ? 'rgba(0,0,0,0.4)' : 'rgba(0,0,0,0.18)' }]} /> : null}
      <View style={styles.calendarFloat}>
        <TrainingWeekCalendar expanded={expanded} marks={marks} month={month} monthCells={cells} today={today} years={pickerYears(today)}
          monthStatus={levels ? 'ready' : intensity.unavailable ? 'unavailable' : 'loading'} intensity={brandTokens.intensity[isDark ? 'dark' : 'light']} selected={selected}
          onExpand={() => onExpanded(true)} onCollapse={() => onExpanded(false)} onOpenDay={choose}
          onMonth={value => setMonth(value > today.slice(0, 7) ? today.slice(0, 7) : value)}
          onCollapsedHeight={height => setCollapsedHeight(current => Math.abs(current - height) < 1 ? current : height)} />
      </View>
    </View>
    {selected ? <DaySessions key={`${selected}-${refreshKey}`} client={client} date={selected} today={today} onAll={() => setSelected(null)} onOpen={onOpen} />
      : <AllSessions client={client} today={today} refreshKey={refreshKey} endKey={endKey} onOpen={onOpen} />}
  </View>;
}
function ExerciseRow({ exercise, onPress, divided }: { exercise: TrainingHistoryExercise; onPress: () => void; divided: boolean }) {
  const { colors } = useOwnlevelTheme(), compact = useCompactRows();
  const identity = [exercise.muscleLabel ?? exercise.muscleGroup, exercise.implement].filter(Boolean).join(' · ');
  const mark = exercise.lastMark ? exerciseSetLabel({ actualWeightKg: exercise.lastMark.weightKg, actualReps: exercise.lastMark.reps }, exercise.weightMode ?? 'Peso total') : null;
  return <PressFeedback variant="row" radius={0} accessibilityRole="button" accessibilityLabel={`${exercise.name}. ${mark ? `Última marca ${mark}` : 'Sin marca'}${exercise.lastDate ? `, ${shortDate(exercise.lastDate)}` : ''}`}
    onPress={onPress} testID={`history-exercise-${exercise.id}`} style={[styles.exerciseRow, compact && styles.compactExercise]}>
    {divided ? <View style={[styles.exerciseDivider, { backgroundColor: colors.border }]} /> : null}
    <View style={[styles.flex, compact && styles.tight]}>
      <AppText numberOfLines={2} variant="headline">{exercise.name}</AppText>
      {identity ? <AppText muted numberOfLines={1} variant="footnote">{identity}</AppText> : null}
    </View>
    <View style={[styles.totals, compact && styles.tight]}>
      {mark ? <AppText numeric variant="subheadline">{mark}</AppText> : null}
      {exercise.lastDate ? <AppText muted numeric variant="footnote">{shortDate(exercise.lastDate)}</AppText> : null}
    </View>
    <AppIcon color={colors.textMuted} name="chevronRight" size={15} />
  </PressFeedback>;
}

/** HI3: search + muscle chips like the library, Recientes / A–Z, last mark on the right. */
function ExercisesTab({ refreshKey, sort, onOpen }: { refreshKey: number; sort: Sort; onOpen: (id: string) => void }) {
  const { client } = useMobileApi();
  const [query, setQuery] = useState(''), [group, setGroup] = useState<string | null>(null);
  const load = useCallback((signal: AbortSignal) => client ? fetchTrainingHistoryExercises(client, signal) : Promise.resolve(UNAVAILABLE), [client]);
  const { state, reload } = useFocusedRead(load);
  useEffect(() => { if (refreshKey) void reload(); }, [refreshKey, reload]);
  const rows = useMemo(() => {
    if (state.status !== 'ready') return [];
    const needle = normalize(query);
    const filtered = state.data.filter(exercise => (!group || exercise.muscleGroup === group) &&
      normalize([exercise.name, exercise.muscleGroup, exercise.muscleLabel, exercise.implement].filter(Boolean).join(' ')).includes(needle));
    return sort === 'az' ? [...filtered].sort((left, right) => left.name.localeCompare(right.name, 'es-AR')) : filtered;
  }, [group, query, sort, state]);
  if (state.status !== 'ready') return <View style={styles.tab} testID={`history-exercises-${state.status}`}>{state.status === 'loading' ? <Skeleton label="Cargando ejercicios"><HistoryRowsSkeleton count={5} /></Skeleton>
    : <BlockError message="No pudimos cargar tus ejercicios. Tus datos siguen seguros." onRetry={() => void reload()} testID="history-exercises-error" />}</View>;
  return <View style={styles.tab} testID="history-exercises">
    {state.stale ? <StaleNotice onRetry={() => void reload()} /> : null}
    {state.data.length === 0 ? <EmptyState title="Todavía no hay ejercicios registrados" description="Aparecen acá cuando completás series en una sesión finalizada." /> : <>
      <TextField label="Buscar ejercicio" hideLabel search placeholder="Buscar ejercicio" value={query} onChangeText={setQuery} />
      <ScrollView showsVerticalScrollIndicator={false} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipScroll}>
        <GroupChip label="Todos" selected={group === null} onPress={() => setGroup(null)} />
        {MUSCLE_GROUP_OPTIONS.map(option => <GroupChip key={option.value} label={option.label} selected={group === option.value} onPress={() => setGroup(current => current === option.value ? null : option.value)} />)}
      </ScrollView>
      {/* Where you are: count, filter and order, always visible above the list. */}
      <AppText muted numeric variant="footnote" style={styles.status}>{[`${rows.length} ${rows.length === 1 ? 'ejercicio' : 'ejercicios'}`, MUSCLE_GROUP_OPTIONS.find(option => option.value === group)?.label, SORTS[sort]].filter(Boolean).join(' · ')}</AppText>
      {rows.length === 0 ? <EmptyState title="Sin resultados" description="Probá con otro nombre o grupo muscular." />
        : <ListCard>{rows.map((exercise, index) => <ExerciseRow key={exercise.id} exercise={exercise} divided={index > 0} onPress={() => onOpen(exercise.id)} />)}</ListCard>}
    </>}
  </View>;
}

/** Entrenar › Historial (HI1–HI3): one screen; the old Calendario and Día routes land here. */
export function HistoryScreen({ now = () => new Date() }: { now?: () => Date }) {
  const router = useRouter();
  const params = useLocalSearchParams();
  const sessionHref = useHistorySessionHref();
  const { colors } = useOwnlevelTheme();
  const today = isoDateForDate(now());
  const initialDate = validDate(params.date) && params.date <= today ? params.date : null;
  const [tab, setTab] = useState<Tab>(params.tab === 'exercises' ? 'exercises' : 'sessions');
  const [visited, setVisited] = useState<Record<Tab, boolean>>({ sessions: tab === 'sessions', exercises: tab === 'exercises' });
  const [refreshKey, setRefreshKey] = useState(0), [endKey, setEndKey] = useState(0), [calendarOpen, setCalendarOpen] = useState(false), [sort, setSort] = useState<Sort>('recent');
  const [entryDate, setEntryDate] = useState(initialDate);
  if (entryDate !== initialDate) {
    setEntryDate(initialDate);
    if (initialDate) { setTab('sessions'); setVisited(old => old.sessions ? old : { ...old, sessions: true }); setCalendarOpen(false); }
  }
  const nearEnd = useRef(false);
  const change = (next: Tab) => { setTab(next); setVisited(old => ({ ...old, [next]: true })); };
  const { client } = useMobileApi();
  // Prepare the chosen session during navigation; the screen joins the same reads.
  const openSession = (id: string) => { if (client) void readHistorySession(client, id); router.push(sessionHref(id)); };
  return <>
    <Stack.Screen options={{ title: 'Historial', headerLargeTitleEnabled: Platform.OS === 'ios', headerLargeTitleStyle: { color: colors.text },
      headerStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : colors.background }, headerLargeStyle: { backgroundColor: 'transparent' } }} />
    {tab === 'exercises' ? Platform.OS === 'ios' ? <Stack.Toolbar placement="right"><Stack.Toolbar.Menu icon="arrow.up.arrow.down" accessibilityLabel={`Ordenar: ${SORTS[sort]}`} separateBackground>
      {(Object.keys(SORTS) as Sort[]).map(key => <Stack.Toolbar.MenuAction key={key} icon={sort === key ? 'checkmark' : undefined} onPress={() => setSort(key)}>{SORTS[key]}</Stack.Toolbar.MenuAction>)}
    </Stack.Toolbar.Menu></Stack.Toolbar> : <Stack.Screen options={{ headerRight: () => <TrainingContextMenu width={44} name="Ordenar" onOpen={() => undefined} disabled={false} openOnTap
      actions={(Object.keys(SORTS) as Sort[]).map(key => ({ label: `${sort === key ? '✓ ' : ''}${SORTS[key]}`, onPress: () => setSort(key) }))}>
      <RoutineSheetButton label={`Ordenar: ${SORTS[sort]}`} icon="more" onPress={() => undefined} />
    </TrainingContextMenu> }} /> : null}
    {/* One scroll for both tabs, and both stay mounted once seen: switching never rebuilds the screen or its filters. */}
    <HistoryScroll testID="history-screen" scrollEventThrottle={100}
      onScrollBeginDrag={() => setCalendarOpen(false)}
      onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
        const near = contentOffset.y + layoutMeasurement.height > contentSize.height - 600;
        if (near && !nearEnd.current) setEndKey(value => value + 1);
        nearEnd.current = near;
      }}
      refreshControl={<RefreshControl refreshing={false} tintColor={colors.primary} onRefresh={() => setRefreshKey(value => value + 1)} />}>
      <View style={styles.header}>
        <ReturnToHistoryDay />
        <ExerciseSegmented accessibilityLabel="Vista de historial" value={tab} options={TABS} onChange={change} />
      </View>
      {visited.sessions ? <View style={tab === 'sessions' ? styles.tab : styles.hidden}><SessionsTab initialDate={initialDate} today={today} refreshKey={refreshKey} endKey={endKey} expanded={calendarOpen} onExpanded={setCalendarOpen} onOpen={openSession} /></View> : null}
      {visited.exercises ? <View style={tab === 'exercises' ? styles.tab : styles.hidden}><ExercisesTab refreshKey={refreshKey} sort={sort} onOpen={id => router.push(`/(tabs)/train/history/exercise/${id}`)} /></View> : null}
    </HistoryScroll>
  </>;
}
const styles = StyleSheet.create({
  header: { gap: spacing.sm },
  calendarSlot: { zIndex: 10 }, calendarFloat: { position: 'absolute', top: 0, left: 0, right: 0 },
  // Reaches far up too: the segmented control and the area under the large title dim with the list.
  backdrop: { position: 'absolute', top: -3000, left: -spacing.lg, right: -spacing.lg, height: 7000 },
  status: { paddingHorizontal: spacing.xs }, loadingMore: { textAlign: 'center' },
  group: { gap: spacing.sm },
  dayHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm, paddingHorizontal: spacing.xs, paddingTop: spacing.sm },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stat: { flexGrow: 1, flexBasis: '22%', minWidth: 72, gap: 2, padding: spacing.md },
  flex: { flex: 1, gap: 2 },
  totals: { alignItems: 'flex-end', gap: 2 },
  exerciseRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  // #814 (19): compact pilot. Rows still measure 44 pt or more.
  compactGroup: { gap: spacing.xs }, compactHeader: { paddingTop: spacing.xs }, compactStat: { padding: spacing.sm }, tight: { gap: 0 },
  compactExercise: { minHeight: brandTokens.layout.minTouch, paddingVertical: spacing.xs },
  exerciseDivider: { position: 'absolute', top: 0, left: spacing.md, right: 0, height: StyleSheet.hairlineWidth },
  tab: { gap: spacing.md }, hidden: { display: 'none' },
  // flexGrow 0: a horizontal ScrollView grows by default and stretched the chips when the list got short.
  chipScroll: { flexGrow: 0, marginHorizontal: -spacing.lg, overflow: 'visible' },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
});
