import { useCallback, useState, type ReactNode } from 'react';
import { PeriodReading } from './period-reading';
import { ChartBar, ChartSelectionRule } from './chart-marks';
import { ChartScrub, useColumnScrub } from './chart-scrub';
import { ChartReadout, ChartOpenAction, type ChartReading } from './chart-reading';
import { haptics } from '@/platform/haptics';
import { shortRange } from './progress-range';
import { ExerciseSegmented } from '@/training/exercise-segmented';
import { Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMobileApi } from '@/api';
import {
  fetchProgressTraining,
  progressRequestKey,
  type ProgressTraining,
} from '@/api/progress';
import { AppIcon, AppText, Button, ChipGroup, Heading, PressFeedback, UnavailableState, brandTokens, radius, spacing, useOwnlevelTheme, BlockError, Skeleton, SkeletonBlock, SkeletonRows, SkeletonSection } from '@/design-system';
import { ProgressScroll } from './progress-scroll';
import { TrainingStory, TrainingDisclosure, hasTrainingBlocks } from './training-story';
import { useProgressRange } from './progress-range-context';
import { formatValue } from './progress-format';
import { useCachedRead } from '@/api/use-cached-read';
import { PortadaPointNote, sameValue, usePortadaPoint, type PortadaPoint } from './portada-point';
import { comparisonsFromTrainingHref } from '@/insights/navigation';
import { insideProgress } from '@/insights/insights-router';

type SeriesMetric = 'sets' | 'sessions' | 'minutes';
type ChartInspection = { metric: SeriesMetric; bucket: { start: string; end: string } | null };
const emptyInspection = (): ChartInspection => ({ metric: 'sets', bucket: null });
const SERIES_LABELS: Record<SeriesMetric, string> = { sets: 'Series', sessions: 'Sesiones', minutes: 'Duración' };
export { STATUS_LABELS, REASON_LABELS, signalLine } from './training-presenters';
const fmt = (n: number, digits = 1) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: digits }).format(n);
const shortDate = (date: string) =>
  new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', day: 'numeric', month: 'short' })
    .format(new Date(`${date}T12:00:00Z`))
    .replace('.', '')
    .replace('sept', 'sep');
