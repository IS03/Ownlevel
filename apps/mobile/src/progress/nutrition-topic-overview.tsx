import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { NutritionReport, ReportMetric, ReportStatistic } from '@/api/nutrition-report';
import { AnimatedNumber, AppText, Heading, spacing, useOwnlevelTheme } from '@/design-system';
import { inputNutritionDate as date } from '@/nutrition/day-format';
import { FittedChart, type FittedPoint } from './fitted-chart';
import { ChartReadout, type ChartReading } from './chart-reading';
import { buildNutritionHistoryGroups, defaultNutritionGrouping, summarizeNutritionRows } from './nutrition-history-model';
import type { NutritionMacro } from './nutrition-topic-history';
import { nutritionDifference as signed, nutritionValue as value } from './nutrition-values';
import { daysBetween } from './progress-range';
import { nutritionRangeLabel, nutritionSideLabel, NutritionTopicComparison } from './nutrition-topic-comparison';

type Section = 'protein' | 'targets' | 'balance' | 'macros';
const count = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
const MACROS = { protein: 'Proteína', carbs: 'Carbohidratos', fat: 'Grasas' } as const;
const daysUsed = (stat: ReportStatistic) => `${count(stat.denominator)} con dato${stat.partialDays ? ` · ${stat.partialDays} ${stat.partialDays === 1 ? 'parcial' : 'parciales'}` : ''}`;
const distributionOpacity = [0.64, 0.32, 0.85];

function Figures({ items }: { items: { label: string; number: number | null; format: (n: number) => string; detail: string }[] }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 375 || fontScale > 1.3;
  const { colors } = useOwnlevelTheme();
  return <View style={[styles.figures, stacked && styles.stacked]}>
    {items.map(item => <View key={item.label} accessible accessibilityLabel={`${item.label}. ${item.number === null ? 'Sin dato' : item.format(item.number)}. ${item.detail}`}
      style={[styles.figure, !stacked && styles.column, { borderColor: colors.border }]}>
      <AppText variant="subheadline">{item.label}</AppText>
      <AnimatedNumber value={item.number} format={item.format} variant="title2" />
      <AppText muted numeric variant="footnote">{item.detail}</AppText>
    </View>)}
  </View>;
}

function Distribution({ label, parts, denominator }: { label: string; parts: readonly { label: string; count: number }[]; denominator: number }) {
  const { colors } = useOwnlevelTheme();
  return <View accessible accessibilityLabel={`${label}. ${count(denominator)} comparables. ${parts.map(item => `${item.label}: ${item.count}`).join(', ')}`} style={styles.panel}>
    <AppText variant="headline" numeric>{label} · {count(denominator)} comparables</AppText>
    {denominator > 0 ? <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {parts.map((item, i) => item.count > 0 ? <View key={item.label} style={{ width: `${item.count / denominator * 100}%`, backgroundColor: colors.text, opacity: distributionOpacity[i] }} /> : null)}
    </View> : null}
    <View style={styles.figures}>
      {parts.map((item, i) => <View key={item.label} style={styles.legendItem}>
        <View style={[styles.swatch, { backgroundColor: colors.text, opacity: distributionOpacity[i] }]} />
        <AppText muted numeric variant="footnote" style={styles.legendText}>{item.label} {item.count}</AppText>
      </View>)}
    </View>
  </View>;
}

