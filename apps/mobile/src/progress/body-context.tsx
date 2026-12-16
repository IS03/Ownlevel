import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileApi } from '@/api';
import { fetchNutritionReport, type ReportDailyRow } from '@/api/nutrition-report';
import { fetchProgressBody, fetchProgressExplore, fetchProgressMetrics, fetchProgressTraining, type ProgressBodyMetric } from '@/api/progress';
import { useCachedRead } from '@/api/use-cached-read';
import { AppIcon, AppSheet, AppText, Heading, InlineUnavailable, LinkRow, SheetHeader, SkeletonBlock, appIconSize, brandTokens, pressedStyle, radius, spacing, useAppSheetDismiss, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { triggerHaptic } from '@/platform/haptics';
import { fetchNutritionStages } from '@/api/nutrition-stages';
import { bodyWeekRange, bodyWeekReference, intervalStages } from './body-context-model';
import { nutritionValue } from './nutrition-values';
import { FittedChart } from './fitted-chart';
import { formatBodyDate } from '@/body/body-model';
import { arrowDelta, formatValue } from './progress-format';
import { daysBetween, shortRange, type DateRange } from './progress-range';
import { useProgressResource } from './use-progress-resource';
import { nutritionChartDayHref } from './nutrition-chart-navigation';
import { metricOriginalHref } from './metrics-chart-navigation';
import { isBodyChartMetric } from './body-chart-navigation';
import { BodyPointInspection, widestText, type BodyContextPoint } from './body-point-inspection';

const NUTRIENTS = [
  { key: 'nutrition.kcal', field: 'calories', label: 'Calorías', unit: 'kcal' },
  { key: 'nutrition.protein', field: 'protein', label: 'Proteína', unit: 'g' },
  { key: 'nutrition.carbs', field: 'carbs', label: 'Carbohidratos', unit: 'g' },
  { key: 'nutrition.fat', field: 'fat', label: 'Grasas', unit: 'g' },
] as const;
type ContextChoice = { key: string; label: string; detail?: string | null };
const INTERVAL_CHOICES: ContextChoice[] = [
  { key: 'nutrition.kcal', label: 'Alimentación', detail: 'Calorías, proteína, carbohidratos y grasas' },
  { key: 'training.sets', label: 'Entrenamiento', detail: 'Sesiones, series, duración y grupos musculares' },
];
const TRAINING_CHOICES: ContextChoice[] = [
  { key: 'training.sets', label: 'Series' },
  { key: 'training.sessions', label: 'Sesiones' },
  { key: 'training.minutes', label: 'Duración', detail: 'Incluye descansos' }];
const CONTEXT_GROUPS = [
  { title: 'Alimentación', choices: NUTRIENTS.map(n => ({ key: n.key, label: n.label, detail: n.unit })) },
  { title: 'Entrenamiento', choices: TRAINING_CHOICES },
];
const metricChoiceId = (key: string) => key.startsWith('metric.') ? key.slice(7) : null;
const choiceLabel = ({ key, label, detail }: ContextChoice) => metricChoiceId(key) && detail ? `${label} · ${detail}` : label;
const queryFor = (range: DateRange) => ({ period: 'custom' as const, from: range.start, to: range.end });
const rangeKey = (range: DateRange) => `${range.start}|${range.end}`;
const amount = (value: number | null, unit: 'kcal' | 'g') => value === null ? 'Sin dato' : nutritionValue(value, unit);
type Coverage = { denominator: number; partialDays: number };
const coverageText = (stat: Coverage, eligible: number) =>
  `${stat.denominator} de ${eligible} días con dato${stat.partialDays ? ` · ${stat.partialDays} ${stat.partialDays === 1 ? 'parcial' : 'parciales'}` : ''}`;
function nutritionCoverageText(stats: (Coverage & { label: string })[], eligible: number) {
  const first = stats[0];
  if (first && stats.every(s => s.denominator === first.denominator && s.partialDays === first.partialDays)) return coverageText(first, eligible);
  return `Días con dato de ${eligible} cerrados · ${stats.map(s => `${s.label}: ${s.denominator}${s.partialDays ? ` (${s.partialDays} ${s.partialDays === 1 ? 'parcial' : 'parciales'})` : ''}`).join(' · ')}`;
}
const datesText = (range: DateRange) => `${formatBodyDate(range.start)} → ${formatBodyDate(range.end)}`;

function ReadNotice({ loading, unavailable, retained, retry }: { loading: boolean; unavailable: boolean; retained: boolean; retry: () => void }) {
  if (loading) return <SkeletonBlock height={100} />;
  if (!unavailable) return null;
  return <InlineUnavailable message={retained ? 'No se pudo actualizar. Mostramos la última lectura confirmada.' : 'No pudimos consultar este contexto. No significa que no haya registros.'} actionLabel="Reintentar" onAction={retry} />;
}
function ContextPicker({ range, selected, onPick, onClose, interval = false }: { range: DateRange; selected: ContextChoice; onPick: (choice: ContextChoice) => void; onClose: () => void; interval?: boolean }) {
  const { colors } = useOwnlevelTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // This modal sits above the tab navigator, so its scroll ends at the window's own safe area.
  const bottomInset = initialWindowMetrics?.insets.bottom ?? insets.bottom;
  return <AppSheet onClose={onClose} closeLabel="Cerrar desde el fondo" testID="body-context-picker" style={{
    backgroundColor: colors.background,
    maxHeight: Math.max(0, height - insets.top - brandTokens.layout.screenPadding),
    paddingLeft: insets.left,
    paddingRight: insets.right,
  }}>
    <ContextPickerContent range={range} selected={selected} onPick={onPick} interval={interval} bottomInset={bottomInset} />
  </AppSheet>;
}

function ContextPickerContent({ range, selected, onPick, interval, bottomInset }: { range: DateRange; selected: ContextChoice; onPick: (choice: ContextChoice) => void; interval: boolean; bottomInset: number }) {
  const dismiss = useAppSheetDismiss();
  const { colors } = useOwnlevelTheme();
  const reduced = useReduceMotion();
  const { client } = useMobileApi();
  const { start, end } = range;
  const load = useCallback((c: NonNullable<typeof client>, signal: AbortSignal) => fetchProgressMetrics(c, queryFor({ start, end }), null, signal), [start, end]);
  const { state, data, refresh, snapshot } = useCachedRead(client, 'progress-extra', `body-context-choices|${rangeKey(range)}`, load);
  const activeMetrics = (data?.definitions ?? []).filter(d => d.isActive).map(d => ({ key: `metric.${d.id}`, label: d.name, detail: d.unit }));
  const canPickMetrics = state.status === 'ready' && !state.refreshing;
  const selectedId = metricChoiceId(selected.key);
  const selectedDefinition = selectedId ? data?.definitions.find(d => d.id === selectedId) : undefined;
  const archived = selectedDefinition?.isActive === false;
  const missing = !!selectedId && canPickMetrics && !!data && !selectedDefinition;
  const groups: { title: string | null; choices: ContextChoice[]; notice?: ReactNode }[] = [
    ...(interval ? [{ title: null, choices: INTERVAL_CHOICES }] : CONTEXT_GROUPS),
    { title: 'Métricas activas', choices: activeMetrics, notice: <>
      <ReadNotice loading={state.status === 'loading'} unavailable={state.status !== 'ready' && state.status !== 'loading'} retained={!!data} retry={() => void refresh()} />
      {state.status === 'ready' && state.refreshing ? <AppText muted variant="footnote">Actualizando tus métricas…</AppText> : null}
      {canPickMetrics && !activeMetrics.length ? <AppText muted variant="footnote">No tenés métricas activas.</AppText> : null}
    </> },
  ];

  function pick(choice: ContextChoice) {
    // A metric can be archived by a refresh while a row press or the dismissal is in flight.
    const id = metricChoiceId(choice.key);
    const findChoice = () => {
      if (!id) return choice;
      const latest = snapshot();
      if (latest.status !== 'ready' || latest.refreshing) return undefined;
      const definition = latest.current.data.definitions.find(d => d.id === id && d.isActive);
      return definition ? { key: choice.key, label: definition.name, detail: definition.unit } : undefined;
    };
    if (!findChoice()) return;
    triggerHaptic('stepperChange');
    dismiss(() => {
      const current = findChoice();
      if (current) onPick(current);
    });
  }

  return <>
    <SheetHeader title="Qué querés mirar" closeLabel="Cerrar Mirar" onClose={() => dismiss()} />
    <ScrollView testID="body-context-picker-scroll" style={styles.pickerScroll} contentInsetAdjustmentBehavior="never"
      automaticallyAdjustsScrollIndicatorInsets={false} scrollIndicatorInsets={{ bottom: bottomInset }}
      contentContainerStyle={[styles.pickerContent, { paddingBottom: bottomInset + spacing.sm }]}>
      {archived || missing ? <AppText accessibilityLiveRegion="polite" variant="footnote">
        {archived ? `${selectedDefinition.name} está archivada.` : `${selected.label} ya no está disponible para elegir.`} Seguís viendo su historial. Podés elegir otra opción.
      </AppText> : null}
      {groups.map(({ title, choices, notice }) => <View key={title ?? 'interval'} style={styles.pickerGroup}>
        {title ? <AppText accessibilityRole="header" muted variant="subheadline">{title}</AppText> : null}
        {notice}
        {choices.map((choice, index) => {
          const checked = choice.key === selected.key;
          const disabled = !!metricChoiceId(choice.key) && !canPickMetrics;
          return <Pressable key={choice.key} accessibilityRole="button" accessibilityState={{ selected: checked, disabled }}
            accessibilityLabel={choice.detail ? `${choice.label}, ${choice.detail}` : choice.label}
            disabled={disabled} onPress={() => pick(choice)}
            style={({ pressed }) => [styles.pickerRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, disabled && styles.pickerDisabled, pressedStyle(pressed, reduced)]}>
            <View style={styles.pickerText}>
              <AppText variant="headline" style={checked ? { color: colors.primary } : undefined}>{choice.label}</AppText>
              {choice.detail ? <AppText muted variant="footnote">{choice.detail}</AppText> : null}
            </View>
            {checked ? <AppIcon color={colors.primary} name="checkmark" size={appIconSize.row} /> : null}
          </Pressable>;
        })}
      </View>)}
    </ScrollView>
  </>;
}
function ContextStages({ range, today }: { range: DateRange; today?: string }) {
  const { client } = useMobileApi();
  const { state, data: list, refresh } = useProgressResource(client, 'body-context-stages', fetchNutritionStages);
  const items = list ? intervalStages(list, range) : [];
  return <View style={styles.section} testID="body-context-stages">
    <ReadNotice loading={state.status === 'loading'} unavailable={state.status !== 'ready' && state.status !== 'loading'} retained={!!list} retry={() => void refresh()} />
    {!list ? null : !items.length ? <AppText muted variant="footnote">Sin etapas registradas en estas fechas.</AppText>
      : items.map(s => <AppText key={s.id} numeric muted variant="footnote">{s.name} · {today ? shortRange(s, today) : datesText(s)}</AppText>)}
  </View>;
}
type ChartProps = {
  selectedDate: string | null;
  onSelect: (date: string) => void;
  bodyMetric: string;
  inspect: (point: BodyContextPoint) => ReactNode;
};
const bodyOrigin = (chart: ChartProps) => ({ fromProgressBody: '1', fromProgressBodyMetric: isBodyChartMetric(chart.bodyMetric) ? chart.bodyMetric : 'body.weight' });
function nutrientNote(day: ReportDailyRow, field: typeof NUTRIENTS[number]['field']) {
  const point = day.nutrients[field];
  return [
    day.isToday ? 'Hoy en curso; no entra en el promedio.' : undefined,
    point.status === 'partial' ? 'Suma parcial.' : undefined,
    `${point.knownMeals} comidas con dato · ${point.missingMeals} sin ese dato.`,
  ].filter(Boolean).join(' ');
}
function NutritionContext({ range, choice, chart }: { range: DateRange; choice: string; chart?: ChartProps }) {
  const { client } = useMobileApi(), router = useRouter();
  const { start, end } = range;
  const load = useCallback((c: NonNullable<typeof client>, signal: AbortSignal) => fetchNutritionReport(c, queryFor({ start, end }), signal), [start, end]);
  const { state, data, refresh } = useProgressResource(client, `body-context-nutrition|${rangeKey(range)}`, load);
  const nutrient = NUTRIENTS.find(n => n.key === choice) ?? NUTRIENTS[0];
  const selected = data?.days.find(d => d.date === chart?.selectedDate), point = selected?.nutrients[nutrient.field];
  const original = selected?.hasNutrition ? nutritionChartDayHref(selected.date) : null;
  const series = !!chart;
  const timeline = useMemo(() => {
    if (!series || !data) return undefined;
    const points = data.days.slice().reverse().map(day => {
      const row = day.nutrients[nutrient.field];
      return {
        key: day.date, start: day.date, end: day.date, value: row.value, soft: day.isToday, partial: row.status === 'partial',
        text: `${formatBodyDate(day.date)}, ${nutrient.label}, ${amount(row.value, nutrient.unit)}${day.isToday ? ', hoy en curso' : ''}${row.status === 'partial' ? ', suma parcial entre comidas registradas' : ''}`,
      };
    });
    const reserve = {
      value: widestText(['Sin dato de este nutriente en esta fecha', ...points.map(row => amount(row.value, nutrient.unit))]),
      note: widestText(data.days.map(day => nutrientNote(day, nutrient.field))),
    };
    return { points, reserve, hasOriginals: data.days.some(day => day.hasNutrition) };
  }, [data, nutrient, series]);
  return <View style={styles.section}>
    <ReadNotice loading={state.status === 'loading'} unavailable={state.status !== 'ready' && state.status !== 'loading'} retained={!!data} retry={() => void refresh()} />
    {data ? <>
      {data.range.notice ? <AppText muted variant="footnote">{data.range.notice}</AppText> : null}
      <AppText variant="headline">{chart ? nutrient.label : 'Promedios por día cerrado'}</AppText>
      <View style={styles.grid}>{(chart ? [nutrient] : NUTRIENTS).map(n => {
        const stat = data.summary.metrics[n.field];
        const target = n.field === 'calories' ? data.summary.metrics.targetCalories : n.field === 'protein' ? data.summary.metrics.targetProtein : null;
        return <View key={n.key} style={[styles.figure, styles.cell]}>
          {!chart ? <AppText muted variant="footnote">{n.label}</AppText> : null}
          <AppText numeric variant="title2">{amount(stat.value, n.unit)}{chart && stat.value !== null ? ' promedio' : ''}</AppText>
          {target && target.value !== null ? <AppText muted numeric variant="caption">Objetivo {amount(target.value, n.unit)}{target.denominator < data.coverage.finalizedDays ? ` · ${count(target.denominator, 'día', 'días')}` : ''}</AppText> : null}
        </View>;
      })}</View>
      <AppText muted numeric variant="footnote">
        {chart ? coverageText(data.summary.metrics[nutrient.field], data.coverage.finalizedDays)
          : nutritionCoverageText(NUTRIENTS.map(n => ({ label: n.label, ...data.summary.metrics[n.field] })), data.coverage.finalizedDays)}
      </AppText>
      {data.coverage.registeredDays !== data.coverage.finalizedDays || data.coverage.registeredDays !== data.range.days ? <AppText muted numeric variant="caption">{data.coverage.registeredDays} de {data.range.days} días con comidas registradas.</AppText> : null}
      {chart && timeline ? <FittedChart testID="body-context-chart" label={nutrient.label} range={range} mode="bars" alignExtrema unit={nutrient.unit}
        selectedKey={chart.selectedDate} selectedDate={chart.selectedDate} onSelect={chart.onSelect}
        points={timeline.points} /> : null}
    </> : null}
    {chart?.inspect({
      label: nutrient.label,
      value: data ? (point?.value != null ? amount(point.value, nutrient.unit) : 'Sin dato de este nutriente en esta fecha')
        : state.status === 'loading' ? 'Cargando datos' : 'Lectura no disponible',
      note: selected ? nutrientNote(selected, nutrient.field) : undefined,
      reserve: timeline?.reserve,
      original: timeline?.hasOriginals ? {
        label: 'Ver comidas de esa fecha',
        onPress: original ? () => router.push({ ...original, params: { ...original.params, ...bodyOrigin(chart) } }) : undefined,
      } : undefined,
    })}
  </View>;
}
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
function TrainingContext({ range }: { range: DateRange }) {
  const { client } = useMobileApi(), { colors } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions();
  const { start, end } = range;
  const load = useCallback((c: NonNullable<typeof client>, signal: AbortSignal) => fetchProgressTraining(c, queryFor({ start, end }), signal), [start, end]);
  const { state, data, refresh } = useProgressResource(client, `body-context-training|${rangeKey(range)}`, load);
  const maxSets = Math.max(1, ...(data?.muscles.map(m => m.sets) ?? []));
  return <View style={styles.section}>
    <ReadNotice loading={state.status === 'loading'} unavailable={state.status !== 'ready' && state.status !== 'loading'} retained={!!data} retry={() => void refresh()} />
    {data ? <>
      <View style={fontScale > 1.3 ? styles.section : styles.trainingFigures}>
        <View style={styles.figure}><AppText numeric variant="title2">{data.summary.sessions}</AppText><AppText muted variant="footnote">Sesiones</AppText></View>
        <View style={styles.figure}><AppText numeric variant="title2">{data.summary.sets}</AppText><AppText muted variant="footnote">Series</AppText></View>
        <View style={styles.figure}><AppText numeric variant="title2">{formatValue(data.summary.minutes, null, 'duration')}</AppText><AppText muted variant="footnote">Duración con descansos</AppText></View>
      </View>
      <AppText variant="headline">Series por grupo muscular</AppText>
      {data.muscles.map(m => <View key={m.key} style={styles.figure}>
        <View style={styles.muscle}><AppText>{m.label}</AppText><AppText numeric>{count(m.sets, 'serie', 'series')}</AppText></View>
        <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.muscleTrack, { backgroundColor: colors.surfaceRaised }]}>
          <View testID={`body-context-muscle-${m.key}`} style={[styles.muscleFill, { backgroundColor: colors.primary, width: `${(m.sets / maxSets) * 100}%` }]} />
        </View>
      </View>)}
      {!data.muscles.length ? <AppText muted variant="footnote">Sin series asignadas a grupos en estas fechas.</AppText> : null}
    </> : null}
  </View>;
}
const AGGREGATION_LABELS = { sum: 'Total registrado', average: 'Promedio por día con dato', latest: 'Último registro', best: 'Mejor registro', ratio: 'Proporción registrada' };
function ExploreContext({ range, choice, chart }: { range: DateRange; choice: string; chart?: ChartProps }) {
  const { client } = useMobileApi(), router = useRouter();
  const series = !!chart;
  const { start, end } = range;
  const load = useCallback((c: NonNullable<typeof client>, signal: AbortSignal) => fetchProgressExplore(c, queryFor({ start, end }), { measure: choice, breakdown: null, days: null, series }, signal), [start, end, choice, series]);
  const { state, data, refresh } = useProgressResource(client, `body-context-explore|${rangeKey(range)}|${choice}|${series}`, load);
  const current = data?.current;
  const buckets = current?.series, today = data?.today;
  const bucket = buckets?.find(b => chart?.selectedDate && b.start <= chart.selectedDate && b.end >= chart.selectedDate);
  const unit = data?.measure.unit ?? null, valueType = data?.measure.valueType;
  const value = useCallback((v: number | null) => formatValue(v, valueType === 'duration' ? null : unit, valueType), [unit, valueType]);
  const aggregation = data && AGGREGATION_LABELS[data.measure.aggregation];
  const bucketNote = useCallback((b: DateRange) => {
    const grouped = b.start !== b.end;
    const interval = grouped ? `${datesText(b)} · ${aggregation?.toLocaleLowerCase('es-AR')} del intervalo.` : undefined;
    const ongoing = today && b.start <= today && b.end >= today ? (grouped ? 'Intervalo en curso.' : 'Hoy en curso.') : undefined;
    return [interval, ongoing].filter(Boolean).join(' ');
  }, [aggregation, today]);
  const timeline = useMemo(() => {
    if (!buckets || !today) return undefined;
    const points = buckets.map(b => ({
      key: b.start, start: b.start, end: b.end, value: b.value, soft: b.start <= today && b.end >= today,
      text: [datesText(b), value(b.value), bucketNote(b)].filter(Boolean).join(', '),
    }));
    return { points, reserve: { value: widestText(points.map(p => value(p.value))), note: widestText(buckets.map(bucketNote)) } };
  }, [bucketNote, buckets, today, value]);
  const original = bucket && choice.startsWith('metric.') ? metricOriginalHref(choice.slice(7), bucket.start, bucket.end) : null;
  return <View style={styles.section}>
    <ReadNotice loading={state.status === 'loading'} unavailable={state.status !== 'ready' && state.status !== 'loading'} retained={!!data} retry={() => void refresh()} />
    {data && current ? <>
      <AppText variant="headline">{data.measure.label}</AppText><AppText numeric variant="title2">{value(current.value)}</AppText>
      <AppText muted numeric variant="caption">{aggregation} · {current.coverage.days} de {current.coverage.eligible} días con dato.</AppText>
      {chart && timeline ? <FittedChart testID="body-context-chart" label={data.measure.label} points={timeline.points}
        range={range} unit={unit ?? undefined} valueType={valueType} mode="bars" alignExtrema
        selectedKey={bucket?.start ?? null} selectedDate={chart.selectedDate} onSelect={chart.onSelect} /> : null}
    </> : null}
    {chart?.inspect({
      value: data ? (bucket?.value != null ? value(bucket.value) : 'Sin dato en esta fecha')
        : state.status === 'loading' ? 'Cargando datos' : 'Lectura no disponible',
      label: data?.measure.label ?? '',
      note: bucket ? bucketNote(bucket) : undefined,
      reserve: timeline?.reserve,
      original: choice.startsWith('metric.') && timeline?.points.length ? {
        label: 'Ver registros de la métrica',
        onPress: original ? () => router.push({ ...original, params: { ...original.params, ...bodyOrigin(chart) } }) : undefined,
      } : undefined,
    })}
  </View>;
}
/** Context has an exact local range, never changes the shared A/B selection. */
export function BodyIntervalContext({ range, today }: { range: DateRange | null; today?: string }) {
  const [selection, setSelection] = useState(INTERVAL_CHOICES[0]), [picker, setPicker] = useState(false);
  const choice = selection.key;
  return <View style={styles.section} testID="body-interval-context">
    <Heading level={2}>Qué registraste entre esas fechas</Heading>
    {!range ? <AppText muted>No hay días intermedios para resumir contexto.</AppText> : <>
      <AppText muted numeric variant="footnote">{today ? shortRange(range, today) : datesText(range)} · {daysBetween(range.start, range.end)} días.</AppText>
      <LinkRow label="Mirar" value={choiceLabel(selection)} onPress={() => setPicker(true)} />
      {choice.startsWith('nutrition.') ? <NutritionContext range={range} choice={choice} /> : choice.startsWith('training.') ? <TrainingContext range={range} /> : <ExploreContext range={range} choice={choice} />}
      <ContextStages range={range} today={today} />
      {picker ? <ContextPicker interval range={range} selected={selection} onPick={setSelection} onClose={() => setPicker(false)} /> : null}
    </>}
  </View>;
}
export function BodyTimelineContext({ range, metric, routeMetric = null, selectedDate, onSelect }: {
  range: DateRange; metric: ProgressBodyMetric; routeMetric?: string | null; selectedDate: string | null; onSelect: (date: string | null) => void;
}) {
  const [open, setOpen] = useState(false), [selection, setSelection] = useState<ContextChoice>(NUTRIENTS[0]), [picker, setPicker] = useState(false);
  const choice = selection.key;
  const inspect = (point?: BodyContextPoint) => <BodyPointInspection key={point ? choice : 'body'} metric={metric} routeMetric={routeMetric} date={selectedDate}
    context={point ? { ...point, label: point.label || selection.label } : undefined} onClear={() => onSelect(null)} />;
  const chart = { selectedDate, onSelect: (date: string) => onSelect(date === selectedDate ? null : date), bodyMetric: metric.key, inspect };
  return <View style={styles.section} testID="body-timeline-context">
    <LinkRow kind="disclosure" expanded={open} label="Ver junto a…" onPress={() => setOpen(v => !v)} />
    {open ? <>
      <LinkRow label="Mirar" value={choiceLabel(selection)} onPress={() => setPicker(true)} />
      {choice.startsWith('nutrition.') ? <NutritionContext range={range} choice={choice} chart={chart} /> : <ExploreContext range={range} choice={choice} chart={chart} />}
      {picker ? <ContextPicker range={range} selected={selection} onPick={setSelection} onClose={() => setPicker(false)} /> : null}
    </> : inspect()}
  </View>;
}
function WeeklyReferenceRead({ a, b, today }: { a: string; b: string; today: string }) {
  const { client } = useMobileApi();
  const firstRange = bodyWeekRange(a), lastRange = bodyWeekRange(b);
  const load = useCallback(async (c: NonNullable<typeof client>, signal: AbortSignal) => {
    const [first, last] = await Promise.all([fetchProgressBody(c, queryFor(bodyWeekRange(a)), signal), fetchProgressBody(c, queryFor(bodyWeekRange(b)), signal)]);
    if (first.status !== 'ok') return first;
    if (last.status !== 'ok') return last;
    return { ...first, data: { first: bodyWeekReference(first.data.metrics.find(m => m.key === 'body.weight'), a, today), last: bodyWeekReference(last.data.metrics.find(m => m.key === 'body.weight'), b, today) } };
  }, [a, b, today]);
  const { state, data, refresh } = useProgressResource(client, `body-context-weeks|${firstRange.start}|${lastRange.start}`, load);
  const change = data?.first?.median !== null && data?.first?.median !== undefined && data?.last?.median !== null && data?.last?.median !== undefined ? data.last.median - data.first.median : null;
  return <View style={styles.section}>
    <ReadNotice loading={state.status === 'loading'} unavailable={state.status !== 'ready' && state.status !== 'loading'} retained={!!data} retry={() => void refresh()} />
    {data ? <>
      {[{ range: firstRange, week: data.first }, { range: lastRange, week: data.last }].map(({ range, week }) => <View key={range.start}>
        <AppText muted numeric variant="footnote">{datesText(range)}</AppText><AppText numeric>{week?.median !== null && week?.median !== undefined ? formatValue(week.median, 'kg') : 'Sin mediana suficiente'} · {week?.weighIns.length ?? 0} pesajes válidos</AppText>
      </View>)}
      {change !== null ? <AppText numeric variant="headline">{Math.abs(change) < 1e-9 ? '= 0 kg' : arrowDelta(change, 'kg')} entre medianas semanales</AppText> : <AppText muted variant="caption">Necesitás al menos tres pesajes válidos en cada semana.</AppText>}
    </> : null}
    <AppText muted variant="caption">Referencia de semanas completas, que pueden salir del intervalo. No es el peso exacto del día de la medición.</AppText>
  </View>;
}
export function WeeklyWeightReference({ a, b, today }: { a: string; b: string; today: string }) {
  const [open, setOpen] = useState(false);
  const first = bodyWeekRange(a), last = bodyWeekRange(b);
  const eligible = first.start !== last.start && last.end < today && first.end < today;
  return <View style={styles.section}>
    <LinkRow kind="disclosure" expanded={open} label="Peso semanal de referencia" onPress={() => setOpen(v => !v)} />
    {open ? eligible ? <WeeklyReferenceRead a={a} b={b} today={today} /> : <AppText muted variant="footnote">La referencia necesita dos semanas distintas, completas y cerradas. La semana en curso no cuenta.</AppText> : null}
  </View>;
}
const styles = StyleSheet.create({
  section: { gap: spacing.sm }, figure: { gap: spacing.xs, paddingVertical: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md }, cell: { flexGrow: 1, flexBasis: '45%', minWidth: 140 },
  trainingFigures: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.md },
  muscleTrack: { height: spacing.sm, overflow: 'hidden', borderRadius: radius.full },
  muscleFill: { height: '100%', borderRadius: radius.full },
  muscle: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.md, paddingVertical: spacing.xs },
  pickerScroll: { flexShrink: 1 },
  pickerContent: { paddingHorizontal: brandTokens.layout.screenPadding, gap: spacing.sm },
  pickerGroup: { gap: spacing.xs },
  pickerRow: { flexDirection: 'row', alignItems: 'center', minHeight: brandTokens.layout.minTouch, gap: spacing.sm, paddingVertical: spacing.xs },
  pickerDisabled: { opacity: 0.45 },
  pickerText: { flex: 1, gap: spacing.xs },
});
