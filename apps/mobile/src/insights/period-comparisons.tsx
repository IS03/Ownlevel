import { useCallback, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useMobileApi } from '@/api';
import type { MobileApiClient } from '@/api/client';
import { useCachedRead } from '@/api/use-cached-read';
import { fetchInsightsPinnedPeriod, fetchPeriodExploration, type InsightsPinnedPeriodSummary } from '@/api/performance-insights';
import { isDeniedRead } from '@/api/resource';
import { AppText, LinkRow, spacing, useOwnlevelTheme, BlockError, Skeleton, SkeletonRows, InlineUnavailable } from '@/design-system';
import { ChartExplanation } from '@/progress/chart-reading';
import { exactPeriodDate, exactPeriodRange, PERIOD_NUTRIENTS } from './period-model';
import { matchesPeriodAnchor, monthlyPeriodFacts, samePeriodRevision } from './period-comparisons-model';
import { postsText } from './feelings-model';

type Summary = InsightsPinnedPeriodSummary;
type Column = { label: string; start: string; end: string };
type Cell = { value: string; detail?: string };
type ComparisonRow = { label: string; cells: Cell[] };
const monthFormatter = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', month: 'long' });
const number = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const days = (count: number) => `${count} ${count === 1 ? 'día' : 'días'}`;
const sessions = (count: number) => `${count} ${count === 1 ? 'sesión' : 'sesiones'}`;
const weighIns = (count: number) => `${count} ${count === 1 ? 'pesaje' : 'pesajes'}`;
const value = (amount: number | null, unit: string) => amount === null ? 'Sin dato' : `${amount > 0 && amount < 0.005 ? '< 0,01' : number.format(amount)} ${unit}`;
const recordedDays = (count: number, total: number) => `${count} de ${days(total)}`;
const coverage = (known: number, partial: number, recorded: number) =>
  `${recordedDays(known, recorded)} con dato completo${partial ? ` · ${days(partial)} con dato parcial` : ''}`;
const countComparison = (count: { comparable: number; total: number }): Cell =>
  ({ value: count.total ? `${count.comparable} de ${count.total}` : 'Sin casos', detail: count.total ? 'Comparables' : undefined });

function ComparisonTable({ columns, rows }: { columns: Column[]; rows: ComparisonRow[] }) {
  const { width, fontScale } = useWindowDimensions();
  const { colors } = useOwnlevelTheme();
  const stacked = width < 375 || fontScale > 1.3;
  return <View style={styles.section}>
    <View style={stacked ? styles.stack : styles.columns}>
      {columns.map(column => <View key={column.start} style={[styles.stack, !stacked && styles.column]} accessible
        accessibilityLabel={`${column.label}. ${exactPeriodRange(column)}`}>
        <AppText variant="headline">{column.label}</AppText>
        <AppText numeric muted variant="footnote">{exactPeriodDate(column.start)} – {exactPeriodDate(column.end)}</AppText>
      </View>)}
    </View>
    {rows.map(row => <View key={row.label} style={[styles.metric, { borderTopColor: colors.border }]}>
      <AppText accessibilityRole="header" variant="subheadline">{row.label}</AppText>
      <View style={stacked ? styles.stack : styles.columns}>
        {row.cells.map((cell, index) => {
          const column = columns[index]!;
          return <View key={column.start} style={[styles.stack, !stacked && styles.column]} accessible
            accessibilityLabel={`${column.label}. ${row.label}. ${cell.value}${cell.detail ? `. ${cell.detail}` : ''}`}>
            {stacked ? <AppText muted variant="caption">{column.label}</AppText> : null}
            <AppText numeric variant="subheadline">{cell.value}</AppText>
            {cell.detail ? <AppText muted numeric variant="footnote">{cell.detail}</AppText> : null}
          </View>;
        })}
      </View>
    </View>)}
  </View>;
}

function ReadingError({ message, label, refresh }: { message: string; label: string; refresh: () => void }) {
  return <InlineUnavailable message={message} actionLabel={label} onAction={refresh} />;
}

