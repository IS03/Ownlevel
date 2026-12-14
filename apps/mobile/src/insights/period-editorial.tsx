import { useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { InsightsPinnedPeriodSummary } from '@/api/performance-insights';
import { AppText, Heading, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { ChartExplanation, ChartReadout, type ChartReading } from '@/progress/chart-reading';
import { FittedChart } from '@/progress/fitted-chart';
import { changeText, WeeklyWeightRows } from '@/progress/weekly-weights';
import { formatValue } from '@/progress/progress-format';
import { MIN_WEEKLY_WEIGH_INS } from '../../../../src/lib/progress/body-evolution/weekly';
import { FeelingFinalDistribution } from './feeling-outcome-sections';
import { asideRows, summarizeFeelingOutcome } from './feelings-model';
import { exactPeriodRange, PERIOD_NUTRIENTS, periodLanes, periodWeight } from './period-model';

type Summary = InsightsPinnedPeriodSummary;
const days = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
const sessions = (n: number) => `${n} ${n === 1 ? 'sesión' : 'sesiones'}`;
const weighIns = (n: number) => `${n} ${n === 1 ? 'pesaje' : 'pesajes'}`;
const kg = (value: number) => formatValue(value, 'kg');
const decimal = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
const resultOpacity = [0.8, 0.52, 0.28];

function EditorialGrid({ items, testID }: { items: readonly { label: string; value: string; detail: string }[]; testID: string }) {
  const { width, fontScale } = useWindowDimensions();
  const { colors } = useOwnlevelTheme();
  const stacked = width < 375 || fontScale > 1.3;
  return <View testID={testID} style={styles.grid}>
    {[items.slice(0, 2), items.slice(2)].map(pair => (
      <View key={pair[0]!.label} style={!stacked && styles.columns}>
        {pair.map(item => <View key={item.label} accessible accessibilityLabel={`${item.label}. ${item.value}. ${item.detail}`}
          style={[styles.cell, !stacked && styles.column, { borderTopColor: colors.border }]}>
          <AppText muted variant="subheadline">{item.label}</AppText>
          <AppText numeric variant="title2">{item.value}</AppText>
          <AppText muted numeric variant="footnote">{item.detail}</AppText>
        </View>)}
      </View>
    ))}
  </View>;
}

export function PeriodOverview({ data }: { data: Summary }) {
  const valid = data.weight.weeks.filter(week => week.median !== null);
  const latest = valid.at(-1);
  return <EditorialGrid testID="period-overview" items={[
    { label: 'Entrenamiento', value: sessions(data.training.sessions), detail: `En ${days(data.training.trainingDays)} de entrenamiento` },
    { label: 'Comparación completa', value: data.training.strict.comparable ? String(data.training.strict.comparable) : 'Sin comparables',
      detail: `${data.training.strict.comparable} de ${data.training.strict.total} evaluadas` },
    { label: 'Alimentación registrada', value: `${data.nutrition.daysWithMeals} de ${days(data.period.days)}`, detail: 'Días con comidas' },
    { label: 'Última mediana semanal', value: latest?.median != null ? kg(latest.median) : 'Sin mediana',
      detail: latest ? `${exactPeriodRange(latest)} · ${valid.length} de ${data.weight.weeks.length} semanas con mediana` : weighIns(data.weight.weighIns) },
  ]} />;
}

function DistributionBar({ counts, total, testID }: { counts: readonly number[]; total: number; testID: string }) {
  const { colors } = useOwnlevelTheme();
  if (total <= 0) return null;
  return <View style={[styles.bar, { backgroundColor: colors.surfaceRaised }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
    {counts.map((count, index) => count > 0 ? <View key={index} style={{
      width: `${count / total * 100}%`, backgroundColor: colors.textMuted, opacity: resultOpacity[index],
    }} /> : null)}
  </View>;
}

export function PeriodTraining({ data, children }: { data: Summary; children: ReactNode }) {
  const { colors } = useOwnlevelTheme();
  const routines = [...data.routines.items].sort((a, b) => b.sessions - a.sessions);
  return <View testID="period-training" style={styles.section}>
    <Heading level={2}>Entrenamiento</Heading>
    {periodLanes(data).map(lane => <View key={lane.key} testID={`period-training-${lane.key}`} style={styles.block}>
      <AppText accessibilityRole="header" variant="headline">{lane.label}</AppText>
      {lane.count.comparable ? <>
        <AppText muted numeric variant="footnote">{lane.count.comparable} de {lane.count.total} comparables</AppText>
        <DistributionBar counts={lane.results.map(result => result.count)} total={lane.count.comparable} testID={`period-distribution-${lane.key}`} />
        <View style={styles.legend}>
          {lane.results.map((result, index) => <View key={result.label} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: colors.textMuted, opacity: resultOpacity[index] }]} />
            <AppText numeric variant="subheadline" style={styles.legendText}>{['↑', '=', '↓'][index]} {result.label} · {result.count}</AppText>
          </View>)}
        </View>
      </> : <AppText muted>{lane.empty}</AppText>}
      {lane.count.total > lane.count.comparable ? <AppText numeric muted variant="footnote">
        {lane.count.comparable === 0 ? `0 de ${lane.count.total} comparables · ` : ''}
        {lane.count.ambiguous} mezcladas · {lane.count.insufficient} sin comparación
      </AppText> : null}
    </View>)}
    {routines.length ? <View style={styles.block}>
      <AppText accessibilityRole="header" variant="headline">Rutinas por sesiones</AppText>
      {routines.slice(0, 4).map(routine => <View key={routine.routineId ?? 'free'} style={styles.block}>
        <AppText numeric variant="subheadline">{routine.name ?? 'Sin rutina'} · {sessions(routine.sessions)}</AppText>
        <DistributionBar counts={[routine.sessions]} total={data.training.sessions} testID={`period-routine-${routine.routineId ?? 'free'}`} />
      </View>)}
      <ChartExplanation label="Rutinas y fechas">
        {data.training.multipleSessionDays > 0 ? <AppText muted numeric variant="footnote">
          {days(data.training.multipleSessionDays)} con más de una sesión.
        </AppText> : null}
        {data.routines.order === 'alternating' ? <AppText muted variant="footnote">Las rutinas se alternaron: no hay un orden de una a otra.</AppText> : null}
        {data.routines.items.map(routine => <View key={routine.routineId ?? 'free'} style={styles.block}>
          <AppText numeric variant="subheadline">{routine.name ?? 'Sin rutina'} · {sessions(routine.sessions)}</AppText>
          <AppText muted numeric variant="footnote">{exactPeriodRange({ start: routine.first, end: routine.last })}</AppText>
        </View>)}
      </ChartExplanation>
    </View> : null}
    {children}
  </View>;
}

export function PeriodNutrition({ data, children }: { data: Summary; children: ReactNode }) {
  return <View testID="period-nutrition" style={styles.section}>
    <Heading level={2}>Nutrición</Heading>
    <AppText muted variant="footnote">Medianas diarias de lo registrado</AppText>
    <EditorialGrid testID="period-nutrition-medians" items={PERIOD_NUTRIENTS.map(([key, label, unit]) => {
      const nutrient = data.nutrition.nutrients[key];
      return {
        label, value: nutrient.dailyMedian === null ? 'Sin dato' : `${decimal.format(nutrient.dailyMedian)} ${unit}`,
        detail: `${nutrient.knownDays} de ${days(data.nutrition.daysWithMeals)} con dato en todas las comidas${nutrient.partialDays ? ` · ${days(nutrient.partialDays)} con datos parciales` : ''}`,
      };
    })} />
    {children}
  </View>;
}

export function PeriodWeight({ data, children }: { data: Summary; children: ReactNode }) {
  const [selected, setSelected] = useState<string | null>(null);
  const weeks = periodWeight(data);
  const valid = weeks.filter(week => week.median !== null);
  const first = valid[0], last = valid.at(-1);
  const readings = weeks.map(week => ({
    title: exactPeriodRange(week),
    value: week.median === null ? 'Sin mediana' : kg(week.median),
    detail: weighIns(week.weighIns.length),
    note: week.change !== null ? changeText(week.change) : undefined,
  }));
  const index = weeks.findIndex(week => week.start === selected);
  const prompt: ChartReading = { title: 'Mediana semanal', value: 'Recorré las semanas', detail: 'Tocá una semana para ver sus datos.', placeholder: true };
  return <View testID="period-weight" style={styles.section}>
    <Heading level={2}>Peso, semana a semana</Heading>
    <AppText muted numeric variant="footnote">{weighIns(data.weight.weighIns)} en el período · {valid.length} de {weeks.length} semanas enteras con mediana</AppText>
    {first && last ? <>
      <AppText muted numeric variant="footnote">Semanas con mediana entre {exactPeriodRange({ start: first.start, end: last.end })}</AppText>
      <ChartReadout testID="period-weight-reading" reading={readings[index] ?? prompt} candidates={readings}
        onClear={index >= 0 ? () => setSelected(null) : undefined} />
      <FittedChart testID="period-weight-chart" mode="dots" label="Medianas semanales de peso" unit="kg" range={data.period} connect
        selectedKey={selected} onSelect={key => setSelected(current => current === key ? null : key)}
        points={weeks.map((week, i) => ({
          key: week.start, start: week.start, end: week.end, value: week.median,
          text: Object.values(readings[i]!).filter(Boolean).join('. '),
        }))} />
    </> : data.weight.weighIns && weeks.length ? <AppText muted variant="footnote" testID="period-weight-insufficient">
      Ninguna semana entera reúne {MIN_WEEKLY_WEIGH_INS} pesajes.
    </AppText> : <AppText muted variant="footnote">{weeks.length ? 'Sin pesajes en estos tres meses.' : 'Sin semanas enteras en el período.'}</AppText>}
    {weeks.length > 0 || data.weight.weighIns > 0 ? <ChartExplanation label="Semanas y pesajes">
      <WeeklyWeightRows weekly={data.weight} today={data.asOf} />
      {data.weight.outside.partialWeeks > 0 ? <AppText muted numeric variant="footnote">{weighIns(data.weight.outside.partialWeeks)} en semanas incompletas del período.</AppText> : null}
    </ChartExplanation> : null}
    {children}
  </View>;
}

export function PeriodFeelings({ data, children }: { data: Summary; children: ReactNode }) {
  return <View testID="period-feelings" style={styles.section}>
    <Heading level={2}>Sensaciones al terminar</Heading>
    {data.feelings.map(summary => <View key={summary.kind} testID={`period-feeling-${summary.kind}`} style={styles.block}>
      <FeelingFinalDistribution summary={summary} outcome={summarizeFeelingOutcome(summary)} prefix={`period-${summary.kind}`} coverage />
      {asideRows(summary).length > 0 ? <ChartExplanation label={summary.kind === 'energy' ? 'Cobertura de Energía' : 'Cobertura de Fatiga'}>
        {asideRows(summary).map(row => <View key={row.key} style={styles.block}>
          <AppText numeric variant="subheadline">{row.label} · {row.value}</AppText>
          {row.detail ? <AppText muted variant="footnote">{row.detail}</AppText> : null}
        </View>)}
      </ChartExplanation> : null}
    </View>)}
    {children}
  </View>;
}

export function PeriodMethod() {
  return <ChartExplanation label="Cómo se armó el informe">
    <AppText muted variant="footnote">El informe describe tres meses civiles completos. Cada método de entrenamiento cuenta sus propias comparaciones.</AppText>
    <AppText muted variant="footnote">Las medianas de nutrición usan los días con el nutriente informado en todas las comidas registradas.</AppText>
    <AppText muted numeric variant="footnote">El peso usa semanas enteras de lunes a domingo con al menos {MIN_WEEKLY_WEIGH_INS} pesajes. Cada cambio enfrenta dos semanas consecutivas con mediana.</AppText>
    <AppText muted variant="footnote">La cobertura de sensaciones se cuenta por escala. Las asociaciones se consultan en Comparaciones.</AppText>
  </ChartExplanation>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  block: { gap: spacing.xs },
  grid: { gap: spacing.sm },
  columns: { flexDirection: 'row', gap: spacing.md },
  column: { flex: 1, minWidth: 0 },
  cell: { gap: spacing.xs, paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  bar: { height: spacing.sm, flexDirection: 'row', overflow: 'hidden', borderRadius: radius.full },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, maxWidth: '100%' },
  legendText: { flexShrink: 1 },
  swatch: { width: spacing.sm, height: spacing.sm, borderRadius: radius.full },
});