export function NutritionTopicOverview({ section, report, reference, macro, macroControl }: {
  section: Section; report: NutritionReport; reference?: NutritionReport; macro: NutritionMacro; macroControl?: ReactNode;
}) {
  const s = report.summary, m = s.metrics;
  const measure = (label: string, stat: ReportStatistic, unit: 'g' | 'kcal', difference = false) => ({
    label, number: stat.value, format: (n: number) => difference ? signed(n) : value(n, unit), detail: daysUsed(stat),
  });
  return <>
    {reference ? <NutritionTopicComparison section={section} report={report} reference={reference} /> : <View style={styles.section} testID={`nutrition-${section}-summary`}>
      <Heading level={2}>Resumen del período</Heading>
      {section === 'protein' ? <>
        <Figures items={[
          measure('Promedio diario registrado', m.protein, 'g'),
          measure('Objetivo histórico medio', m.targetProtein, 'g'),
        ]} />
        <Distribution label="Objetivo de cada fecha" denominator={s.proteinComparableDays} parts={[
          { label: 'Alcanzado', count: s.proteinHitDays }, { label: 'Por debajo', count: s.proteinComparableDays - s.proteinHitDays },
        ]} />
      </> : section === 'targets' ? <>
        <Figures items={[
          measure('Calorías registradas por día', m.calories, 'kcal'),
          measure('Objetivo histórico medio', m.targetCalories, 'kcal'),
        ]} />
        <Figures items={[
          measure('Diferencia diaria en días comparables', m.targetDeviation, 'kcal', true),
          measure('Gasto estimado por día', m.expenditure, 'kcal'),
        ]} />
        <Distribution label="Frente al objetivo de cada fecha" denominator={m.targetDeviation.denominator} parts={[
          { label: 'Por debajo', count: s.belowTargetDays }, { label: 'Exacto', count: s.exactTargetDays }, { label: 'Por encima', count: s.aboveTargetDays },
        ]} />
      </> : section === 'balance' ? <>
        <Figures items={[
          measure('Balance acumulado estimado', s.accumulatedBalance, 'kcal', true),
          measure('Balance estimado por día', m.balance, 'kcal', true),
        ]} />
        <Distribution label="Balance estimado" denominator={m.balance.denominator} parts={[
          { label: 'Déficit', count: s.deficitDays }, { label: 'Balance cero', count: s.neutralDays }, { label: 'Superávit', count: s.surplusDays },
        ]} />
        <AppText muted variant="footnote">Calorías registradas menos el gasto estimado de cada fecha.</AppText>
      </> : <>
        <Figures items={(Object.keys(MACROS) as NutritionMacro[]).map(key => measure(MACROS[key], m[key], 'g'))} />
        <AppText muted variant="footnote">Promedio por día con dato. Cada nutriente usa sus propios registros.</AppText>
      </>}
      {report.range.end === report.today ? <AppText muted variant="footnote">El resumen y la evolución no cuentan el día de hoy.</AppText> : null}
    </View>}
    {macroControl}
    <TopicEvolution key={`${section === 'macros' ? macro : section}|${report.range.start}|${report.range.end}`} section={section} report={report} reference={reference} macro={macro} />
  </>;
}

function topicSeries(report: NutritionReport, section: Section, metric: ReportMetric) {
  const grouping = defaultNutritionGrouping(report.range.days);
  const buckets = grouping === 'day' ? [...report.days].reverse().map(day => ({
    start: day.date, end: day.date, summary: summarizeNutritionRows([day]), openDay: day.isToday,
  })) : buildNutritionHistoryGroups(report.days, grouping).reverse().map(group => ({
    ...group, openDay: group.rows.length === 1 && group.rows[0]!.isToday,
  }));
  const signedMetric = section === 'targets' || section === 'balance';
  const data = buckets.map(bucket => {
    const stat = bucket.summary.metrics[metric];
    const goal = section === 'protein' ? bucket.summary.metrics.targetProtein : null;
    const reading: ChartReading = {
      title: bucket.start === bucket.end ? date(bucket.start) : nutritionRangeLabel(bucket),
      value: stat.value === null ? 'Sin dato' : signedMetric ? signed(stat.value) : value(stat.value, 'g'),
      detail: bucket.openDay ? 'Hoy en curso · fuera de los agregados'
        : `${daysUsed(stat)}${bucket.end === report.today ? ' · sin contar hoy' : ''}`,
      note: goal?.denominator ? `Objetivo histórico: ${value(goal.value, 'g')} · ${count(goal.denominator)} comparables`
        : section === 'balance' && stat.denominator ? `Acumulado estimado: ${signed(bucket.summary.accumulatedBalance.value)}` : undefined,
    };
    const point: FittedPoint = {
      key: bucket.start, start: bucket.start, end: bucket.end, value: stat.value, partial: stat.partialDays > 0,
      target: goal && goal.denominator === stat.denominator ? goal.value : null,
      text: [reading.title, reading.value, reading.detail, reading.note].filter(Boolean).join('. '),
    };
    return { point, reading };
  });
  return { range: report.range, grouping, data };
}

type TopicSeries = ReturnType<typeof topicSeries>;
const groupingLabel = { day: 'por día', week: 'promedio diario por semana', month: 'promedio diario por mes' } as const;
const hasPoints = (series: TopicSeries) => series.data.some(({ point }) => point.value !== null || point.companion?.value != null);

/** Only pair calendar buckets if their relative positions and widths actually match. */
function canPair(a: TopicSeries, b: TopicSeries) {
  return a.range.days === b.range.days && a.grouping === b.grouping && a.data.length === b.data.length &&
    a.data.every(({ point }, index) => {
      const other = b.data[index]!.point;
      return daysBetween(a.range.start, point.start) === daysBetween(b.range.start, other.start) &&
        daysBetween(point.start, point.end) === daysBetween(other.start, other.end);
    });
}

