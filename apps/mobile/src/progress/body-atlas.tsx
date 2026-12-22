import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { initialWindowMetrics, SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { BODY_MEASUREMENT_FIELDS, BODY_MEASUREMENT_LABELS } from '@/api/body';
import type { ProgressBody, ProgressBodyMetric } from '@/api/progress';
import { LinkRow, AppIcon, AppSheet, AppText, Button, Heading, PressFeedback, brandTokens, radius, sizes, spacing, useOwnlevelTheme, useAppSheetDismiss } from '@/design-system';
import { formatBodyDate } from '@/body/body-model';
import { RoutineSheetButton } from '@/training/routine-sheet-button';
import { bodyObservationHref } from './body-chart-navigation';
import { arrowDelta, formatValue } from './progress-format';
import { bodyInterval, bodyValid, defaultBodyPair, equivalentPerWeek, measuresComparable, observationDates } from './body-context-model';
import { BodyIntervalContext, WeeklyWeightReference } from './body-context';
import { shortRange } from './progress-range';
import { RangeCalendar } from './range-calendar';

export const BODY_CHOICES = [
  { key: 'body.weight', label: 'Peso' },
  ...BODY_MEASUREMENT_FIELDS.map(field => ({
    key: `body.${field.replace(/Cm$/, '').replace(/[A-Z]/g, c => `_${c.toLowerCase()}`)}`,
    label: BODY_MEASUREMENT_LABELS[field],
  })),
];
const ZONES = [
  { label: 'Tronco', keys: ['body.waist', 'body.abdomen', 'body.chest', 'body.hip'] },
  { label: 'Brazos', keys: ['body.arm_right', 'body.arm_left'] },
  { label: 'Muslos', keys: ['body.thigh_right', 'body.thigh_left'] },
  { label: 'Pantorrillas', keys: ['body.calf_right', 'body.calf_left'] },
];
export const bodyDates = observationDates;
/** Exact-date lookup only: never carry an earlier observation into an unrecorded day. */
export function bodyDatePair(metric: ProgressBodyMetric, a: string, b: string) {
  const find = (date: string) => metric.observations.find(o => o.date === date && Number.isFinite(o.value) && o.value > 0) ?? null;
  const first = find(a), last = find(b);
  return { first, last, change: first && last && a !== b ? last.value - first.value : null };
}
const difference = (value: number, unit: string) => Math.abs(value) < 1e-9 ? `= ${formatValue(0, unit)}`
  : Math.abs(value) < 0.005 ? `${value < 0 ? '↘' : '↗'} menos de 0,01 ${unit}` : arrowDelta(value, unit);

export function BodyZones({ data, onRegister, disabled }: { data: ProgressBody; onRegister?: () => void; disabled?: boolean }) {
  const { colors } = useOwnlevelTheme();
  const { fontScale, width } = useWindowDimensions();
  const router = useRouter();
  const stacked = fontScale > 1.3 || width < 375;
  const [zoneKey, setZoneKey] = useState<string | null>(null);
  const opened = ZONES.find(zone => zone.label === zoneKey);
  const value = (key: string) => {
    const latest = data.metrics.find(m => m.key === key)?.latest;
    return latest && Number.isFinite(latest.value) && latest.value > 0 ? latest : null;
  };
  const outside = (date: string) => date < data.period.start || date > data.period.end;
  const metricLabel = (key: string) => BODY_CHOICES.find(m => m.key === key)!.label;
  const line = (key: string) => {
    const latest = value(key);
    return `${metricLabel(key)}, ${latest ? `${formatValue(latest.value, 'cm')}, ${formatBodyDate(latest.date)}${outside(latest.date) ? ', fuera del período' : ''}` : 'sin registro válido'}`;
  };
  return <View style={styles.section} testID="body-zones">
    <View style={[styles.zoneHeader, stacked && styles.stacked]}>
      <Heading level={2} style={styles.grow}>Tu cuerpo, por zonas</Heading>
      {onRegister ? <Button label="Medir" variant="quiet" disabled={disabled} onPress={onRegister} /> : null}
    </View>
    <AppText muted variant="footnote">Cada medida conserva la fecha de su último registro. Abrí una zona para explorarla.</AppText>
    <View style={styles.grid}>{ZONES.map(zone => {
      const shown = zone.keys.length > 2 ? [zone.keys.find(key => value(key)) ?? zone.keys[0]] : zone.keys;
      return <PressFeedback variant="card" radius={radius.card} key={zone.label} accessibilityRole="button" accessibilityLabel={`${zone.label}. ${shown.map(line).join('. ')}. Explorar zona.`}
        testID={`body-zone-${zone.label}`} onPress={() => setZoneKey(zone.label)}
        style={[styles.card, stacked ? styles.full : styles.half, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.zoneHeader}><AppText variant="headline" style={styles.grow}>{zone.label}</AppText><AppIcon name="chevronRight" color={colors.textMuted} /></View>
        {shown.map(key => {
          const latest = value(key);
          return <View key={key} style={styles.zoneMetric}>
            <AppText muted variant="caption">{metricLabel(key)}</AppText>
            <AppText numeric variant="title2">{latest ? formatValue(latest.value, 'cm') : '—'}</AppText>
            <AppText muted numeric variant="caption">{latest ? formatBodyDate(latest.date) : 'Sin registro válido'}</AppText>
            {latest && outside(latest.date) ? <AppText muted variant="caption">Fuera del período</AppText> : null}
          </View>;
        })}
        {zone.keys.length > 2 ? <AppText muted variant="caption">Cintura, abdomen, pecho y cadera</AppText> : null}
      </PressFeedback>;
    })}</View>
    {opened ? <AppSheet testID="body-zone-sheet" onClose={() => setZoneKey(null)} closeLabel="Cerrar zona" style={{ backgroundColor: colors.background, maxHeight: '85%' }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheet}>
        <Heading level={2}>{opened.label}</Heading>
        {opened.keys.map(key => <SheetChoice key={key} label={line(key)} onChoose={() => router.push({ pathname: '/(tabs)/progress/trends/body', params: { metric: key, fromBodyMeasures: '1' } })} />)}
        <SheetChoice label="Cerrar" />
      </ScrollView>
    </AppSheet> : null}
  </View>;
}

function SheetChoice({ label, selected, onChoose }: { label: string; selected?: boolean; onChoose?: () => void }) {
  const dismiss = useAppSheetDismiss();
  const { colors } = useOwnlevelTheme();
  return <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} style={styles.pickerRow} onPress={() => dismiss(onChoose)}>
    <AppText variant="headline">{label}</AppText>
    {selected ? <AppIcon name="checkmark" color={colors.primary} /> : null}
  </PressFeedback>;
}

type DateChoiceProps = {
  dates: string[]; eligibleDates: string[]; label: 'Desde' | 'Hasta'; value: string; today?: string;
  weight: ProgressBodyMetric | undefined; onChange: (date: string) => void;
};

function DateChoice(props: DateChoiceProps) {
  const { eligibleDates, label, value, today } = props;
  const [open, setOpen] = useState(false);
  const { colors } = useOwnlevelTheme();
  const dateLabel = (date: string) => today ? shortRange({ start: date, end: date }, today) : formatBodyDate(date);
  return <View>
    <LinkRow label={label} value={value ? dateLabel(value) : 'Sin registros'} numeric onPress={() => setOpen(true)} disabled={!eligibleDates.length} />
    {open ? <AppSheet testID={`body-date-${label.toLowerCase()}`} onClose={() => setOpen(false)} closeLabel={`Descartar fecha ${label.toLowerCase()}`}
      style={{ backgroundColor: colors.background, maxHeight: '90%' }}>
      <DateChoiceCalendar {...props} />
    </AppSheet> : null}
  </View>;
}

function DateChoiceCalendar({ dates, eligibleDates, label, value, today, weight, onChange }: DateChoiceProps) {
  const dismiss = useAppSheetDismiss();
  const insets = useContext(SafeAreaInsetsContext);
  // The modal covers the tab bar. Prefer the window inset to the tab's content inset.
  const bottom = initialWindowMetrics?.insets.bottom ?? insets?.bottom ?? 0;
  const [draft, setDraft] = useState(value);
  const [month, setMonth] = useState(() => `${value.slice(0, 7)}-01`);
  const months = [...new Set(dates.map(date => `${date.slice(0, 7)}-01`))];
  const shownMonth = months.includes(month) ? month : months.at(-1);
  const eligible = new Set(eligibleDates);
  const valid = eligible.has(draft);
  const observation = valid ? weight?.observations.find(point => point.date === draft && bodyValid(point.value)) : undefined;
  return <>
    <View style={styles.dateHeader}>
      <RoutineSheetButton label={`Cerrar ${label} sin cambiar`} icon="close" onPress={() => dismiss()} />
      <AppText variant="headline" accessibilityRole="header" style={styles.dateTitle}>{label}</AppText>
      <RoutineSheetButton label={`Confirmar fecha ${label.toLowerCase()}`} icon="check" accent disabled={!valid}
        onPress={() => { if (valid) dismiss(draft === value ? undefined : () => onChange(draft)); }} />
    </View>
    <ScrollView testID="body-date-scroll" style={styles.dateScroll} showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never"
      contentContainerStyle={[styles.dateContent, { paddingBottom: Math.max(bottom, spacing.md) + spacing.sm }]}>
      <AppText numeric variant="subheadline" accessibilityLiveRegion="polite" style={styles.dateSummary}>
        {valid ? formatBodyDate(draft) : 'Elegí una fecha con registro elegible'}
        {observation && weight ? ` · ${formatValue(observation.value, weight.unit)}` : ''}
      </AppText>
      {shownMonth ? <RangeCalendar month={shownMonth} onMonth={setMonth} max={today} onDay={setDraft} fixedWeeks
        marks={valid ? [{ range: { start: draft, end: null }, tone: 'a' }] : []}
        records={{ dates: new Set(dates), eligible, months }} /> : null}
      <AppText muted variant="caption">Punto lleno para fechas elegibles. Contorno para registros que no podés elegir.</AppText>
    </ScrollView>
  </>;
}

function WeightComparison({ first, last, change, unit, interval, weekly }: {
  first: ProgressBodyMetric['observations'][number];
  last: ProgressBodyMetric['observations'][number];
  change: number;
  unit: string;
  interval: NonNullable<ReturnType<typeof bodyInterval>>;
  weekly: number | null;
}) {
  const { fontScale } = useWindowDimensions();
  const delta = difference(change, unit);
  const direction = Math.abs(change) < 1e-9 ? 'Sin cambio' : change > 0 ? 'Subió' : 'Bajó';
  return <View style={styles.weightComparison} testID="body-weight-comparison-summary">
    <View accessible accessibilityLabel={`${direction}. ${delta.replace(/^[↗↘=] /, '')}`} accessibilityLiveRegion="polite">
      <AppText muted variant="subheadline">{direction}</AppText>
      <AppText numeric variant="title1">{delta}</AppText>
    </View>
    <View testID="body-weight-comparison-endpoints" style={[styles.datePair, fontScale > 1.3 && styles.stacked]}>
      {[{ label: 'Desde', record: first }, { label: 'Hasta', record: last }].map(({ label, record }) => {
        const date = formatBodyDate(record.date);
        const value = formatValue(record.value, unit);
        return <View key={label} style={[styles.weightDetails, styles.weightEndpoint]} accessible accessibilityLabel={`${label}, ${date}, ${value}`}>
          <AppText muted variant="caption">{label}</AppText>
          <AppText muted numeric variant="footnote">{date}</AppText>
          <AppText numeric variant="headline">{value}</AppText>
        </View>;
      })}
    </View>
    <View style={styles.weightDetails}>
      <AppText numeric muted variant="footnote">{interval.elapsed} {interval.elapsed === 1 ? 'día' : 'días'} entre pesajes{interval.short ? ' · intervalo corto' : ''}</AppText>
      {weekly !== null ? <AppText numeric muted variant="footnote">Ritmo equivalente · ≈ {difference(weekly, unit)} por semana</AppText> : null}
    </View>
  </View>;
}

/** Comparison reads the same confirmed period, with no request or fabricated cross-date snapshot. */
export function BodyRecordComparison({ metrics, today, weightMetric }: { metrics: ProgressBodyMetric[]; today?: string; weightMetric?: ProgressBodyMetric }) {
  const dates = bodyDates(metrics).filter(date => !today || date <= today);
  const weight = metrics.length === 1 && metrics[0].key === 'body.weight';
  const [open, setOpen] = useState(false);
  const [pair, setPair] = useState<{ a: string; b: string } | null>(null);
  const [missingOpen, setMissingOpen] = useState(false);
  const chosen = pair && pair.a < pair.b && dates.includes(pair.a) && dates.includes(pair.b) ? pair : null;
  const defaults = defaultBodyPair(metrics);
  const initial = defaults && dates.includes(defaults.a) && dates.includes(defaults.b) ? defaults : null;
  const a = chosen?.a ?? initial?.a ?? dates[0] ?? '';
  const b = chosen?.b ?? initial?.b ?? dates.at(-1) ?? '';
  const selection = useRef({ a, b, dates });
  useLayoutEffect(() => { selection.current = { a, b, dates }; }, [a, b, dates]);
  const commitDate = (side: 'a' | 'b', date: string) => {
    const current = selection.current;
    if (!current.dates.includes(date)) return;
    if (side === 'a' && date < current.b) setPair({ a: date, b: current.b });
    if (side === 'b' && date > current.a) setPair({ a: current.a, b: date });
  };
  const weighIns = weightMetric ?? metrics.find(metric => metric.key === 'body.weight');
  const interval = bodyInterval(a, b);
  const expanded = open && dates.length > 1;
  const rows = metrics.map(metric => ({ metric, ...bodyDatePair(metric, a, b) }));
  const comparable = rows.filter(row => row.change !== null);
  const missing = rows.filter(row => row.change === null);
  return <View style={styles.section} testID="body-record-comparison">
    {dates.length > 1 ? <LinkRow kind="disclosure" expanded={expanded} label={weight ? "Comparar dos pesajes" : "Comparar dos registros"} onPress={() => setOpen(v => !v)} /> : null}
    {dates.length < 2 ? <AppText muted variant="footnote">Necesitás registros en dos fechas distintas para comparar.</AppText> : null}
    {expanded ? <>
      <View>
        <DateChoice dates={dates} eligibleDates={dates.filter(d => d < b)} label="Desde" value={a} today={today} weight={weighIns} onChange={date => commitDate('a', date)} />
        <DateChoice dates={dates} eligibleDates={dates.filter(d => d > a)} label="Hasta" value={b} today={today} weight={weighIns} onChange={date => commitDate('b', date)} />
      </View>
      {!weight ? <AppText muted numeric variant="caption">{comparable.length} {comparable.length === 1 ? 'medida con dato' : 'medidas con dato'} en ambas fechas.</AppText> : null}
      {interval && !weight ? <AppText muted numeric variant="footnote">{interval.elapsed} {interval.elapsed === 1 ? 'día' : 'días'} entre registros{interval.short ? '. Es poco tiempo: muestra la diferencia entre dos días, no una tendencia' : ''}.</AppText> : null}
      {comparable.some(row => row.metric.key !== 'body.weight') ? <AppText muted variant="caption">Una medida puede variar algunos milímetros según cómo te medís, y no separa músculo de grasa.</AppText> : null}
      {comparable.map(row => {
        const weekly = row.metric.key === 'body.weight' && interval && Math.abs(row.change!) >= 1e-9 ? equivalentPerWeek(row.change!, interval.elapsed) : null;
        if (weight && interval) return <WeightComparison key={row.metric.key} first={row.first!} last={row.last!} change={row.change!}
          unit={row.metric.unit} interval={interval} weekly={weekly} />;
        return <View key={row.metric.key} style={styles.comparisonRow} accessible accessibilityLabel={`${row.metric.label}: ${formatValue(row.first!.value, row.metric.unit)} a ${formatValue(row.last!.value, row.metric.unit)}, ${difference(row.change!, row.metric.unit)}`}>
          <View style={styles.comparisonHead}>
            <AppText variant="headline">{row.metric.label}</AppText>
            <AppText numeric variant="headline">{difference(row.change!, row.metric.unit)}</AppText>
          </View>
          <AppText numeric muted variant="footnote">{formatValue(row.first!.value, row.metric.unit)} → {formatValue(row.last!.value, row.metric.unit)}{weekly !== null ? ` · ≈ ${difference(weekly, row.metric.unit)} por semana` : ''}</AppText>
        </View>;
      })}
      {!measuresComparable(metrics) && metrics.some(m => m.key !== 'body.weight' && m.observations.length) ? <AppText muted variant="footnote">Tus medidas tienen una sola fecha en este período. Para compararlas, elegí un período más largo.</AppText> : null}
      {missing.length ? <LinkRow kind="disclosure" expanded={missingOpen} label={`${missingOpen ? 'Ocultar' : 'Ver'} medidas sin dato para comparar (${missing.length})`} onPress={() => setMissingOpen(v => !v)} /> : null}
      {missingOpen ? missing.map(row => <View key={row.metric.key} style={styles.comparisonRow}>
        <AppText variant="headline">{row.metric.label}</AppText>
        <AppText numeric muted variant="footnote">{row.first ? formatValue(row.first.value, row.metric.unit) : 'Sin registro'} → {row.last ? formatValue(row.last.value, row.metric.unit) : 'Sin registro'}</AppText>
      </View>) : null}
      {today && interval ? <>
        {metrics.some(m => m.key === 'body.weight') ? <WeeklyWeightReference key={`${a}|${b}`} a={a} b={b} today={today} /> : null}
        <BodyIntervalContext key={`context|${a}|${b}`} range={interval.context} today={today} />
      </> : null}
    </> : null}
  </View>;
}

export function BodyJournal({ data }: { data: ProgressBody }) {
  const router = useRouter();
  const { colors } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions();
  const daysPerPage = 20;
  const [limit, setLimit] = useState(daysPerPage);
  const days = useMemo(() => {
    const byDate = new Map<string, Map<string, string>>();
    for (const metric of data.metrics) {
      for (const point of metric.observations) {
        if (!bodyValid(point.value) || point.date < data.period.start || point.date > data.period.end) continue;
        const values = byDate.get(point.date) ?? new Map<string, string>();
        if (!values.has(metric.key)) {
          const formatted = formatValue(point.value, metric.unit);
          values.set(metric.key, metric.key === 'body.weight' ? formatted : `${metric.label} · ${formatted}`);
        }
        byDate.set(point.date, values);
      }
    }
    return [...byDate].sort(([a], [b]) => b.localeCompare(a)).map(([date, values]) => ({
      date,
      weight: values.get('body.weight'),
      measures: [...values].filter(([key]) => key !== 'body.weight'),
    }));
  }, [data.metrics, data.period.end, data.period.start]);
  return <View style={styles.section} testID="body-journal">
    {!days.length ? <AppText muted>No hay registros válidos en este período.</AppText> : null}
    <View>{days.slice(0, limit).map(({ date, weight, measures }, index) => {
      const day = formatBodyDate(date);
      const original = bodyObservationHref(date, null, 'journal');
      return <PressFeedback variant="row" radius={radius.inner} key={date} testID={`body-journal-day-${date}`} accessibilityRole="button"
        accessibilityLabel={[day, weight ? `Peso ${weight}` : '', ...measures.map(([, label]) => label)].filter(Boolean).join(', ')}
        accessibilityHint="Abre los registros originales de esta fecha"
        disabled={!original} onPress={() => { if (original) router.push(original); }}
        style={[styles.journalRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
        <View style={styles.grow}>
          <View style={[styles.journalLead, fontScale > 1.3 && styles.stacked]}>
            <AppText numeric variant="headline" style={styles.journalDate}>{day}</AppText>
            {weight ? <AppText numeric variant="headline">{weight}</AppText> : null}
          </View>
          {measures.length ? <View style={styles.journalMeasures}>{measures.map(([key, label]) =>
            <AppText key={key} numeric muted variant="footnote">{label}</AppText>)}</View> : null}
        </View>
        <AppIcon name="chevronRight" color={colors.textMuted} />
      </PressFeedback>;
    })}</View>
    {days.length > limit ? <LinkRow kind="disclosure" label="Ver más días del período" onPress={() => setLimit(n => n + daysPerPage)} /> : null}
    {data.excludedSuspect > 0 ? <AppText muted variant="footnote">{data.excludedSuspect} {data.excludedSuspect === 1 ? 'medición sospechosa no cuenta' : 'mediciones sospechosas no cuentan'} en este cuaderno. Siguen disponibles en los registros originales.</AppText> : null}
    <LinkRow label="Ver historial y registros originales" onPress={() => router.push('/(tabs)/progress/body')} />
  </View>;
}
const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  card: { padding: brandTokens.layout.cardPadding, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, gap: spacing.md },
  half: { width: '47%', flexGrow: 1 }, full: { width: '100%' },
  zoneHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  zoneMetric: { minHeight: sizes.touchTarget, gap: spacing.xs, paddingVertical: spacing.xs },
  sheet: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.sm },
  dateHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingBottom: spacing.xs },
  dateTitle: { flex: 1, textAlign: 'center' },
  dateScroll: { flexShrink: 1 },
  dateContent: { paddingHorizontal: spacing.md, gap: spacing.sm },
  dateSummary: { textAlign: 'center' },
  pickerRow: { minHeight: sizes.touchTarget, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  datePair: { flexDirection: 'row', gap: spacing.md }, stacked: { flexDirection: 'column' }, grow: { flex: 1 },
  weightComparison: { gap: spacing.md, paddingVertical: spacing.sm },
  weightDetails: { gap: spacing.xs },
  weightEndpoint: { flexGrow: 1, flexShrink: 1 },
  comparisonRow: { gap: spacing.xs, paddingVertical: spacing.sm },
  comparisonHead: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: spacing.md },
  journalRow: { flexDirection: 'row', alignItems: 'center', minHeight: brandTokens.layout.rowHeight, paddingVertical: spacing.sm, gap: spacing.sm },
  journalLead: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.md, rowGap: spacing.xs },
  journalDate: { flexShrink: 1 },
  journalMeasures: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs, marginTop: spacing.xs },
});
