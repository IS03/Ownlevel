import type { NutritionDayMeal } from '../../../../src/lib/mobile-api/nutrition-day-contract';
import { PLAN_DAYS_AHEAD, planQuantity, type PlanCreateIntent, type PlannedMeal } from '@/api/nutrition-plan';
import { nutritionToday, shiftNutritionDate } from './day-format';
import { mealGroups } from './meal-groups';
import { mealMoments } from './meal-timing-model';
import { selectionFromDraft, type QuickDraft } from './quick-model';
import { copyPlan, type CopyRequest } from './copy-model';

/** The days something can be planned for: today and the next seven. */
export const planRange = (today = nutritionToday()) => ({ from: today, to: shiftNutritionDate(today, PLAN_DAYS_AHEAD) ?? today });
export const plannable = (date: string, today = nutritionToday()) => date >= today && date <= planRange(today).to;
/** «Lo comí» on today or up to a week late, never ahead. */
export const eatable = (date: string, today = nutritionToday()) => date <= today && date >= (shiftNutritionDate(today, -PLAN_DAYS_AHEAD) ?? today);

const round = (value: number, places: number) => Math.round((value + Number.EPSILON) * 10 ** places) / 10 ** places;
/** Its frozen values at another quantity, always from the base. A missing nutrient stays missing. */
export function plannedValues(meal: PlannedMeal, quantity: number) {
  const factor = quantity / meal.base.quantity, macro = (value: number | null) => value === null ? null : round(value * factor, 2);
  return { calories: round(meal.base.calories * factor, 0), proteinG: macro(meal.base.proteinG), carbsG: macro(meal.base.carbsG), fatG: macro(meal.base.fatG) };
}
/** «150», «1,5»: positive, up to three decimals. */
export function parsePlanQuantity(text: string) {
  const value = /^\d+(?:[,.]\d{1,3})?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : NaN;
  return planQuantity(value) ? value : null;
}
export const plannedTitle = (meal: PlannedMeal) => meal.title?.trim() || meal.description?.trim() || 'Comida sin nombre';

export type DayGroup = { key: string; label: string | null; meals: NutritionDayMeal[]; planned: PlannedMeal[] };
/** Each moment's meals and, below them, what was planned for it. */
export function dayGroups(meals: NutritionDayMeal[], planned: PlannedMeal[]): DayGroup[] {
  const eaten = meals.length ? mealGroups(meals) : [];
  if (!planned.length) return eaten.map(group => ({ ...group, planned: [] }));
  // Meals without any moment have no heading of their own: next to a planned moment they need one.
  const byKey = new Map(eaten.map(group => [group.key === 'all' ? 'none' : group.key, group.meals]));
  const order = [...planned].sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
  const groups = [...Object.entries(mealMoments), ['none', 'Sin momento'] as const].map(([key, label]) => ({ key, label: label as string | null, meals: byKey.get(key) ?? [], planned: order.filter(meal => (meal.mealLabel ?? 'none') === key) }))
    .filter(group => group.meals.length || group.planned.length);
  return groups.length === 1 && groups[0].key === 'none' ? [{ ...groups[0], label: null }] : groups;
}
/** «Con lo previsto»: what was eaten plus what is still planned. It never replaces the day's total. */
export function withPlanned(eaten: { knownTotal: number; missingCount: number } | null, planned: PlannedMeal[]) {
  return { calories: (eaten?.knownTotal ?? 0) + planned.reduce((sum, meal) => sum + meal.calories, 0), partial: (eaten?.missingCount ?? 0) > 0 };
}

export function planFromDraft(draft: QuickDraft, time: string | null): Omit<PlanCreateIntent, 'idempotencyKey'> | null {
  const selection = selectionFromDraft(draft).selection;
  return selection ? { date: draft.date, selection: { source: selection.source, quantities: selection.quantities, mealLabel: draft.mealLabel ?? null, time }, copy: null } : null;
}
/** «Copiar a…» a day that has not come: the same meals, only as planned. Their time is not copied. */
export function planFromCopy(request: CopyRequest, date: string): Omit<PlanCreateIntent, 'idempotencyKey'> {
  return { date, selection: null, copy: { sourceDate: request.sourceDate, meals: copyPlan(request).groups.flatMap(group => group.meals.map(meal => ({
    id: meal.id, updatedAt: meal.updatedAt, mealLabel: meal.mealLabel ?? meal.automaticMealLabel ?? null }))) } };
}