const fullDate = (date: string) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${date}T12:00:00Z`));
const plural = (n: number, one: string, many: string) => `${fmt(n, 0)} ${n === 1 ? one : many}`;
function FlatRow({
  children,
  onPress,
  label,
  testID,
  compact,
}: {
  children: ReactNode;
  onPress?: () => void;
  label?: string;
  testID?: string;
  compact?: boolean;
}) {
  const { colors } = useOwnlevelTheme();
  const content = (
    <>
      {children}
      {onPress ? <AppIcon name="chevronRight" color={colors.textMuted} size={17} /> : null}
    </>
  );
  return onPress ? (
    <PressFeedback
      variant="row"
      radius={radius.inner}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.row, compact && styles.compact, { borderColor: colors.border }]}
    >
      {content}
    </PressFeedback>
  ) : (
    <View
      testID={testID}
      accessible={!!label}
      accessibilityLabel={label}
      style={[styles.row, compact && styles.compact, { borderColor: colors.border }]}
    >
      {content}
    </View>
  );
}
function TrainingChart({ data, inspection, onInspect }: { data: ProgressTraining; inspection: ChartInspection; onInspect: (next: ChartInspection) => void }) {
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const { metric } = inspection;
  const max = Math.max(1, ...data.series.map(p => p[metric]));
  const bucket = { day: 'día', week: 'semana', month: 'mes' }[data.period.bucket];
  const inCourse = data.series.some(p => p.start <= data.today && p.end >= data.today);
  const shown = (value: number) => metric === 'minutes' ? formatValue(value, null, 'duration') : `${fmt(value, 0)} ${SERIES_LABELS[metric].toLocaleLowerCase('es-AR')}`;
  const selected = data.series.find(p => p.start === inspection.bucket?.start && p.end === inspection.bucket?.end);
  const Selector = fontScale > 1.3 ? ChipGroup : ExerciseSegmented;
  // Same temporal buckets; only their drawing width changes. Never fill a missing interval.
  const slot = Math.max(brandTokens.layout.minTouch, (brandTokens.layout.minTouch + brandTokens.space.lg) * Math.max(1, fontScale));
  const columns = useColumnScrub(data.series.map(p => p.start), slot);
  const read = (p: ProgressTraining['series'][number]): ChartReading => ({
    title: p.start === p.end ? fullDate(p.start) : shortRange(p, data.today), value: shown(p[metric]),
    detail: `${plural(p.sessions, 'sesión', 'sesiones')} · Total del intervalo${p.start <= data.today && p.end >= data.today ? ' · En curso' : ''}`,
  });
  const overview: ChartReading = { title: 'Período completo', value: shown(data.summary[metric]), detail: inspection.bucket ? 'El intervalo seleccionado ya no está disponible.' : `${SERIES_LABELS[metric]} por ${bucket} · Tocá una barra para consultar` };

  return <View style={styles.section}>
    <Heading level={2}>Evolución</Heading>
    {/* SwiftUI reports its intrinsic height after mounting; keep the picker inside the row Yoga has allocated. */}
    <View style={styles.selector}>
      <Selector accessibilityLabel="Medida del gráfico" value={metric}
        options={(Object.keys(SERIES_LABELS) as SeriesMetric[]).map(value => ({ value, label: SERIES_LABELS[value] }))}
        onChange={metric => onInspect({ ...inspection, metric })} />
    </View>
    <AppText muted variant="footnote">Actividad registrada · no mide ganancia muscular ni rendimiento.</AppText>
    <ChartReadout testID={selected ? "training-bucket-inspection" : "training-bucket-overview"} reading={selected ? read(selected) : overview}
      candidates={[overview, ...data.series.map(read)]} accessibilityLabel={selected ? `${fullDate(selected.start)} – ${fullDate(selected.end)}, ${shown(selected[metric])}, ${read(selected).detail}` : undefined} onClear={selected ? () => onInspect({ metric, bucket: null }) : undefined} />
    <View>
      <ScrollView showsVerticalScrollIndicator={false} horizontal scrollEnabled={columns.scrollEnabled} onLayout={columns.onLayout} showsHorizontalScrollIndicator={false} style={styles.chartScroll}
        contentContainerStyle={styles.chartContent} accessibilityLabel={`Actividad: ${SERIES_LABELS[metric].toLocaleLowerCase('es-AR')} por ${bucket}`}>
        <ChartScrub scrubID="training-chart-scrub" {...columns.scrub} selected={selected?.start ?? null} testID="training-chart" style={[styles.bars, { minWidth: data.series.length * slot }]}
          onSelect={start => { const p = data.series.find(p => p.start === start); if (p) onInspect({ metric, bucket: { start: p.start, end: p.end } }); }}>
          {data.series.map(p => {
            const value = p[metric], current = p.start <= data.today && p.end >= data.today;
            const isSelected = selected?.start === p.start && selected?.end === p.end;
            const range = p.start === p.end ? fullDate(p.start) : `${fullDate(p.start)} – ${fullDate(p.end)}`;
            return <Pressable key={`${p.start}:${p.end}`} testID={`training-bucket-${p.start}`} accessibilityRole="button"
              accessibilityLabel={`${range}, ${shown(value)}${current ? ', en curso' : ''}`}
              accessibilityState={{ selected: isSelected }} accessibilityHint="Inspecciona el valor y su intervalo sin abrir otra pantalla."
              onPress={() => { haptics.selection(); onInspect({ metric, bucket: isSelected ? null : { start: p.start, end: p.end } }); }}
              style={[styles.barColumn, { minWidth: slot }]}>
              <View style={styles.plot} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <ChartSelectionRule selected={isSelected} />
                <ChartBar testID={`training-bar-${p.start}${value === 0 ? '-zero' : ''}`} height={value === 0 ? 1 : 110 * value / max}
                  zero={value === 0} soft={current} style={{ width: '60%', maxWidth: brandTokens.space.xxl, alignSelf: 'center' }} />
              </View>
              <AppText muted numeric variant="caption" style={styles.center}>{shortDate(p.start)}{p.start !== p.end ? `\n– ${shortDate(p.end)}` : ''}</AppText>
            </Pressable>;
          })}
        </ChartScrub>
      </ScrollView>
    </View>
    <AppText muted variant="caption">{SERIES_LABELS[metric]} por {bucket}{inCourse ? ` · ${data.period.bucket === 'day' ? 'hoy' : data.period.bucket === 'week' ? 'esta semana' : 'este mes'} en curso` : ''}</AppText>
    {data.period.bucket === 'day' ? <ChartOpenAction label="Ver día y sesiones originales" onPress={selected && selected.start === selected.end && selected.sessions > 0 ?
      () => router.push({ pathname: '/history/day/[date]', params: { date: selected.start } }) : undefined} /> : null}

  </View>;
}
function Content({ data, version, inspection, onInspect, portada }: { data: ProgressTraining; version: number; inspection: ChartInspection; onInspect: (next: ChartInspection) => void;
  portada: { point: PortadaPoint; matched: boolean } | null }) {
  // The held range, so what starts over with the period (the open disclosure) also does so when its own reading lands.
  const { query, compare } = useProgressRange();
  const scope = `${progressRequestKey(query, compare)}:${version}`;
  const chart = portada ? <><PortadaPointNote point={portada.point} matched={portada.matched} reason="Este gráfico no tiene ese mismo intervalo con esas series: no seleccionamos otro en su lugar." /><TrainingChart data={data} inspection={inspection} onInspect={onInspect} /></> : null;
  return <TrainingStory data={data} scope={scope} chart={portada ? chart : <TrainingDisclosure title="Actividad en el tiempo" initialOpen={inspection.bucket !== null || !hasTrainingBlocks(data)}><TrainingChart data={data} inspection={inspection} onInspect={onInspect} /></TrainingDisclosure>} />;
}
export function TrainingTrendsScreen() {
  const router = useRouter(),
    { client } = useMobileApi(),
    { colors } = useOwnlevelTheme(),
    { query, compare } = useProgressRange();
  const load = useCallback(
    (c: NonNullable<typeof client>, signal: AbortSignal) => fetchProgressTraining(c, query, signal, compare),
    [query, compare],
  );
  const key = progressRequestKey(query, compare);
  const { state, data, isPrevious, refresh } = useCachedRead(client, 'training', key, load, { keepPrevious: true });
  const point = usePortadaPoint();
  // `fromPortada`: still the scope this screen opened with and nothing touched yet. Any other account, period or
  // comparison, or the reader's own choice, retires the portada point.
  const [saved, setSaved] = useState({ client, key, inspection: emptyInspection(), fromPortada: true, version: 0 });
  const sameScope = saved.client === client && saved.key === key;
  if (!sameScope) setSaved({ client, key, inspection: emptyInspection(), fromPortada: false, version: saved.version + 1 });
  const portada = sameScope && saved.fromPortada ? point : null;
  // Only the same datum: the spark counts completed sets per interval, exactly as this chart's sets bucket.
  const match = portada && data ? data.series.find(p => p.start === portada.start && p.end === portada.end && sameValue(p.sets, portada.value)) : undefined;
  const inspection = !sameScope ? emptyInspection() : match ? { metric: 'sets' as const, bucket: { start: match.start, end: match.end } } : saved.inspection;
  const onInspect = (next: ChartInspection) => setSaved({ client, key, inspection: next, fromPortada: false, version: saved.version });
  return (
    <ProgressScroll
      title="Entrenamiento"
      periodPickerTestID="training-period-picker"
      compactPeriod
      testID="training-trends-screen"
      refreshControl={
        <RefreshControl
          refreshing={state.status === 'ready' && state.refreshing}
          onRefresh={() => void refresh()}
          tintColor={colors.primary}
        />
      }
    >
      {state.status === 'loading' && !data ? (
        <Skeleton label="Cargando Entrenamiento"><SkeletonBlock height={200} /><SkeletonSection titleWidth="38%"><SkeletonRows count={3} /></SkeletonSection></Skeleton>
      ) : !data ? (
        <UnavailableState
          title="No pudimos cargar Entrenamiento"
          description="Tus datos siguen seguros. Revisá la conexión e intentá nuevamente."
          action={<Button label="Reintentar" onPress={() => void refresh()} />}
        />
      ) : (
        <PeriodReading active={isPrevious} veil testID="progress-reading">
          {state.status !== 'ready' && !isPrevious ? (
            <BlockError message="No se pudo actualizar. Mostramos la última lectura confirmada." onRetry={() => void refresh()} />
          ) : null}
          <Content version={saved.version} data={data} inspection={inspection} onInspect={onInspect} portada={portada ? { point: portada, matched: !!match } : null} />
        </PeriodReading>
      )}
      {/* #518 · The fixed door to Comparaciones. Asks for nothing here; going back returns to this screen and its period. */}
      <FlatRow onPress={() => router.navigate(insideProgress(comparisonsFromTrainingHref, true))} label="Ver Comparaciones: cada sesión con lo tuyo y con la anterior" testID="training-trends-comparisons">
        <View style={styles.text}>
          <AppText variant="headline">Comparaciones</AppText>
          <AppText muted variant="footnote">Cada sesión con lo tuyo y con la anterior, ejercicio por ejercicio.</AppText>
        </View>
      </FlatRow>
      <FlatRow onPress={() => router.push('/(tabs)/train/history')} label="Ver el historial de entrenamientos">
        <View style={styles.text}>
          <AppText variant="headline">Historial</AppText>
          <AppText muted variant="footnote">Cada sesión, día por día, en Entrenar.</AppText>
        </View>
      </FlatRow>
    </ProgressScroll>
  );
}
const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  row: {
    minHeight: 64,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  compact: { minHeight: 44, paddingVertical: 10 },
  text: { flex: 1, gap: 4 },
  selector: { overflow: 'hidden' },
  bars: { flexDirection: 'row', alignItems: 'flex-start', flexGrow: 1 },
  barColumn: { flex: 1, gap: spacing.sm, minHeight: brandTokens.layout.minTouch, paddingHorizontal: spacing.sm },
  plot: { height: 136, justifyContent: 'flex-end' },
  center: { textAlign: 'center' },
  chartScroll: { flexGrow: 0 }, chartContent: { minWidth: '100%' },
  stack: { gap: spacing.sm },
});
