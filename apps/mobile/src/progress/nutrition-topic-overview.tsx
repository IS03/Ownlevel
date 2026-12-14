import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { NutritionReport, ReportMetric, ReportStatistic } from '@/api/nutrition-report';
import { AppText, Heading, spacing, useOwnlevelTheme } from '@/design-system';
import { inputNutritionDate as date } from '@/nutrition/day-format';
import { FittedChart, type FittedPoint } from './fitted-chart';
import { ChartReadout, type ChartReading } from './chart-reading';
import { buildNutritionHistoryGroups, defaultNutritionGrouping, summarizeNutritionRows } from './nutrition-history-model';
import type { NutritionMacro } from './nutrition-topic-history';
import { nutritionDifference as signed, nutritionValue as value } from './nutrition-values';

type Section = 'protein' | 'targets' | 'balance' | 'macros';
const count = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
const MACROS = { protein: 'Proteína', carbs: 'Carbohidratos', fat: 'Grasas' } as const;
const daysUsed = (stat: ReportStatistic) => `${count(stat.denominator)} con dato${stat.partialDays ? ` · ${stat.partialDays} ${stat.partialDays === 1 ? 'parcial' : 'parciales'}` : ''}`;
const distributionOpacity = [0.64, 0.32, 0.85];

function Figures({ items }: { items: { label: string; amount: string; detail: string }[] }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 375 || fontScale > 1.3;
  const { colors } = useOwnlevelTheme();
  return <View style={[styles.figures, stacked && styles.stacked]}>
    {items.map(item => <View key={item.label} accessible accessibilityLabel={`${item.label}. ${item.amount === '—' ? 'Sin dato' : item.amount}. ${item.detail}`}
      style={[styles.figure, !stacked && styles.column, { borderColor: colors.border }]}>
      <AppText variant="subheadline">{item.label}</AppText>
      <AppText numeric variant="title2">{item.amount}</AppText>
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

export function NutritionTopicOverview({ section, report, macro, macroControl }: {
  section: Section; report: NutritionReport; macro: NutritionMacro; macroControl?: ReactNode;
}) {
  const s = report.summary, m = s.metrics;
  const measure = (label: string, stat: ReportStatistic, unit: 'g' | 'kcal', difference = false) => ({
    label, amount: difference ? signed(stat.value) : value(stat.value, unit), detail: daysUsed(stat),
  });
  return <>
    <View style={styles.section} testID={`nutrition-${section}-summary`}>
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
    </View>
    {macroControl}
    <TopicEvolution key={section === 'macros' ? macro : section} section={section} report={report} macro={macro} />
  </>;
}

function TopicEvolution({ section, report, macro }: { section: Section; report: NutritionReport; macro: NutritionMacro }) {
  const [selected, setSelected] = useState<string | null>(null);
  const grouping = defaultNutritionGrouping(report.range.days);
  const buckets = useMemo(() => grouping === 'day' ? [...report.days].reverse().map(day => ({
    start: day.date, end: day.date, summary: summarizeNutritionRows([day]), openDay: day.isToday,
  })) : buildNutritionHistoryGroups(report.days, grouping).reverse().map(group => ({
    ...group, openDay: group.rows.length === 1 && group.rows[0]!.isToday,
  })), [report.days, grouping]);
  const metric: ReportMetric = section === 'macros' ? macro : section === 'targets' ? 'targetDeviation' : section;
  const unit = section === 'targets' || section === 'balance' ? 'kcal' : 'g';
  const title = section === 'targets' ? 'Diferencia con el objetivo' : section === 'balance' ? 'Balance diario estimado'
    : section === 'macros' ? MACROS[macro] : 'Proteína registrada';
  const sign = section === 'targets' || section === 'balance';
  const data = buckets.map(bucket => {
    const stat = bucket.summary.metrics[metric];
    const goal = section === 'protein' ? bucket.summary.metrics.targetProtein : null;
    const reading: ChartReading = {
      title: bucket.start === bucket.end ? date(bucket.start) : `${date(bucket.start)} – ${date(bucket.end)}`,
      value: stat.value === null ? 'Sin dato' : sign ? signed(stat.value) : value(stat.value, unit),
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
  const inspected = data.find(item => item.point.key === selected)?.reading;
  const fallback: ChartReading = { title, value: 'Recorré el gráfico', detail: 'Tocá un tramo para ver el valor y su cobertura.', placeholder: true };
  return <View style={styles.section} testID={`nutrition-${section}-evolution`}>
    <Heading level={2}>Evolución</Heading>
    <AppText muted variant="subheadline">{title} · {grouping === 'day' ? 'por día' : grouping === 'week' ? 'promedio diario por semana' : 'promedio diario por mes'}</AppText>
    {data.some(item => item.point.value !== null) ? <>
      <ChartReadout testID="nutrition-topic-readout" reading={inspected ?? fallback}
        candidates={data.map(item => item.reading)} onClear={inspected ? () => setSelected(null) : undefined} />
      <FittedChart testID="nutrition-topic-chart" label={title} mode="bars" points={data.map(item => item.point)}
        range={report.range} selectedKey={selected} onSelect={key => setSelected(current => current === key ? null : key)}
        unit={unit} animateBars={false} />
    </> : <AppText muted>Sin datos para graficar en este período.</AppText>}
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