function RevisionNotice({ refresh, label, refreshSummary }: { refresh: () => void; label: string; refreshSummary: () => void }) {
  return <View style={styles.section}>
    <ReadingError message="Los registros cambiaron. Actualizá el informe para comparar la misma revisión." label={label} refresh={refresh} />
    <LinkRow label="Actualizar informe principal" onPress={refreshSummary} />
  </View>;
}

function MonthlyComparison({ current, refreshSummary }: { current: Summary; refreshSummary: () => void }) {
  const { client } = useMobileApi();
  const { asOf } = current;
  const load = useCallback((c: MobileApiClient, signal: AbortSignal) => fetchPeriodExploration(c, asOf, signal), [asOf]);
  const { state, data, refresh } = useCachedRead(client, 'progress-extra', `performance-insights|period-explore|${asOf}`, load, { revalidateWhileOpen: false });
  const months = useMemo(() => data ? monthlyPeriodFacts(data) : [], [data]);
  const retry = { label: 'Reintentar mes a mes', refresh: () => { void refresh(); } };

  if (state.status === 'loading' && !data) return <Skeleton label="Cargando mes a mes"><SkeletonRows count={3} /></Skeleton>;
  if (!data || data.integrity !== 'valid' || !matchesPeriodAnchor(data, asOf)) return isDeniedRead(state) ? <ReadingError message="No pudimos cargar mes a mes." {...retry} />
    : <BlockError message="No pudimos cargar mes a mes." onRetry={retry.refresh} testID="period-monthly-error" />;
  if (!samePeriodRevision(current, data)) return <RevisionNotice refreshSummary={refreshSummary} {...retry} />;

  const columns = months.map(({ start, end }) => ({
    start, end, label: monthFormatter.format(new Date(`${start}T12:00:00Z`)),
  }));
  const rows: ComparisonRow[] = [
    { label: 'Entrenamiento', cells: months.map(month => ({ value: sessions(month.sessions), detail: `${recordedDays(month.trainingDays, month.days)} entrenados` })) },
    { label: 'Comparación completa', cells: months.map(month => countComparison(month.strict)) },
    { label: 'Con contexto parcial', cells: months.map(month => countComparison(month.partial)) },
    { label: 'Alimentación registrada', cells: months.map(month => ({ value: recordedDays(month.daysWithMeals, month.days), detail: 'Días con comidas' })) },
    ...PERIOD_NUTRIENTS.map(([, label], index) => ({ label: `${label} · mediana diaria`, cells: months.map(month => {
      const stat = month.nutrition[index]!;
      return { value: value(stat.median, stat.unit), detail: coverage(stat.count, stat.partial, month.daysWithMeals) };
    }) })),
    { label: 'Peso · mediana de pesajes diarios', cells: months.map(month => ({
      value: value(month.weight.median, 'kg'), detail: `${weighIns(month.weight.count)} en ${days(month.days)}`,
    })) },
  ];
  return <View style={styles.section} testID="period-monthly-comparison">
    {state.status !== 'ready' ? <BlockError message="Mostramos la última lectura confirmada de mes a mes." onRetry={retry.refresh} testID="period-monthly-error" /> : null}
    <ComparisonTable columns={columns} rows={rows} />
    <AppText muted variant="footnote">Las medianas usan registros por fecha. Cada nutriente toma los días con el dato en todas las comidas registradas.</AppText>
    <AppText muted variant="footnote">Sensaciones y rutinas se detallan por semana en Semanas y días.</AppText>
  </View>;
}

