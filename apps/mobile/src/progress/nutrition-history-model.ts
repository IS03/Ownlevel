import type { NutritionReport, ReportDailyRow, ReportStatistic } from '../../../../src/lib/mobile-api/nutrition-report-contract';
import { addProgressIsoDays, progressRangeDays } from '../../../../src/lib/progress/analytics/periods';

type ReportNutrient = keyof ReportDailyRow['nutrients'];
export type NutritionGrouping = 'day' | 'week' | 'month';
export type NutritionHistoryGroup = {
  start: string; end: string; rows: ReportDailyRow[];
  summary: NutritionReport['summary']; weeks: NutritionHistoryGroup[];
};

/** #724 D2 · Up to three weeks reads by day, around a month by week, and from three calendar months (89 days at least) by month. */
export function defaultNutritionGrouping(days: number): NutritionGrouping {
  return days <= 21 ? 'day' : days < 89 ? 'week' : 'month';
}

/**
 * Share of the day's energy per macro (4/4/9 kcal per gram), in percent, unrounded. Only for one day whose three nutrients are complete:
 * a partial sum or a period average (each nutrient has its own days) would mix different bases.
 */
export function dayMacroSplit({ nutrients: { protein: p, carbs: c, fat: f } }: ReportDailyRow): { protein: number; carbs: number; fat: number } | null {
  if ([p, c, f].some(n => n.status !== 'complete' || n.value === null)) return null;
  const kcal = { protein: p.value! * 4, carbs: c.value! * 4, fat: f.value! * 9 };
  const total = kcal.protein + kcal.carbs + kcal.fat;
  if (total <= 0) return null;
  const share = (n: number) => n / total * 100;
  return { protein: share(kcal.protein), carbs: share(kcal.carbs), fat: share(kcal.fat) };
}

const nutrient = (key: ReportNutrient) => (day: ReportDailyRow) => day.nutrients[key].value;
const calories = nutrient('calories'), protein = nutrient('protein');
const target = (day: ReportDailyRow) => day.targetCalories;
const targetProtein = (day: ReportDailyRow) => day.targetProteinG;
const deviation = (day: ReportDailyRow) => day.targetDeviationKcal;
const balance = (day: ReportDailyRow) => day.energyBalanceKcal;

/** #724 D5 · A day matches its target (or its estimated expenditure) within this share of that same day's figure, edge included. */
export const NUTRITION_MATCH_TOLERANCE = 0.05;
export type NutritionMatch = 'below' | 'near' | 'above';
/** The recorded difference against that day's own base. Without either of them the day is not comparable. */
function matchDay(difference: number | null, base: number): NutritionMatch | null {
  if (difference === null) return null;
  // The slack only absorbs binary rounding, so a difference of exactly 5 % is inside.
  if (Math.abs(difference) <= Math.abs(base) * NUTRITION_MATCH_TOLERANCE + 1e-9) return 'near';
  return difference < 0 ? 'below' : 'above';
}
export const targetMatch = (day: ReportDailyRow) => day.targetCalories === null ? null : matchDay(day.targetDeviationKcal, day.targetCalories);
export const balanceMatch = (day: ReportDailyRow) => day.expenditureKcal === null ? null : matchDay(day.energyBalanceKcal, day.expenditureKcal);
type Tally = Record<NutritionMatch, number>;
/** Closed days with calories, by D5. The report's own counts keep the exact zero the server and the Web use. */
export function tallyNutritionDays(rows: readonly ReportDailyRow[]): { target: Tally; balance: Tally } {
  const target: Tally = { below: 0, near: 0, above: 0 }, balance: Tally = { below: 0, near: 0, above: 0 };
  for (const day of rows) {
    if (!day.hasNutrition || day.isToday || day.nutrients.calories.value === null) continue;
    const t = targetMatch(day), b = balanceMatch(day);
    if (t) target[t]++;
    if (b) balance[b]++;
  }
  return { target, balance };
}

