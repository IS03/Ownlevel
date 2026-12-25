import type { NutritionDayMeal } from '../../../../src/lib/mobile-api/nutrition-day-contract';

const mealLabels = { breakfast: 'Desayuno', lunch: 'Almuerzo', snack: 'Merienda', dinner: 'Cena', extra: 'Extra' };
/** When a meal is shown at a time: a known time, or the registration instant (approximate). Otherwise null. */
export const shownInstant = (meal: NutritionDayMeal) => meal.timeKnown || (meal.timeSource === 'registration') ? Date.parse(meal.consumedAt) : NaN;
/** By time, earliest first; meals without a time keep their order after the timed ones. */
export function byTime(meals: NutritionDayMeal[]) {
  return meals.map((meal, index) => ({ meal, index, at: shownInstant(meal) }))
    .sort((a, b) => (Number.isFinite(a.at) ? Number.isFinite(b.at) ? a.at - b.at : -1 : Number.isFinite(b.at) ? 1 : 0) || a.index - b.index)
    .map(entry => entry.meal);
}
/** Group by the effective moment; provenance stays on the original DTO. */
export function mealGroups(unsorted: NutritionDayMeal[]) {
  const meals = byTime(unsorted);
  if (!meals.some(meal => meal.mealLabel || meal.automaticMealLabel)) return [{ key: 'all', label: null as string | null, meals }];
  const groups = Object.entries(mealLabels).map(([key, label]) => (
    { key, label, meals: meals.filter(meal => (meal.mealLabel ?? meal.automaticMealLabel) === key) }
  ));
  return [...groups, { key: 'none', label: 'Sin momento', meals: meals.filter(meal => !meal.mealLabel && !meal.automaticMealLabel) }]
    .filter(group => group.meals.length > 0);
}