function PreviousComparison({ current, refreshSummary }: { current: Summary; refreshSummary: () => void }) {
  const { client } = useMobileApi();
  // Anchoring to the first day of the current quarter selects the three civil months before it.
  const asOf = current.period.start;
  const load = useCallback((c: MobileApiClient, signal: AbortSignal) => fetchInsightsPinnedPeriod(c, asOf, signal), [asOf]);
  const { state, data, refresh } = useCachedRead(client, 'progress-extra', `performance-insights|period-at|${asOf}`, load, { revalidateWhileOpen: false });
  const retry = { label: 'Reintentar trimestre anterior', refresh: () => { void refresh(); } };
  if (state.status === 'loading' && !data) return <Skeleton label="Cargando el trimestre anterior"><SkeletonRows count={3} /></Skeleton>;
  if (!data || data.integrity !== 'valid' || !matchesPeriodAnchor(data, asOf)) return isDeniedRead(state) ? <ReadingError message="No pudimos cargar el trimestre anterior." {...retry} />
    : <BlockError message="No pudimos cargar el trimestre anterior." onRetry={retry.refresh} testID="period-previous-error" />;
  if (!samePeriodRevision(current, data)) return <RevisionNotice refreshSummary={refreshSummary} {...retry} />;

  const reports = [current, data];
  const rows: ComparisonRow[] = [
    { label: 'Entrenamiento', cells: reports.map(report => ({
      value: sessions(report.training.sessions), detail: `${recordedDays(report.training.trainingDays, report.period.days)} entrenados`,
    })) },
    { label: 'Comparación completa', cells: reports.map(report => countComparison(report.training.strict)) },
    { label: 'Con contexto parcial', cells: reports.map(report => countComparison(report.training.partial)) },
    { label: 'Alimentación registrada', cells: reports.map(report => ({ value: recordedDays(report.nutrition.daysWithMeals, report.period.days), detail: 'Días con comidas' })) },
    ...PERIOD_NUTRIENTS.map(([key, label, unit]) => ({ label: `${label} · mediana diaria`, cells: reports.map(report => {
      const stat = report.nutrition.nutrients[key];
      return { value: value(stat.dailyMedian, unit), detail: coverage(stat.knownDays, stat.partialDays, report.nutrition.daysWithMeals) };
    }) })),
    { label: 'Peso · última mediana semanal', cells: reports.map(report => {
      const weeks = report.weight.weeks.filter(week => week.median !== null), last = weeks.at(-1);
      return { value: value(last?.median ?? null, 'kg'),
        detail: `${last ? `${exactPeriodRange(last)} · ` : ''}${weeks.length} de ${report.weight.weeks.length} semanas con mediana · ${weighIns(report.weight.weighIns)} en el período` };
    }) },
    ...(['energy', 'fatigue'] as const).map(kind => ({ label: kind === 'energy' ? 'Energía al terminar' : 'Fatiga al terminar',
      cells: reports.map(report => {
        const summary = report.feelings.find(feeling => feeling.kind === kind)!;
        const posts = summary.byPrior.reduce((counts, row) => counts.map((count, i) => count + row.posts[i]!),
          summary.priorNotComparable.posts);
        const distribution = postsText(kind, posts);
        return { value: `${summary.capture.atFinish} de ${sessions(summary.sessions.completed)}`,
          detail: distribution ? `Con respuesta válida · ${distribution}` : 'Con respuesta válida' };
      }),
    })),
  ];
  return <View style={styles.section} testID="period-previous-comparison">
    {state.status !== 'ready' ? <ReadingError message="Mostramos la última lectura confirmada del trimestre anterior." {...retry} /> : null}
    <ComparisonTable columns={[{ ...current.period, label: 'Período del informe' }, { ...data.period, label: 'Trimestre anterior' }]} rows={rows} />
    <AppText muted variant="footnote">Cada período conserva sus días y muestras. El peso muestra la última semana con mediana de cada período.</AppText>
  </View>;
}

export function PeriodComparisons({ current, refreshSummary }: { current: Summary; refreshSummary: () => void }) {
  return <View style={styles.section}>
    <ChartExplanation label="Mes a mes">
      <MonthlyComparison current={current} refreshSummary={refreshSummary} />
    </ChartExplanation>
    <ChartExplanation label="Trimestre anterior">
      <PreviousComparison current={current} refreshSummary={refreshSummary} />
    </ChartExplanation>
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  columns: { flexDirection: 'row', gap: spacing.sm },
  column: { flex: 1, minWidth: 0 },
  stack: { gap: spacing.xs },
  metric: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
});
