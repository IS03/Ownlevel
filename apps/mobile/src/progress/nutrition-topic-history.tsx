import { useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import type { NutritionReport, ReportDailyRow } from '@/api/nutrition-report';
import { AppIcon, AppText, ChipGroup, Heading, LinkRow, PressFeedback, brandTokens, radius, spacing, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { ExerciseSegmented } from '@/training/exercise-segmented';
import { inputNutritionDate as date } from '@/nutrition/day-format';
import { balanceMatch, buildNutritionHistoryGroups, dayMacroSplit, defaultNutritionGrouping, targetMatch, type NutritionGrouping, type NutritionHistoryGroup } from './nutrition-history-model';
import { NutritionReportDays } from './nutrition-report-details';
import type { NutritionSection } from './nutrition-sections';
import { nutritionDifference as signed, nutritionValue as value } from './nutrition-values';
import { ProgressRow } from './progress-row';
import { nutritionRangeLabel, nutritionSideLabel, type NutritionComparisonSide } from './nutrition-topic-comparison';

type Section = Exclude<NutritionSection, 'coverage'>;
export type NutritionMacro = 'protein' | 'carbs' | 'fat';
type Filter = 'all' | 'data' | 'partial' | 'missing';
const GROUPINGS = [{ value: 'day', label: 'Día' }, { value: 'week', label: 'Semana' }, { value: 'month', label: 'Mes' }] as const;
const FILTERS = [{ value: 'all', label: 'Todos' }, { value: 'data', label: 'Con dato' }, { value: 'partial', label: 'Parciales' }, { value: 'missing', label: 'Sin dato' }] as const;
const SIDES = [{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }] as const;
const monthFormat = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const count = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
const groupRange = ({ start, end }: NutritionHistoryGroup) => start === end ? date(start) : `${date(start)} – ${date(end)}`;

/** A small share never reads as a recorded zero. */
const percent = (share: number) => share > 0 && share < 0.5 ? '< 1 %' : `${Math.round(share)} %`;

function TopicDay({ day, section, nutrient, onDate }: {
  day: ReportDailyRow; section: Section; nutrient: keyof ReportDailyRow['nutrients']; onDate: (date: string) => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3 || width < 375;
  const input = day.nutrients[nutrient];
  const partial = input.status === 'partial';
  const amount = section === 'macros' || section === 'protein' ? value(input.value, 'g')
    : section === 'balance' ? signed(day.energyBalanceKcal) : value(input.value, 'kcal');
  const note = section === 'balance' ? balanceMatch(day) === 'near' ? 'Neutro (±5 %)' : null
    : section === 'targets' && targetMatch(day) === 'near' ? 'Igual al objetivo (±5 %)' : null;
  const detail = section === 'protein' ? `Objetivo: ${value(day.targetProteinG, 'g')}${partial ? ' · suma parcial' : ''}`
    : section === 'targets' ? `Objetivo: ${value(day.targetCalories, 'kcal')} · diferencia ${signed(day.targetDeviationKcal)}${partial ? ' · calorías parciales' : ''}`
    : section === 'balance' ? `Registradas: ${value(input.value, 'kcal')} · gasto estimado: ${value(day.expenditureKcal, 'kcal')}${partial ? ' · calorías parciales' : ''}`
    : section === 'days' ? `Proteína: ${value(day.nutrients.protein.value, 'g')}${partial || day.nutrients.protein.status === 'partial' ? ' · suma parcial' : ''}`
    : input.status === 'unknown' ? 'Nutriente sin informar'
    : day.mealCount === 0 ? day.hasNutrition ? 'Registro nutricional sin desglose de comidas' : 'Sin registro'
    : `${partial ? 'Suma parcial · ' : ''}${input.knownMeals} de ${day.mealCount} ${day.mealCount === 1 ? 'comida' : 'comidas'} con dato`;
  const split = section === 'macros' ? dayMacroSplit(day) : null;
  const status = [note, day.isToday ? 'Hoy en curso' : null, day.imported ? 'Registro importado' : null].filter(Boolean).join(' · ');
  return <ProgressRow testID={`nutrition-history-day-${day.date}`}
    label={`${date(day.date)}. ${amount === '—' ? 'sin dato' : amount}. ${detail}${split ? `. Reparto de calorías del día: proteína ${percent(split.protein)}, carbohidratos ${percent(split.carbs)}, grasas ${percent(split.fat)}` : ''}${status ? `. ${status}` : ''}`} onPress={() => onDate(day.date)}>
    <View style={styles.grow}>
      <AppText numeric variant="headline">{date(day.date)}</AppText>
      {stacked ? <AppText numeric variant="headline">{amount}</AppText> : null}
      <AppText muted numeric variant="footnote">{detail}</AppText>
      {split ? <AppText muted numeric variant="footnote">Reparto: P {percent(split.protein)} · C {percent(split.carbs)} · G {percent(split.fat)}</AppText> : null}
      {status ? <AppText muted variant="caption">{status}</AppText> : null}
    </View>
    {stacked ? null : <AppText numeric variant="headline">{amount}</AppText>}
  </ProgressRow>;
}

function HistoryDisclosure({ title, detail, testID, open, onPress, children }: {
  title: string; detail: string; testID: string; open: boolean; onPress: () => void; children: React.ReactNode;
}) {
  const { colors } = useOwnlevelTheme();
  return <View>
    <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} accessibilityState={{ expanded: open }}
      testID={testID} onPress={() => { haptics.selection(); onPress(); }}
      style={[styles.disclosure, { borderColor: colors.border }]}>
      <View style={styles.grow}><AppText variant="headline">{title}</AppText><AppText numeric muted variant="footnote">{detail}</AppText></View>
      <AppIcon name={open ? 'chevronDown' : 'chevronRight'} size={17} color={colors.textMuted} />
    </PressFeedback>
    {open ? children : null}
  </View>;
}

export function NutritionTopicHistory({ section, report, reference, macro, onDate }: {
  section: Section; report: NutritionReport; reference?: NutritionReport; macro: NutritionMacro; onDate: (date: string) => void;
}) {
  const [side, setSide] = useState<NutritionComparisonSide>('A');
  const activeSide = side === 'B' && reference ? 'B' : 'A';
  const active = activeSide === 'B' ? reference! : report;
  const [filter, setFilter] = useState<Filter>('all');
  const [grouping, setGrouping] = useState<NutritionGrouping>(() => defaultNutritionGrouping(report.range.days));
  // Only a change made here fades the list in; the first reading is just there.
  const [regrouped, setRegrouped] = useState(false);
  const reduced = useReduceMotion();
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [expandedWeek, setExpandedWeek] = useState<string | null>(null);
  const scope = `${activeSide}|${active.range.start}|${active.range.end}|${macro}`;
  const [previousScope, setPreviousScope] = useState(scope);
  // Another period starts on its own grouping and on A; the filter stays as chosen.
  const period = `${report.range.start}|${report.range.end}`;
  const [previousPeriod, setPreviousPeriod] = useState(period);
  const { width, fontScale } = useWindowDimensions();
  const Selector = fontScale > 1.3 || width < 375 ? ChipGroup : ExerciseSegmented;
  const nutrient = section === 'protein' ? 'protein' : section === 'macros' ? macro : 'calories';
  const metric = section === 'targets' ? 'targetDeviation' : section === 'balance' ? 'balance' : nutrient;
  const today = active.days.find(day => day.isToday);
  const groups = useMemo(() => grouping === 'day' ? [] : buildNutritionHistoryGroups(active.days, grouping), [active.days, grouping]);
  const visible = (day: ReportDailyRow) => {
    if (day.isToday) return false;
    const comparable = section === 'balance' ? day.energyBalanceKcal : section === 'targets' ? day.targetDeviationKcal : day.nutrients[nutrient].value;
    return filter === 'all' || (filter === 'data' && comparable !== null) ||
      (filter === 'partial' && day.nutrients[nutrient].status === 'partial') || (filter === 'missing' && comparable === null);
  };
  const shownDays = active.days.filter(visible);
  const dayLimit = page * 20;
  const groupLimit = page * 8;
  const shownGroups = groups.filter(group => group.rows.some(visible));
  const reset = () => { setPage(1); setExpanded(null); setExpandedWeek(null); };
  if (previousScope !== scope) {
    setPreviousScope(scope);
    reset();
  }
  if (previousPeriod !== period) {
    setPreviousPeriod(period);
    setSide('A');
    setGrouping(defaultNutritionGrouping(report.range.days));
    setRegrouped(false);
  }
  const row = (day: ReportDailyRow) => <TopicDay key={day.date} day={day} section={section} nutrient={nutrient} onDate={onDate} />;
  const renderRows = (rows: readonly ReportDailyRow[]) => section === 'days' ? <NutritionReportDays rows={rows} onDate={onDate} /> : rows.map(row);
  const groupedDetail = (group: NutritionHistoryGroup) => {
    const days = group.rows.filter(day => !day.isToday).length;
    const matched = group.rows.filter(visible).length;
    const stat = section === 'balance' ? group.summary.accumulatedBalance : group.summary.metrics[metric];
    const amount = section === 'targets' || section === 'balance' ? signed(stat.value) : value(stat.value, nutrient === 'calories' ? 'kcal' : 'g');
    const description = section === 'targets' ? 'diferencia diaria' : section === 'balance' ? 'balance estimado acumulado' : 'promedio diario';
    return [matched === days ? count(days) : `${matched} de ${days} días visibles`,
      stat.denominator ? `${amount} ${description} · ${count(stat.denominator)} ${section === 'targets' || section === 'balance' ? 'comparables' : 'con dato'}` : 'Sin dato',
      stat.partialDays ? `${count(stat.partialDays)} con suma parcial` : null].filter(Boolean).join(' · ');
  };

  return <View style={styles.section} testID="nutrition-topic-history">
    <Heading level={2}>Registros del período</Heading>
    {reference ? <>
      <Selector accessibilityLabel="Período de los registros nutricionales" value={activeSide} options={SIDES}
        onChange={next => { haptics.selection(); setSide(next); }} />
      <AppText numeric muted variant="footnote">{nutritionSideLabel[activeSide]} · {nutritionRangeLabel(active.range)}</AppText>
    </> : null}
    <Selector accessibilityLabel="Agrupar historial nutricional" value={grouping} options={GROUPINGS}
      onChange={next => { haptics.selection(); setGrouping(next); setRegrouped(true); reset(); }} />
    <Selector key={nutrient} accessibilityLabel="Filtrar días nutricionales" value={filter} options={FILTERS}
      onChange={next => { haptics.selection(); setFilter(next); reset(); }} />
    <AppText numeric muted variant="footnote">{count(shownDays.length)} en el historial. El filtro solo cambia los registros visibles.</AppText>
    {today ? <View testID="nutrition-history-today" style={styles.today}>
      <AppText muted variant="footnote">Hoy queda fuera de los agregados.</AppText>
      {row(today)}
    </View> : null}
    {shownDays.length === 0 && (filter !== 'all' || !today) ? <AppText muted>No hay días con este filtro.</AppText> : null}
    <Animated.View key={grouping} testID="nutrition-history-list" style={styles.list}
      entering={regrouped && !reduced ? FadeIn.duration(brandTokens.motion.duration.fast) : undefined}>
    {grouping === 'day' ? shownDays.length > 0 ? renderRows(shownDays.slice(0, dayLimit)) : null
      : shownGroups.slice(0, groupLimit).map(group => {
        const title = grouping === 'month' ? monthFormat.format(new Date(`${group.start}T12:00:00Z`)) : groupRange(group);
        const month = grouping === 'month';
        const open = expanded === group.start;
        return <HistoryDisclosure key={group.start} title={title} detail={month ? `${groupRange(group)} · ${groupedDetail(group)}` : groupedDetail(group)}
          testID={`nutrition-history-${grouping}-${group.start}`} open={open}
          onPress={() => { setExpanded(open ? null : group.start); setExpandedWeek(null); }}>
          {open ? month ? <View style={styles.weeks}>{group.weeks.filter(week => week.rows.some(visible)).map(week => {
            const weekOpen = expandedWeek === week.start;
            return <HistoryDisclosure key={week.start} title={groupRange(week)} detail={groupedDetail(week)}
              testID={`nutrition-history-nested-${week.start}`} open={weekOpen}
              onPress={() => setExpandedWeek(weekOpen ? null : week.start)}>
              {weekOpen ? renderRows(week.rows.filter(visible)) : null}
            </HistoryDisclosure>;
          })}</View> : renderRows(group.rows.filter(visible)) : null}
        </HistoryDisclosure>;
      })}
    {grouping === 'day' ? shownDays.length > dayLimit ? <LinkRow kind="disclosure" label="Ver más días" onPress={() => setPage(n => n + 1)} /> : null
      : shownGroups.length > groupLimit ? <LinkRow kind="disclosure" label={grouping === 'month' ? 'Ver más meses' : 'Ver más semanas'} onPress={() => setPage(n => n + 1)} /> : null}
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  list: { gap: spacing.md },
  grow: { flex: 1, gap: spacing.xs },
  disclosure: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  weeks: { paddingLeft: spacing.sm },
  today: { gap: spacing.xs },
});
