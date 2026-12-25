import type { NutritionDayMeal } from '../../../../src/lib/mobile-api/nutrition-day-contract';
import { mealGroups, shownInstant } from './meal-groups';

/** What a set of meals adds up to. Meals without the value are out of the sum and counted; `value` is null when none has it. */
export type ProteinSum = { value: number | null; missing: number };
export type ProteinStep = { id: string; minute: number; grams: number; total: number };
const HOUR = 60, DAY = 24 * HOUR;
/** 0.1 + 0.2 never shows as 0.30000000000000004. */
const clean = (n: number) => Math.round(n * 100) / 100;

export function proteinSum(meals: NutritionDayMeal[]): ProteinSum {
  const known = meals.flatMap(m => m.proteinG === null ? [] : [m.proteinG]);
  return { value: known.length ? clean(known.reduce((a, b) => a + b, 0)) : null, missing: meals.length - known.length };
}
/** Minutes since the day's midnight in Córdoba (UTC−3). A late dinner after midnight stays at the end; another date keeps its clock time. */
function minuteOf(meal: NutritionDayMeal, date: string): number | null {
  const at = shownInstant(meal);
  if (!Number.isFinite(at)) return null;
  const minute = Math.floor((at - Date.parse(`${date}T00:00:00-03:00`)) / 60000);
  return minute >= 0 && minute < DAY + 6 * HOUR ? minute : ((minute % DAY) + DAY) % DAY;
}
/**
 * The day's protein along its hours, from the meals the day already read. The curve only has meals with a time and the value; the rest
 * is said apart. An imported daily summary is not a meal: with one there is no curve.
 */
export function proteinDay(meals: NutritionDayMeal[], date: string) {
  const real = meals.filter(m => m.entryKind === 'meal'), summaries = meals.filter(m => m.entryKind !== 'meal');
  const placed = real.map(meal => ({ meal, minute: minuteOf(meal, date) }));
  let total = 0;
  const steps: ProteinStep[] = summaries.length ? [] : placed
    .flatMap(({ meal, minute }) => minute === null || meal.proteinG === null ? [] : [{ id: meal.id, minute, grams: meal.proteinG }])
    .sort((a, b) => a.minute - b.minute).map(step => ({ ...step, total: total = clean(total + step.grams) }));
  const groups = real.length ? mealGroups(real).filter(g => g.label !== null).map(g => ({ key: g.key, label: g.label!, ...proteinSum(g.meals) })) : [];
  return { steps, groups, untimed: proteinSum(placed.filter(p => p.minute === null).map(p => p.meal)).value,
    imported: summaries.length ? proteinSum(summaries) : null };
}
/** Hours the curve covers: 6 to 24, wider only if a meal falls outside. */
export function proteinDomain(steps: ProteinStep[]) {
  const first = steps[0]?.minute ?? DAY, last = steps.at(-1)?.minute ?? 0;
  return { start: Math.min(6 * HOUR, Math.floor(first / HOUR) * HOUR), end: Math.max(DAY, Math.ceil(last / HOUR) * HOUR) };
}
export const clock = (minute: number) => `${String(Math.floor(minute / HOUR) % 24).padStart(2, '0')}:${String(minute % HOUR).padStart(2, '0')}`;
/** Minute of the day now, to end today's curve there; null on another day, whose curve reaches the end. */
export const nowMinute = (date: string, today: string, now: number) => date === today ? (now - Date.parse(`${date}T00:00:00-03:00`)) / 60000 : null;
