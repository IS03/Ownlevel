import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { RefreshControl, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMobileApi } from '@/api';
import { fetchNutritionReport, reportQueryKey, type NutritionReport, type ReportQuery } from '@/api/nutrition-report';
import { fetchProgressNutritionTiming, progressRequestKey } from '@/api/progress';
import { isDeniedRead } from '@/api/resource';
import { AnimatedNumber, AppIcon, AppText, Button, UnavailableState, spacing, typography, useOwnlevelTheme, BlockError, Skeleton, SkeletonBlock, SkeletonRows, SkeletonSection, InlineUnavailable } from '@/design-system';
import { PeriodReading } from './period-reading';
import { ProgressScroll } from './progress-scroll';
import type { DateRange } from './progress-range';
import { nutritionRangeLabel } from './nutrition-topic-comparison';
import { useProgressRange } from './progress-range-context';
import { PRESET_LABELS, formatDelta, formatValue } from './progress-format';
import { ProgressRow } from './progress-row';
import { useProgressResource } from './use-progress-resource';
import { useCachedRead } from '@/api/use-cached-read';
import { useProgressRouteRange } from './use-progress-route-range';
import { NutritionChart, type NutritionChartNutrient, type NutritionInspection } from './nutrition-chart';
import { NutritionTopics, NutritionTopicContent } from './nutrition-panorama';
import { NUTRITION_SECTIONS, nutritionSection } from './nutrition-sections';
import { nutritionChartDayHref } from './nutrition-chart-navigation';
import { timingHeadline } from './meal-times-model';
import { figuresFitInRow, useMeasuredWidth } from './figure-layout';
import { PortadaPointNote, usePortadaPoint, type PortadaPoint } from './portada-point';

function TimingEntry() {
  const { client } = useMobileApi(),
    router = useRouter(),
    { colors } = useOwnlevelTheme();
  const { query } = useProgressRange();
  const load = useCallback(
    (c: NonNullable<typeof client>, signal: AbortSignal) => fetchProgressNutritionTiming(c, query, signal),
    [query],
  );
  const { state, data } = useProgressResource(client, `timing|${progressRequestKey(query)}`, load);
  // Two lines reserved (scaled with Dynamic Type): consulting, error and the usual result keep the row's height.
  const { fontScale } = useWindowDimensions();
  const subtitle = data
    ? timingHeadline(data.current).text
    : state.status === 'loading'
      ? 'Consultando comidas con hora…'
      : 'No pudimos consultar cuándo comés.';
  return (
    <ProgressRow
      testID="nutrition-timing-entry"
      label={`Cuándo comés, ${subtitle}`}
      onPress={() => router.push('/(tabs)/progress/trends/meal-times')}
    >
      <AppIcon name="clock" color={colors.textMuted} size={20} />
      <View style={styles.grow}>
        <AppText variant="headline">Cuándo comés</AppText>
        <AppText numeric muted variant="footnote" style={{ minHeight: 2 * typography.footnote.lineHeight * fontScale }}>
          {subtitle}
        </AppText>
      </View>
    </ProgressRow>
  );
}
/** One line for both numbers: how many days the averages cover, never repeated per number. */
function daysText(report: NutritionReport) {
  const c = report.summary.metrics.calories, p = report.summary.metrics.protein;
  const days = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
  const partial = c.partialDays ? ` · ${days(c.partialDays)} con suma parcial` : '';
  const protein = p.denominator !== c.denominator ? ` (proteína: ${days(p.denominator)})` : '';
  return `Promedio de ${days(c.denominator)} con dato${protein}${partial}${report.days.some((d) => d.isToday) ? ', sin contar hoy' : ''}`;
}
type InspectionProps = { selection: NutritionInspection; onSelect: (next: NutritionInspection) => void; portada?: PortadaPoint | null;
  onCompare: () => void; nutrient: NutritionChartNutrient; onNutrient: (next: NutritionChartNutrient) => void; stages: boolean; onStages: (next: boolean) => void };
