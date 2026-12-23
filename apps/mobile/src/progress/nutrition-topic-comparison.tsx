import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { REPORT_NUTRIENTS, type NutritionReport, type ReportMetric, type ReportStatistic } from '@/api/nutrition-report';
import { AppText, Heading, spacing, useOwnlevelTheme } from '@/design-system';
import { inputNutritionDate } from '@/nutrition/day-format';
import { tallyNutritionDays } from './nutrition-history-model';
import type { NutritionSection } from './nutrition-sections';
import { nutritionDifference } from './nutrition-values';
import type { DateRange } from './progress-range';

export type NutritionComparisonSide = 'A' | 'B';
export const nutritionSideLabel = { A: 'A · Período elegido', B: 'B · Referencia' } as const;
export const nutritionRangeLabel = ({ start, end }: DateRange) => `${inputNutritionDate(start)} – ${inputNutritionDate(end)}`;
/** `overview` is the Nutrición landing: the same rows, for its two figures. */
type Section = Extract<NutritionSection, 'protein' | 'targets' | 'balance' | 'macros'> | 'overview';
type Metric = { key: ReportMetric; label: string; unit: 'g' | 'kcal'; signed?: boolean };
type Summary = NutritionReport['summary'];

const protein: Metric = { key: 'protein', label: 'Proteína registrada', unit: 'g' };
const proteinTarget: Metric = { key: 'targetProtein', label: 'Objetivo histórico de proteína', unit: 'g' };
const METRICS: Record<Section, readonly Metric[]> = {
  overview: [{ key: 'calories', label: 'Calorías registradas', unit: 'kcal' }, protein],
  protein: [protein, proteinTarget],
  targets: [
    { key: 'calories', label: 'Calorías registradas', unit: 'kcal' },
    { key: 'targetCalories', label: 'Objetivo histórico de calorías', unit: 'kcal' },
    { key: 'targetDeviation', label: 'Desviación frente al objetivo de cada fecha', unit: 'kcal', signed: true },
    { key: 'expenditure', label: 'Gasto estimado', unit: 'kcal' },
  ],
  macros: [protein, { key: 'carbs', label: 'Carbohidratos', unit: 'g' }, { key: 'fat', label: 'Grasas', unit: 'g' }, proteinTarget],
  balance: [
    { key: 'balance', label: 'Balance diario estimado', unit: 'kcal', signed: true },
    { key: 'calories', label: 'Calorías registradas', unit: 'kcal' },
    { key: 'expenditure', label: 'Gasto estimado', unit: 'kcal' },
  ],
};
const decimal = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const percentage = new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 1 });
const days = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
const comparableDays = (n: number) => `${days(n)} ${n === 1 ? 'comparable' : 'comparables'}`;
const sample = (s: ReportStatistic) => `${days(s.denominator)} con dato${s.partialDays ? ` · ${days(s.partialDays)} con suma parcial` : ''}`;

export function nutritionDailyDifference(a: number | null, b: number | null, unit: Metric['unit']) {
  if (a === null || b === null) return null;
  return dailyAmount(a - b, unit, true);
}

function dailyAmount(value: number, unit: Metric['unit'], signed = false) {
  const magnitude = Math.abs(value);
  const sign = value < 0 ? '−' : signed && value > 0 ? '+' : '';
  const printed = magnitude > 0 && magnitude < 0.005 ? '< 0,01' : decimal.format(magnitude);
  return `${sign}${printed} ${unit} por día`;
}

/** Compare the recorded daily goals, including changes within either effective range. */
function historicalGoalsChanged(a: NutritionReport, b: NutritionReport, section: Section) {
  if (section === 'balance') return false;
  const keys = section === 'overview' ? ['targetCalories', 'targetProteinG'] as const : section === 'targets' ? ['targetCalories'] as const : ['targetProteinG'] as const;
  return keys.some(key => new Set([...a.days, ...b.days].filter(day => !day.isToday)
    .map(day => day[key]).filter(value => value !== null)).size > 1);
}

