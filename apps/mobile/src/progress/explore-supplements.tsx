// Supplement measures in Explorar (F1.3b, #791): their group in the measure picker and the body of their result. Same query, period,
// comparison, chart and engine as every other measure; only the reading is specific: numerators, denominators and units, as the API gives them.
import { useCallback, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useMobileApi } from '@/api';
import { type ExploreBucket, type ExploreResult, type ProgressExplore } from '@/api/progress';
import { fetchSupplementCatalog } from '@/api/supplements';
import { useCachedRead } from '@/api/use-cached-read';
import { isDeniedRead } from '@/api/resource';
import { AppIcon, AppText, LinkRow, PressFeedback, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { triggerHaptic } from '@/platform/haptics';
import { activeSupplements, archivedSupplements } from '@/supplements/model';
import { amountText, percentText, plural, summaryRows, takesBreakdown, unitDetail, unitKey } from '@/supplements/history-model';
import { SUPPLEMENT_STATS, SUPPLEMENT_STAT_LABELS, type SupplementComparison, type SupplementStat } from '../../../../src/lib/supplements/history-contract';
import { DAYS_LABELS, type ExploreChoice } from './explore-model';
import { ComparisonChart } from './comparison-chart';
import { PeriodChart } from './period-chart';
import { useProgressRange } from './progress-range-context';
import { daysBetween, shortRange } from './progress-range';
import { arrowDelta, formatValue } from './progress-format';

export function supplementStatOf(measure: string): SupplementStat | null {
  const match = /^supplement\.[0-9a-f-]{36}\.([a-z]+)$/.exec(measure);
  return match && (SUPPLEMENT_STATS as readonly string[]).includes(match[1]) ? match[1] as SupplementStat : null;
}

const STAT_DETAILS: Record<SupplementStat, string> = {
  quantity: 'en la unidad en que la registraste',
  days: 'días con alguna toma registrada',
  takes: 'tomas completas de la pauta',
  constancy: '% de los días programados con consumo registrado',
  coverage: '% de las tomas previstas que anotaste como tomadas u omitidas',
};

/** The five measures of one supplement. The key carries its id (stable across renames); the label carries its name. */
export function supplementChoices(supplement: { id: string; name: string }): ExploreChoice[] {
  return SUPPLEMENT_STATS.map(stat => ({ key: `supplement.${supplement.id}.${stat}`, label: `${supplement.name} · ${SUPPLEMENT_STAT_LABELS[stat]}`, detail: STAT_DETAILS[stat] }));
}

function StatRow({ choice, stat, selected, onPick }: { choice: ExploreChoice; stat: SupplementStat; selected: boolean; onPick: () => void }) {
  const { colors } = useOwnlevelTheme();
  return <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${choice.label}. ${choice.detail}`}
    testID={`explore-choice-${choice.key}`} onPress={() => { triggerHaptic('stepperChange'); onPick(); }}
    style={styles.stat}>
    <View style={styles.grow}>
      <AppText variant="body" style={selected ? { color: colors.primary } : undefined}>{SUPPLEMENT_STAT_LABELS[stat]}</AppText>
      <AppText muted variant="footnote">{choice.detail}</AppText>
    </View>
    {selected ? <AppIcon name="check" color={colors.primary} size={17} /> : null}
  </PressFeedback>;
}

/** «Suplementos» in the measure picker: one row per supplement that opens its measures. The catalogue is read when the picker opens. */
export function SupplementMeasures({ selected, pick, search }: { selected: string | null; pick: (c: ExploreChoice) => void; search: string }) {
  const { client } = useMobileApi();
  const load = useCallback((c: NonNullable<typeof client>, signal: AbortSignal) => fetchSupplementCatalog(c, signal), []);
  const read = useCachedRead(client, 'supplements', 'catalog', load);
  const [open, setOpen] = useState<string | null>(() => /^supplement\.([0-9a-f-]{36})\./.exec(selected ?? '')?.[1] ?? null);
  const catalog = isDeniedRead(read.state) ? undefined : read.data;
  const all = catalog ? [...activeSupplements(catalog), ...archivedSupplements(catalog)] : [];
  const needle = search.trim().toLocaleLowerCase('es-AR');
  const shown = all.map(s => ({ supplement: s, choices: supplementChoices(s).filter(c => !needle || c.label.toLocaleLowerCase('es-AR').includes(needle)) })).filter(s => s.choices.length);
  const note = read.state.status === 'loading' ? 'Cargando…' : !catalog ? 'No pudimos cargar esta lista.' : null;
  // Without supplements the group says nothing: Explorar is not the place to offer creating one.
  if (catalog && !shown.length) return null;
  if (note && needle) return null;
  return <View style={styles.group} testID="explore-supplements">
    <AppText muted variant="caption" style={styles.groupTitle}>SUPLEMENTOS</AppText>
    {note ? <AppText muted variant="footnote">{note}</AppText> : null}
    {shown.map(({ supplement, choices }) => {
      const expanded = Boolean(needle) || open === supplement.id;
      return <View key={supplement.id}>
        <LinkRow kind="disclosure" expanded={expanded} label={supplement.name} value={supplement.archivedAt ? 'archivado' : undefined}
          testID={`explore-supplement-${supplement.id}`} onPress={() => setOpen(expanded ? null : supplement.id)} />
        {expanded ? choices.map(c => <StatRow key={c.key} choice={c} stat={supplementStatOf(c.key)!} selected={c.key === selected} onPick={() => pick(c)} />) : null}
      </View>;
    })}
  </View>;
}

// ----------------------------------------------------------------------------------------------- result

type Detailed = ExploreResult & { supplement: NonNullable<ExploreResult['supplement']> };
const detailed = (result: ExploreResult | null): result is Detailed => !!result?.supplement;

function valueOf(e: ProgressExplore, stat: SupplementStat, value: number | null): string {
  if (value === null) return '—';
  if (stat === 'constancy' || stat === 'coverage') return percentText(value / 100);
  if (stat === 'quantity') return formatValue(value, e.measure.unit);
  return stat === 'days' ? plural(value, 'día', 'días') : plural(value, 'toma', 'tomas');
}

/** What stands behind the number of one period: its own numerator and denominator, never a percentage without them. */
export function evidenceLines(stat: SupplementStat, result: Detailed): string[] {
  const m = result.supplement.metrics, facts = m.daysWithFacts > 0;
  const days = m.dayCoverage.scheduled === 0 ? 'Sin días programados.' : `${m.dayCoverage.withFact} de ${plural(m.dayCoverage.scheduled, 'día programado', 'días programados')} con algún registro.`;
  switch (stat) {
    case 'quantity': return m.units.length === 0 ? ['Sin cantidades registradas.', days] : [...m.units.map(u => `${amountText(u.quantity, u)} ${unitDetail(u)}.`), days];
    case 'days': return [facts ? (m.offScheduleDays > 0 ? `Incluye ${plural(m.offScheduleDays, 'día', 'días')} con consumo fuera de la pauta.` : 'Días con al menos una toma registrada.') : 'Sin registros.', days];
    case 'takes': return [m.occurrences.eligible === 0 ? 'Sin tomas programadas.' : [`Completas de ${plural(m.occurrences.eligible, 'prevista', 'previstas')}`, ...takesBreakdown(m)].join(' · ') + '.', days];
    case 'constancy': return [m.constancy.ratio === null ? 'Sin días programados: no hay porcentaje.' : !facts ? 'Sin registros: no hay porcentaje.'
      : `${m.constancy.numerator} de ${plural(m.constancy.denominator, 'día programado', 'días programados')} con consumo registrado.`, days];
    case 'coverage': return m.resolution.ratio === null ? ['Sin tomas programadas: no hay porcentaje.', days] : [
      `Resolución: ${m.resolution.numerator} de ${plural(m.resolution.denominator, 'toma prevista resuelta', 'tomas previstas resueltas')}.`,
      `Observación: ${m.observation.numerator} de ${plural(m.observation.denominator, 'toma prevista', 'tomas previstas')} con algún registro${m.observation.ratio === null ? '' : ` (${percentText(m.observation.ratio)})`}.`,
      days,
    ];
  }
}

function differenceText(e: ProgressExplore, stat: SupplementStat, current: number, reference: number): string {
  if (stat === 'constancy' || stat === 'coverage') return arrowDelta(Math.round((current - reference) * 10) / 10, 'puntos');
  const one = Math.abs(current - reference) === 1;
  return arrowDelta(current - reference, stat === 'quantity' ? e.measure.unit : stat === 'days' ? (one ? 'día' : 'días') : one ? 'toma' : 'tomas');
}

export function comparisonNotes(stat: SupplementStat, comparison: SupplementComparison, compareText: string): string[] {
  const notes: string[] = [];
  if (stat === 'quantity' && !comparison.unitsCompatible) {
    notes.push(comparison.onlyCurrent.length || comparison.onlyReference.length
      ? 'Los dos períodos no están en las mismas unidades. Mostramos cada unidad por separado y no calculamos una diferencia.'
      : 'No hay cantidades en los dos períodos para comparar.');
  }
  notes.push(`Días con registros: ${comparison.samples.current} en este período y ${comparison.samples.reference} en ${compareText}.`);
  if (comparison.scheduleChanged) notes.push('La pauta no fue la misma en todo lo comparado.');
  if (comparison.currentPartial) notes.push('Este período todavía no terminó.');
  if (comparison.referencePartial) notes.push(`El período de referencia (${compareText}) no está completo.`);
  return notes;
}

function InspectableChart({ testID, series, mode, text }: { testID: string; series: ExploreBucket[]; mode: 'bars' | 'dots'; text: (value: number | null) => string }) {
  const { today } = useProgressRange();
  const [key, setKey] = useState<string | null>(null);
  const selected = series.find(b => b.start === key) ?? null;
  return <View style={styles.chart}>
    <PeriodChart testID={testID} mode={series.some(b => b.value !== null) ? mode : 'bars'} inspection={{ selectedKey: key, onSelect: k => setKey(k === key ? null : k) }} points={series.map(b => ({
      key: b.start, label: shortRange({ start: b.start, end: b.start }, today), value: b.value, text: b.value === null ? 'sin dato' : text(b.value), soft: b.start <= today && b.end >= today && mode === 'bars',
    }))} />
    {selected ? <AppText accessibilityLiveRegion="polite" numeric variant="footnote" testID={`${testID}-inspected`}>
      {shortRange({ start: selected.start, end: selected.end }, today)}: {selected.value === null ? 'sin dato' : text(selected.value)}
    </AppText> : <AppText muted variant="caption">Tocá un punto para ver su valor. Un hueco es un tramo sin dato.</AppText>}
  </View>;
}

/** Both periods over time, in the two lanes Comparar already uses: the reference in grey, this period in champagne, one shared scale. */
function ComparedChart({ testID, e, current, reference, mode, unit, text, inUnit }: {
  testID: string; e: ProgressExplore; current: ExploreBucket[]; reference: ExploreBucket[]; mode: 'bars' | 'dots'; unit: string; text: (value: number) => string; inUnit: boolean;
}) {
  const [selection, setSelection] = useState<string | null>(null);
  const has = (series: ExploreBucket[]) => series.some(b => b.value !== null);
  if (!has(current) && !has(reference)) return <AppText muted variant="footnote" testID={`${testID}-empty`}>Sin dato en ninguno de los dos períodos.</AppText>;
  const none = inUnit ? 'Sin cantidades en esta unidad en' : 'Sin dato en';
  return <ComparisonChart testID={testID} spark={{ current, reference }} mode={mode} unit={unit} format={text}
    current={{ start: e.period.start, end: e.period.end }} reference={{ start: e.period.previousStart, end: e.period.previousEnd }}
    detail={mode === 'dots' ? 'Porcentaje del intervalo' : 'Total registrado en el intervalo'}
    empty={{ current: `${none} este período.`, reference: `${none} el período de referencia.` }}
    selection={selection} onSelect={setSelection} />;
}

function TimeEvidence({ e, stat, current, reference, units, split }: {
  e: ProgressExplore; stat: SupplementStat; current: Detailed; reference: Detailed | null; units: { unit: Detailed['supplement']['units'][number]; key: string }[]; split: boolean;
}) {
  const { today } = useProgressRange();
  const mode = stat === 'constancy' || stat === 'coverage' ? 'dots' : 'bars';
  const id = `${e.measure.key}|${e.period.start}|${e.period.end}|${e.period.previousStart}|${e.period.previousEnd}|${today}`;
  if (stat === 'quantity' && units.length === 0) {
    return <AppText muted variant="footnote" testID="explore-no-quantities">{reference ? 'Sin cantidades registradas en ninguno de los dos períodos.' : 'Sin cantidades registradas en este período.'}</AppText>;
  }
  if (split) return <>{units.map(({ unit: u, key }) => {
    // Each unit is read from the period that has it: one that exists only in the reference still has its evidence.
    const mine = current.supplement.units.find(other => unitKey(other) === key)?.series ?? [];
    const theirs = reference?.supplement.units.find(other => unitKey(other) === key)?.series ?? [];
    if (!reference && !mine.length) return null;
    const testID = `explore-chart-${u.unit}${u.customUnitLabel ? `-${u.customUnitLabel}` : ''}`;
    return <View key={key} style={styles.chart} testID={`explore-unit-${key}`}>
      <AppText accessibilityRole="header" variant="subheadline">{u.label}</AppText>
      {reference ? <ComparedChart key={id} testID={testID} e={e} current={mine} reference={theirs} mode="bars" unit={u.label} inUnit text={v => amountText(v, u)} />
        : <InspectableChart key={id} testID={testID} mode="bars" series={mine} text={v => v === null ? 'sin dato' : amountText(v, u)} />}
    </View>;
  })}</>;
  if (!current.series) return null;
  if (reference?.series) return <ComparedChart key={id} testID="explore-comparison-chart" e={e} current={current.series} reference={reference.series} mode={mode}
    unit={e.measure.unit ?? ''} inUnit={stat === 'quantity'} text={v => valueOf(e, stat, v)} />;
  return <InspectableChart key={id} testID="explore-chart" mode={mode} series={current.series} text={v => valueOf(e, stat, v)} />;
}

function Weekdays({ e, stat, current, reference }: { e: ProgressExplore; stat: SupplementStat; current: Detailed; reference: Detailed | null }) {
  const { colors } = useOwnlevelTheme();
  const { compareText } = useProgressRange();
  const max = Math.max(0, ...current.groups.map(g => g.value ?? 0));
  const coverage = (c: { days: number; eligible: number }) => c.eligible === 0 ? 'sin días programados' : `${c.days} de ${plural(c.eligible, 'día programado', 'días programados')} con registro`;
  return <View style={styles.bars} testID="explore-bars">
    {current.groups.map(g => {
      const ref = reference?.groups.find(r => r.key === g.key);
      const value = g.value === null ? 'sin dato' : valueOf(e, stat, g.value);
      return <View key={g.key} testID={`explore-group-${g.key}`} accessible
        accessibilityLabel={`${g.label}: ${value}, ${coverage(g.coverage)}${ref ? `. ${compareText}: ${ref.value === null ? 'sin dato' : valueOf(e, stat, ref.value)}, ${coverage(ref.coverage)}` : ''}`}>
        <View style={styles.barHead}>
          <AppText variant="subheadline" style={styles.barLabel}>{g.label}</AppText>
          <AppText numeric variant="subheadline">{value}</AppText>
        </View>
        <View style={styles.track}>{g.value !== null && g.value > 0 && max > 0
          ? <View style={{ width: `${(g.value / max) * 100}%`, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : null}</View>
        <AppText muted numeric variant="footnote">{coverage(g.coverage)}</AppText>
        {ref ? <AppText muted numeric variant="footnote">{compareText}: {ref.value === null ? 'sin dato' : valueOf(e, stat, ref.value)} · {coverage(ref.coverage)}</AppText> : null}
      </View>;
    })}
  </View>;
}

function PeriodDetail({ title, result, testID }: { title: string; result: Detailed; testID: string }) {
  const [open, setOpen] = useState(false);
  const stacked = useWindowDimensions().fontScale > 1.3;
  return <View>
    <LinkRow kind="disclosure" expanded={open} label={title} onPress={() => setOpen(!open)} testID={testID} />
    {open ? summaryRows(result.supplement.metrics).map(row => <View key={row.key} accessible style={styles.figure}
      accessibilityLabel={`${row.label}: ${row.value === '—' ? 'sin dato' : row.value}${row.detail ? `. ${row.detail}` : ''}`} testID={`${testID}-${row.key}`}>
      <View style={stacked ? styles.figureStacked : styles.figureLine}>
        <AppText style={stacked ? undefined : styles.grow} variant="subheadline">{row.label}</AppText>
        <AppText numeric style={stacked ? undefined : styles.figureValue} variant="headline">{row.value}</AppText>
      </View>
      {row.detail ? <AppText muted numeric variant="footnote">{row.detail}</AppText> : null}
    </View>) : null}
  </View>;
}

export function SupplementResult({ e, stat }: { e: ProgressExplore; stat: SupplementStat }) {
  const { compareText } = useProgressRange();
  const c = e.current, r = e.reference;
  if (!detailed(c)) return null;
  const reference = r && detailed(r) ? r : null;
  const detail = c.supplement;
  // Several units in what was read: there is no combined quantity, each unit speaks for itself.
  const units = new Map([...detail.units, ...(reference?.supplement.units ?? [])].map(u => [unitKey(u), u]));
  const unitList = [...units].sort(([a], [b]) => a.localeCompare(b)).map(([key, unit]) => ({ key, unit }));
  const split = stat === 'quantity' && units.size > 1;
  const comparable = !(stat === 'quantity' && detail.comparison && !detail.comparison.unitsCompatible);
  const days = e.days ? ` · días ${DAYS_LABELS[e.days].toLocaleLowerCase('es-AR')}` : '';
  return <View style={styles.section} testID="explore-supplement-result">
    <View style={styles.big}>
      {split ? <AppText variant="headline" testID="explore-units-note">Hay más de una unidad: no se suman entre sí.</AppText>
        : <AppText numeric variant="largeTitle" testID="explore-value">{valueOf(e, stat, c.value)}</AppText>}
      <AppText muted variant="footnote">{e.measure.label}{days}</AppText>
      {evidenceLines(stat, c).map((line, i) => <AppText key={line} muted numeric variant="footnote" testID={`explore-evidence-${i}`}>{line}</AppText>)}
      {detail.includesToday ? <AppText muted variant="footnote">Incluye hoy, que todavía no terminó.</AppText> : null}
      {detail.through === null ? <AppText muted variant="footnote">Este período todavía no empezó.</AppText> : null}
      {!detail.comparison && detail.versions.length > 1 ? <AppText muted variant="footnote" testID="explore-schedule-note">La pauta cambió en este período. Cada fecha se cuenta con la que regía ese día.</AppText> : null}
      {detail.metrics.pendingContext > 0 ? <AppText muted numeric variant="footnote">{plural(detail.metrics.pendingContext, 'toma espera', 'tomas esperan')} saber si entrenaste o descansaste y no {detail.metrics.pendingContext === 1 ? 'entra' : 'entran'} en los porcentajes.</AppText> : null}
    </View>
    {reference && compareText && detail.comparison ? <View style={styles.big} testID="explore-reference">
      {split ? <AppText variant="subheadline">{compareText}</AppText>
        : <AppText numeric variant="footnote">{compareText} {reference.value === null ? 'sin dato'
          : `${valueOf(e, stat, reference.value)}${comparable && c.value !== null ? ` · ${differenceText(e, stat, c.value, reference.value)}` : ''}`}</AppText>}
      {evidenceLines(stat, reference).map(line => <AppText key={line} muted numeric variant="footnote">{compareText}: {line}</AppText>)}
      {comparisonNotes(stat, detail.comparison, compareText).map(note => <AppText key={note} muted numeric variant="footnote">{note}</AppText>)}
      {(stat === 'days' || stat === 'takes') && e.period.days !== daysBetween(e.period.previousStart, e.period.previousEnd)
        ? <AppText muted numeric variant="footnote" testID="explore-length-note">Este período dura {e.period.days} días y {compareText}, {daysBetween(e.period.previousStart, e.period.previousEnd)}: la diferencia de totales no es una comparación por día.</AppText> : null}
    </View> : null}
    {e.breakdown ? (split ? <AppText muted variant="footnote">Con más de una unidad no hay una cantidad por día de la semana. Podés verla en el tiempo, unidad por unidad.</AppText>
      : <Weekdays e={e} stat={stat} current={c} reference={reference} />) : null}
    {e.series && !e.breakdown ? <TimeEvidence e={e} stat={stat} current={c} reference={reference && compareText && detail.comparison ? reference : null} units={unitList} split={split} /> : null}
    <PeriodDetail title={reference ? 'Detalle de este período' : 'Detalle del período'} result={c} testID="explore-detail-current" />
    {reference && compareText ? <PeriodDetail title={`Detalle de ${compareText}`} result={reference} testID="explore-detail-reference" /> : null}
    <AppText muted variant="caption">Cuenta lo que registraste. Lo que no anotaste queda sin dato.</AppText>
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  group: { gap: 2 },
  groupTitle: { fontWeight: '600', marginBottom: 2 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, paddingVertical: spacing.sm, paddingLeft: spacing.md },
  grow: { flex: 1, gap: 1 },
  big: { gap: 2 },
  chart: { gap: spacing.sm },
  bars: { gap: spacing.md, marginTop: spacing.sm },
  barHead: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.sm, marginBottom: spacing.xs },
  barLabel: { flexShrink: 1 },
  track: { height: 10 },
  figure: { gap: 2, paddingVertical: spacing.md },
  figureLine: { alignItems: 'baseline', flexDirection: 'row', gap: spacing.md },
  figureStacked: { gap: 2 },
  figureValue: { flexShrink: 1, textAlign: 'right' },
});