// The portada averages the complete days of an interval; this chart shows each day: never the same datum.
const NO_DAILY_EQUIVALENT = 'La portada promedia los días completos de ese intervalo y este gráfico muestra cada día: no hay un dato equivalente para seleccionar.';
function ReportContent({ report, reference, referenceRange, selection, onSelect, portada, nutrient, onNutrient, stages, onStages, onCompare }: { report: NutritionReport; reference?: NutritionReport; referenceRange?: DateRange } & InspectionProps) {
  const router = useRouter();
  const { compareOn, compareText } = useProgressRange();
  const section = nutritionSection(useLocalSearchParams().section);
  const openDate = (date: string) => { const href = nutritionChartDayHref(date, section); if (href) router.push(href); };
  const { width, fontScale, onLayout } = useMeasuredWidth();
  if (section) return <>
    {report.range.notice ? <AppText accessibilityRole="alert">{report.range.notice}</AppText> : null}
    {compareOn && !reference ? <AppText muted numeric variant="caption">Período elegido</AppText> : null}
    {referenceRange && !reference ? <AppText muted numeric variant="footnote">B · {nutritionRangeLabel(referenceRange)}</AppText> : null}
    <NutritionTopicContent key={`${reportQueryKey(report.range.requested)}|${section}`} section={section} report={report} reference={reference} onDate={openDate} />
  </>;
  const figures = (['calories', 'protein'] as const).map((key, i) => {
    const stat = report.summary.metrics[key], unit = i === 0 ? 'kcal' : 'g';
    const previous = reference?.summary.metrics[key].value;
    const targetStat = report.summary.metrics[i === 0 ? 'targetCalories' : 'targetProtein'];
    const value = stat.value === null ? null : formatValue(stat.value, i === 0 ? null : 'g', 'integer');
    const target = targetStat.value === null ? null : `${formatValue(targetStat.value, unit, 'integer')} (${targetStat.denominator} ${targetStat.denominator === 1 ? 'día' : 'días'})`;
    // The reference value keeps its unit; the difference is between the two rounded daily averages, as before.
    const spokenVersus = compareOn && reference ? previous === null || previous === undefined ? 'sin dato'
      : `${formatValue(previous, unit, 'integer')}${stat.value !== null ? `, diferencia ${formatDelta(Math.round(stat.value) - Math.round(previous), unit, 'integer')}` : ''}` : null;
    const name = i === 0 ? 'Calorías' : 'Proteína';
    const label = `${name}: ${value === null ? 'sin dato' : `${formatValue(stat.value, unit, 'integer')} por día`}${target ? `. Objetivo histórico promedio ${target}` : ''}${spokenVersus ? `. ${compareText}: ${spokenVersus}` : ''}`;
    return { key, value, number: stat.value, format: (n: number) => formatValue(n, i === 0 ? null : 'g', 'integer'), caption: i === 0 ? 'kcal por día' : 'proteína por día', label };
  });
  const stacked = !figuresFitInRow({ texts: figures.map(f => f.value ?? '—'), width, fontScale, variant: 'heroNumber' });
  const missingDays = report.coverage.missingDays;
  return (
    <>
      {missingDays > 0 ? <AppText muted>{missingDays === 1 ? 'Falta 1 día con comidas' : `Faltan ${missingDays} días con comidas`}</AppText> : null}
      {report.range.preset !== report.range.requested.period ? (
        <AppText>Mostrando {PRESET_LABELS[report.range.preset]}.</AppText>
      ) : null}
      {report.range.notice ? <AppText accessibilityRole="alert">{report.range.notice}</AppText> : null}
      {report.status === 'empty' ? (
        <AppText muted>
          {report.days.some(d => d.mealCount > 0) ? 'Hay entradas registradas sin valores nutricionales utilizables.' : 'No hay comidas ni resúmenes históricos en este período. Los días sin registro no se cuentan como cero.'}
        </AppText>
      ) : null}
      <View style={styles.section} testID="nutrition-progress-summary" onLayout={onLayout}>
        <View testID="nutrition-progress-figures" style={[styles.primary, stacked && styles.stacked]}>
          {figures.map(f => (
            <View key={f.key} testID={`nutrition-progress-${f.key}`} style={styles.grow} accessible accessibilityLabel={f.label}>
              <AnimatedNumber value={f.number} format={f.format} variant={f.key === 'calories' ? 'heroNumber' : 'title2'} />
              <AppText muted variant="footnote">{f.caption}</AppText>
            </View>
          ))}
        </View>
        {compareOn && reference ? <View testID="nutrition-comparison-table">
          {[{name:'Este período', data:report}, {name:compareText ? `Anterior · ${compareText}` : 'Anterior', data:reference}].map(row => <View key={row.name} accessible
            accessibilityLabel={`${row.name}. ${daysText(row.data)}. Calorías: ${formatValue(row.data.summary.metrics.calories.value, 'kcal', 'integer')}. Proteína: ${formatValue(row.data.summary.metrics.protein.value, 'g', 'integer')}.`}
            style={{paddingVertical:spacing.sm, gap:spacing.xs}}>
            <View style={[styles.primary, stacked && styles.stacked]}>
              <AppText variant="footnote" style={styles.grow}>{row.name}</AppText>
              <AppText numeric variant="footnote">{formatValue(row.data.summary.metrics.calories.value, 'kcal', 'integer')} · {formatValue(row.data.summary.metrics.protein.value, 'g', 'integer')}</AppText>
            </View>
            <AppText muted variant="caption">{daysText(row.data)}</AppText>
          </View>)}
        </View> : <AppText muted numeric variant="footnote">{daysText(report)}</AppText>}

      </View>
      {portada ? <PortadaPointNote point={portada} matched={false} reason={NO_DAILY_EQUIVALENT} /> : null}
      <NutritionChart report={report} reference={reference} selection={selection} onSelect={onSelect} onDate={openDate} nutrient={nutrient} onNutrient={onNutrient} stages={stages} onStages={onStages} />
      <NutritionTopics report={report} timing={<TimingEntry />} onCompare={onCompare} />
    </>
  );
}
function ReportWithReference({ report, referenceRange, selection, onSelect, refreshRevision, portada, nutrient, onNutrient, stages, onStages, onCompare }: {
  report: NutritionReport; referenceRange?: DateRange; refreshRevision: number;
} & InspectionProps) {
  const { client } = useMobileApi();
  const from = referenceRange?.start, to = referenceRange?.end;
  const query = useMemo<ReportQuery | null>(() => from && to ? { period: 'custom', from, to } : null, [from, to]);
  const key = query ? reportQueryKey(query) : null;
  const sameReading = key !== null && key === reportQueryKey(report.range.requested);
  const load = useCallback(
    (c: NonNullable<typeof client>, signal: AbortSignal) => fetchNutritionReport(c, query!, signal),
    [query],
  );
  const { state, data, refresh } = useCachedRead(key && !sameReading ? client : null, 'nutrition-report', key ?? '', load);
  const seenRefresh = useRef(refreshRevision);
  useEffect(() => {
    if (seenRefresh.current === refreshRevision) return;
    seenRefresh.current = refreshRevision;
    if (key && !sameReading) void refresh();
  }, [key, sameReading, refreshRevision, refresh]);
  const reference = key ? sameReading ? report : data : undefined;
  return (
    <>
      {key && !sameReading && (state.status === 'loading' ? (
        <AppText muted variant="caption">Cargando el período de comparación…</AppText>
      ) : state.status !== 'ready' ? (isDeniedRead(state) ? (
        <InlineUnavailable
          message={reference ? 'No pudimos actualizar la comparación. Mostramos la última lectura confirmada.' : 'No pudimos cargar el período de comparación'}
          actionLabel="Reintentar comparación"
          onAction={() => void refresh()}
        />
      ) : (
        <BlockError
          message={reference ? 'No pudimos actualizar la comparación. Mostramos la última lectura confirmada.' : 'No pudimos cargar el período de comparación'}
          onRetry={() => void refresh()}
          testID="nutrition-comparison-error"
        />
      )) : null)}
      <ReportContent onCompare={onCompare} report={report} reference={reference} referenceRange={referenceRange}
        selection={selection} onSelect={onSelect} portada={portada} nutrient={nutrient} onNutrient={onNutrient} stages={stages} onStages={onStages} />
    </>
  );
}
/** The comparison goes with the report on screen: a previous report is never set against the new reference. */
function HeldReport({ compares, ...props }: { compares: boolean } & Omit<ComponentProps<typeof ReportWithReference>, 'referenceRange'>) {
  const { compare } = useProgressRange();
  return <ReportWithReference {...props} referenceRange={compares ? compare ?? undefined : undefined} />;
}
function NutritionReportResource() {
  const { client } = useMobileApi(),
    { colors } = useOwnlevelTheme();
  const { query, compare } = useProgressRange();
  const section = nutritionSection(useLocalSearchParams().section);
  const [openCompare, setOpenCompare] = useState(false);
  const load = useCallback(
    (c: NonNullable<typeof client>, signal: AbortSignal) => fetchNutritionReport(c, query, signal),
    [query],
  );
  const { state, data, isPrevious, refresh } = useCachedRead(client, 'nutrition-report', reportQueryKey(query), load, { keepPrevious: true });
  const scope = `${reportQueryKey(query)}|${compare?.start ?? ''}|${compare?.end ?? ''}`;
  const point = usePortadaPoint();
  // The portada context stays until the reader chooses a bar or the account/period/comparison changes.
  const [saved, setSaved] = useState({ client, scope, selection: null as NutritionInspection, fromPortada: true });
  const currentScope = saved.client === client && saved.scope === scope;
  const selection = currentScope ? saved.selection : null;
  if (!currentScope) setSaved({ client, scope, selection: null, fromPortada: false });
  const onSelect = (selection: NutritionInspection) => setSaved({ client, scope, selection, fromPortada: false });
  const portada = currentScope && saved.fromPortada ? point : null;
  // #519 · Calories first. The nutrient outlives period, A/B and refreshes on this screen, and the trip to a day's meals.
  const [nutrient, setNutrient] = useState<NutritionChartNutrient>('calories');
  // #531 · «Etapas» starts off and, like the nutrient, outlives side, period and refreshes on this screen.
  const [stages, setStages] = useState(false);
  const [referenceRevision, setReferenceRevision] = useState(0);
  const refreshAll = () => {
    void refresh();
    setReferenceRevision((v) => v + 1);
  };
  return (
    <ProgressScroll
      title={section ? NUTRITION_SECTIONS[section] : 'Nutrición'} compactPeriod periodPickerTestID="nutrition-period-picker"
      openSheet={openCompare ? 'compare' : null} onSheetOpened={() => setOpenCompare(false)}
      testID="nutrition-trends-screen"
      refreshControl={
        <RefreshControl
          refreshing={state.status === 'ready' && state.refreshing}
          onRefresh={refreshAll}
          tintColor={colors.primary}
        />
      }
    >
      {state.status === 'loading' && !data ? (
        <Skeleton label="Cargando Nutrición"><SkeletonBlock height={200} /><SkeletonSection titleWidth="38%"><SkeletonRows count={3} /></SkeletonSection></Skeleton>
      ) : data ? (
        <PeriodReading active={isPrevious} veil testID="progress-reading">
          {state.status !== 'ready' && !isPrevious ? (
            <BlockError message="No se pudo actualizar. Mostramos la última lectura confirmada de este período." onRetry={() => void refresh()} />
          ) : null}
          <HeldReport
            compares={section !== 'coverage'}
            onCompare={() => setOpenCompare(true)} refreshRevision={referenceRevision}
            report={data}
            selection={selection} onSelect={onSelect} portada={portada} nutrient={nutrient} onNutrient={setNutrient} stages={stages} onStages={setStages}
          />
        </PeriodReading>
      ) : (
        <UnavailableState
          title="No pudimos cargar Nutrición"
          description="Revisá la conexión e intentá nuevamente."
          action={<Button label="Reintentar" onPress={() => void refresh()} />}
        />
      )}
    </ProgressScroll>
  );
}
export function NutritionTrendsScreen() {
  const applied = useProgressRouteRange();
  return applied ? <NutritionReportResource /> : <Skeleton label="Cargando Nutrición"><SkeletonBlock height={200} /></Skeleton>;
}
const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  primary: { flexDirection: 'row', gap: spacing.lg },
  stacked: { flexDirection: 'column' },
  context: { gap: spacing.xs },
  grow: { flex: 1, gap: spacing.xs },
});