function TopicChartPanel({ series, title, chartID, unit, bounds, color }: {
  series: TopicSeries; title: string; chartID: string; unit: 'g' | 'kcal'; bounds?: { low: number; high: number }; color?: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const inspected = series.data.find(item => item.point.key === selected)?.reading;
  const fallback: ChartReading = { title, value: 'Recorré el gráfico', detail: 'Tocá un tramo para ver el valor y su cobertura.', placeholder: true };
  if (!hasPoints(series)) return <AppText muted>Sin datos para graficar en este período.</AppText>;
  return <>
    <ChartReadout testID={chartID === 'nutrition-topic-chart' ? 'nutrition-topic-readout' : `${chartID}-readout`} reading={inspected ?? fallback}
      candidates={series.data.map(item => item.reading)} onClear={inspected ? () => setSelected(null) : undefined} />
    <FittedChart testID={chartID} label={title} mode="bars" points={series.data.map(item => item.point)} color={color}
      range={series.range} selectedKey={selected} onSelect={key => setSelected(current => current === key ? null : key)}
      unit={unit} bounds={bounds} showScale={!bounds} animateBars={false} />
  </>;
}

function TopicEvolution({ section, report, reference, macro }: {
  section: Section; report: NutritionReport; reference?: NutritionReport; macro: NutritionMacro;
}) {
  const { colors } = useOwnlevelTheme();
  const metric: ReportMetric = section === 'macros' ? macro : section === 'targets' ? 'targetDeviation' : section;
  const unit = section === 'targets' || section === 'balance' ? 'kcal' : 'g';
  const title = section === 'targets' ? 'Diferencia con el objetivo' : section === 'balance' ? 'Balance diario estimado'
    : section === 'macros' ? MACROS[macro] : 'Proteína registrada';
  const a = useMemo(() => topicSeries(report, section, metric), [report, section, metric]);
  const b = useMemo(() => reference ? topicSeries(reference, section, metric) : null, [reference, section, metric]);
  const paired: TopicSeries | null = b && canPair(a, b) ? { ...a, data: a.data.map(({ point, reading }, index) => {
    const other = b.data[index]!;
    return {
      point: { ...point, companion: other.point, text: `A: ${point.text}. B: ${other.point.text}` },
      reading: {
        title: `Tramo ${index + 1} de ${a.data.length}`,
        value: `A · ${reading.value}   B · ${other.reading.value}`,
        detail: `A · ${reading.title}: ${reading.detail}. B · ${other.reading.title}: ${other.reading.detail}.`,
        note: [reading.note ? `A · ${reading.note}` : null, other.reading.note ? `B · ${other.reading.note}` : null].filter(Boolean).join(' · '),
      },
    };
  }) } : null;
  const values = b ? [a, b].flatMap(series => series.data.flatMap(({ point }) => [point.value, point.target]
    .filter((v): v is number => v != null))) : [];
  const bounds = b ? { low: Math.min(0, ...values), high: Math.max(1, ...values) } : undefined;
  const axisValue = (number: number) => unit === 'kcal' ? signed(number) : value(number, unit);
  return <View style={styles.section} testID={`nutrition-${section}-evolution`}>
    <Heading level={2}>Evolución</Heading>
    <AppText muted variant="subheadline">{title}{b ? '' : ` · ${groupingLabel[a.grouping]}`}</AppText>
    {b && bounds ? <>
      {values.length > 0 ? <AppText numeric muted variant="footnote">Escala común · {axisValue(bounds.low)} – {axisValue(bounds.high)}</AppText> : null}
      {paired ? <>
        <AppText muted variant="footnote">Tramos por posición dentro de cada período · {groupingLabel[a.grouping]}</AppText>
        <AppText numeric variant="footnote" style={{ color: colors.primary }}>{nutritionSideLabel.A} · {nutritionRangeLabel(a.range)}</AppText>
        <AppText numeric muted variant="footnote">{nutritionSideLabel.B} · {nutritionRangeLabel(b.range)}</AppText>
        <TopicChartPanel key={`${b.range.start}|${b.range.end}`} series={paired} unit={unit} title={`${title}, A y B por posición`}
          bounds={bounds} chartID="nutrition-topic-chart-paired" />
      </> : <>
        <AppText numeric variant="footnote">{nutritionSideLabel.A} · {nutritionRangeLabel(a.range)} · {groupingLabel[a.grouping]}</AppText>
        <TopicChartPanel series={a} unit={unit} title={`A · ${title}`} bounds={bounds} chartID="nutrition-topic-chart" />
        <AppText numeric muted variant="footnote">{nutritionSideLabel.B} · {nutritionRangeLabel(b.range)} · {groupingLabel[b.grouping]}</AppText>
        <TopicChartPanel key={`${b.range.start}|${b.range.end}`} series={b} unit={unit} title={`B · ${title}`}
          bounds={bounds} color={colors.textMuted} chartID="nutrition-topic-chart-reference" />
      </>}
    </> : <TopicChartPanel series={a} unit={unit} title={title} chartID="nutrition-topic-chart" />}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  panel: { gap: spacing.xs },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  stacked: { flexDirection: 'column' },
  figure: { gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  column: { flex: 1 },
  bar: { flexDirection: 'row', height: spacing.sm, overflow: 'hidden' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, maxWidth: '100%' },
  legendText: { flexShrink: 1 },
  swatch: { width: spacing.sm, height: spacing.sm },
});