type Dated = { start: string; end: string };
const span = (start: string, end: string) => progressRangeDays({ start, end });
/** #724 D4 · Bars pair by relative position only when both periods have the same length and every cut falls in the same place. */
export function pairsByPosition(a: Dated, aCuts: readonly Dated[], b: Dated, bCuts: readonly Dated[]): boolean {
  return span(a.start, a.end) === span(b.start, b.end) && aCuts.length === bCuts.length && aCuts.every((cut, i) => {
    const other = bCuts[i]!;
    return span(a.start, cut.start) === span(b.start, other.start) && span(cut.start, cut.end) === span(other.start, other.end);
  });
}

/** Calendar subranges of the existing DTO use the same samples as the server's period summary. */
export function summarizeNutritionRows(rows: readonly ReportDailyRow[]): NutritionReport['summary'] {
  // Match the server's newest-first order for floating-point totals and stage labels.
  const completed = rows.filter(day => day.hasNutrition && !day.isToday).sort((a, b) => b.date.localeCompare(a.date));
  const withCalories = completed.filter(day => calories(day) !== null);
  const withProtein = completed.filter(day => protein(day) !== null);
  const targetDays = withCalories.filter(day => target(day) !== null && deviation(day) !== null);
  const balanceDays = withCalories.filter(day => balance(day) !== null);
  const proteinDays = withProtein.filter(day => targetProtein(day) !== null);

  function stat(days: ReportDailyRow[], read: (day: ReportDailyRow) => number | null, key: ReportNutrient, sum = false): ReportStatistic {
    let total = 0, denominator = 0, partialDays = 0;
    for (const day of days) {
      const value = read(day);
      if (value === null) continue;
      total += value;
      denominator++;
      if (day.nutrients[key].status === 'partial') partialDays++;
    }
    return { value: denominator ? sum ? total : total / denominator : null, denominator, partialDays };
  }

  const below = (day: ReportDailyRow) => day.targetDeviationKcal! < 0;
  const above = (day: ReportDailyRow) => day.targetDeviationKcal! > 0;
  return {
    metrics: {
      calories: stat(withCalories, calories, 'calories'),
      targetCalories: stat(targetDays, target, 'calories'),
      targetDeviation: stat(targetDays, deviation, 'calories'),
      expenditure: stat(balanceDays, day => day.expenditureKcal, 'calories'),
      balance: stat(balanceDays, balance, 'calories'),
      protein: stat(withProtein, protein, 'protein'),
      targetProtein: stat(proteinDays, targetProtein, 'protein'),
      carbs: stat(completed, nutrient('carbs'), 'carbs'),
      fat: stat(completed, nutrient('fat'), 'fat'),
    },
    accumulatedBalance: stat(balanceDays, balance, 'calories', true),
    belowTargetDays: targetDays.filter(below).length,
    exactTargetDays: targetDays.filter(day => deviation(day) === 0).length,
    aboveTargetDays: targetDays.filter(above).length,
    deficitDays: balanceDays.filter(day => day.energyBalanceKcal! < 0).length,
    neutralDays: balanceDays.filter(day => balance(day) === 0).length,
    surplusDays: balanceDays.filter(day => day.energyBalanceKcal! > 0).length,
    proteinHitDays: proteinDays.filter(day => day.nutrients.protein.value! >= day.targetProteinG!).length,
    proteinComparableDays: proteinDays.length,
    goalStages: [...new Set(completed.flatMap(day => day.goalStage === null ? [] : [day.goalStage]))],
  };
}

/** Rows cover the effective range. Splitting each month's own rows also clips its outer weeks to that month. */
export function buildNutritionHistoryGroups(rows: readonly ReportDailyRow[], grouping: 'week' | 'month'): NutritionHistoryGroup[] {
  const byGroup = new Map<string, ReportDailyRow[]>();
  for (const day of [...rows].sort((a, b) => b.date.localeCompare(a.date))) {
    const key = grouping === 'month' ? day.date.slice(0, 7)
      : addProgressIsoDays(day.date, -((new Date(`${day.date}T00:00:00Z`).getUTCDay() + 6) % 7));
    const members = byGroup.get(key);
    if (members) members.push(day);
    else byGroup.set(key, [day]);
  }
  return [...byGroup.values()].map(members => ({
    start: members[members.length - 1]!.date, end: members[0]!.date, rows: members,
    summary: summarizeNutritionRows(members),
    weeks: grouping === 'month' ? buildNutritionHistoryGroups(members, 'week') : [],
  }));
}