function ComparisonRow({ label, a, b, delta }: { label: string; a: string; b: string; delta?: string | null }) {
  const { colors } = useOwnlevelTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 375 || fontScale > 1.3;
  return <View accessible accessibilityLabel={`${label}. A: ${a}. B: ${b}${delta === undefined ? '' : `. Diferencia A menos B: ${delta ?? 'sin base para comparar'}`}`}
    style={[styles.row, { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
    <AppText variant="subheadline">{label}</AppText>
    <View style={stacked ? styles.row : styles.columns}>
      <AppText numeric style={!stacked && styles.column}>A · {a}</AppText>
      <AppText numeric style={!stacked && styles.column}>B · {b}</AppText>
    </View>
    {delta !== undefined ? <AppText muted numeric variant="footnote">A − B · {delta ?? 'Sin base para comparar'}</AppText> : null}
  </View>;
}

function distribution(section: Section, reportA: NutritionReport, reportB: NutritionReport) {
  const a = reportA.summary, b = reportB.summary;
  if (section === 'overview') return [];
  if (section === 'protein' || section === 'macros') {
    const rate = (s: Summary) => `${s.proteinHitDays} de ${comparableDays(s.proteinComparableDays)}${s.proteinComparableDays
      ? ` · ${percentage.format(s.proteinHitDays / s.proteinComparableDays)}` : ''}`;
    return [{ label: 'Objetivo histórico de proteína alcanzado', a: rate(a), b: rate(b) }];
  }
  if (section === 'targets') {
    const tally = (r: NutritionReport) => {
      const { below, near, above } = tallyNutritionDays(r.days).target;
      return `${below} por debajo · ${near} iguales (±5 %) · ${above} por encima · ${comparableDays(below + near + above)}`;
    };
    return [{ label: 'Frente al objetivo de cada fecha', a: tally(reportA), b: tally(reportB) }];
  }
  const tally = (r: NutritionReport) => {
    const { below, near, above } = tallyNutritionDays(r.days).balance;
    return `${below} con déficit · ${near} neutros (±5 %) · ${above} con superávit · ${comparableDays(below + near + above)}`;
  };
  const total = (s: Summary) => `${s.accumulatedBalance.value === null ? 'Sin dato' : nutritionDifference(s.accumulatedBalance.value)} · ${sample(s.accumulatedBalance)}`;
  return [{ label: 'Distribución del balance', a: tally(reportA), b: tally(reportB) },
    { label: 'Balance acumulado estimado', a: total(a), b: total(b) }];
}

const recorded = (r: NutritionReport) => {
  const { completedRegisteredDays: registered, finalizedDays: finalized } = r.coverage;
  return `${registered} de ${days(finalized)} ${finalized === 1 ? 'finalizado' : 'finalizados'} con registro`;
};

/** «Qué datos hay» against B: counts side by side, never subtracted (#724 D4). */
export function NutritionCoverageComparison({ report, reference }: { report: NutritionReport; reference: NutritionReport }) {
  const nutrient = (r: NutritionReport, key: (typeof REPORT_NUTRIENTS)[number]) => {
    const c = r.coverage.nutrients[key];
    return `${days(c.knownDays)} con dato · ${c.partialDays} ${c.partialDays === 1 ? 'parcial' : 'parciales'} · ${c.unknownDays} sin informar`;
  };
  const missing = (r: NutritionReport) => days(r.coverage.missingDays);
  const names = { calories: 'Calorías', protein: 'Proteína', carbs: 'Carbohidratos', fat: 'Grasas' } as const;
  return <View testID="nutrition-coverage-comparison" style={styles.section}>
    <Heading level={2}>Comparación A/B</Heading>
    <ComparisonRow label="Rangos del informe" a={nutritionRangeLabel(report.range)} b={nutritionRangeLabel(reference.range)} />
    <ComparisonRow label="Cobertura" a={recorded(report)} b={recorded(reference)} />
    <ComparisonRow label="Sin registro" a={missing(report)} b={missing(reference)} />
    {REPORT_NUTRIENTS.map(key => <ComparisonRow key={key} label={names[key]} a={nutrient(report, key)} b={nutrient(reference, key)} />)}
  </View>;
}

export function NutritionTopicComparison({ section, report, reference }: { section: Section; report: NutritionReport; reference: NutritionReport }) {
  const a = report.summary, b = reference.summary;
  const metrics = METRICS[section];
  const formatted = (stat: ReportStatistic, metric: Metric) => {
    const value = stat.value === null ? 'Sin dato' : dailyAmount(stat.value, metric.unit, metric.signed);
    return `${value} · ${sample(stat)}`;
  };
  const differentCoverage = report.range.days !== reference.range.days ||
    report.coverage.finalizedDays !== reference.coverage.finalizedDays ||
    report.coverage.completedRegisteredDays !== reference.coverage.completedRegisteredDays ||
    metrics.some(({ key }) => a.metrics[key].denominator !== b.metrics[key].denominator || a.metrics[key].partialDays !== b.metrics[key].partialDays);
  return <View testID={section === 'overview' ? 'nutrition-comparison-table' : 'nutrition-topic-comparison'} style={styles.section}>
    <Heading level={2}>Comparación A/B</Heading>
    <ComparisonRow label="Rangos del informe" a={nutritionRangeLabel(report.range)} b={nutritionRangeLabel(reference.range)} />
    {reference.range.notice ? <AppText muted variant="footnote">B · {reference.range.notice}</AppText> : null}
    <ComparisonRow label="Cobertura" a={recorded(report)} b={recorded(reference)} />
    {differentCoverage ? <AppText muted variant="footnote">La duración o la cobertura difieren entre A y B. Cada promedio usa los días de su indicador.</AppText> : null}
    {historicalGoalsChanged(report, reference, section) ? <AppText variant="footnote" testID="nutrition-comparison-goals-changed">
      Los objetivos históricos varían entre las fechas comparadas. El cumplimiento usa el objetivo de cada día.
    </AppText> : null}
    {metrics.map(metric => {
      const x = a.metrics[metric.key], y = b.metrics[metric.key];
      return <ComparisonRow key={metric.key} label={metric.label} a={formatted(x, metric)} b={formatted(y, metric)}
        delta={nutritionDailyDifference(x.value, y.value, metric.unit)} />;
    })}
    {distribution(section, report, reference).map(row => <ComparisonRow key={row.label} {...row} />)}
    {section === 'balance' ? <AppText muted numeric variant="footnote" testID="nutrition-comparison-accumulated">
      El acumulado suma {days(a.accumulatedBalance.denominator)} en A y {days(b.accumulatedBalance.denominator)} en B. No se resta: depende de cuántos días junta cada período.
    </AppText> : null}
    {report.range.end === report.today || reference.range.end === reference.today ? <AppText muted variant="footnote">
      Los agregados excluyen hoy. Podés verlo en los registros del período que lo incluye.
    </AppText> : null}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  row: { gap: spacing.xs, paddingVertical: spacing.xs },
  columns: { flexDirection: 'row', gap: spacing.md },
  column: { flex: 1 },
});
