import type { NutritionDayMeal } from '../../../../src/lib/mobile-api/nutrition-day-contract';
import { MEAL_COPY_LIMIT, type MealCopyIntent } from '@/api/nutrition-meal-copy';
import { mealGroups } from './meal-groups';
import { nutritionToday } from './day-format';

/** What the person asked to copy: a moment's meals or the whole day, as they were on screen. */
export type CopyRequest = { sourceDate: string; title: string; meals: NutritionDayMeal[] };
export type CopySum = { value: number | null; missing: number };
const clean = (n: number) => Math.round(n * 100) / 100;

/** A day's imported summary is not a meal, and a meal without calories cannot be registered: neither is copied. */
export const copyable = (meals: NutritionDayMeal[]) => meals.filter(meal => meal.entryKind === 'meal' && meal.calories !== null && meal.calories > 0);
/** A nutrient missing in some meals is partial; missing in all of them it has no total. Never 0. */
function sum(meals: NutritionDayMeal[], field: 'calories' | 'proteinG' | 'carbsG' | 'fatG'): CopySum {
  const known = meals.flatMap(meal => meal[field] === null ? [] : [meal[field]]);
  return { value: known.length ? clean(known.reduce((a, b) => a + b, 0)) : null, missing: meals.length - known.length };
}
export function copyPlan(request: CopyRequest) {
  const meals = copyable(request.meals), real = request.meals.filter(meal => meal.entryKind === 'meal');
  return { meals, groups: mealGroups(meals).filter(group => group.meals.length > 0), withoutCalories: real.length - meals.length, tooMany: meals.length > MEAL_COPY_LIMIT,
    totals: { calories: sum(meals, 'calories'), proteinG: sum(meals, 'proteinG'), carbsG: sum(meals, 'carbsG'), fatG: sum(meals, 'fatG') } };
}
/** `times` by moment (HH:MM), only for a past day. Today has none: each copy takes the load time on the server. */
export function copyIntent(request: CopyRequest, date: string, times: Record<string, string | null>, idempotencyKey: string, today = nutritionToday()): MealCopyIntent {
  return { idempotencyKey, sourceDate: request.sourceDate, date, meals: copyPlan(request).groups.flatMap(group => group.meals.map(meal => ({
    id: meal.id, updatedAt: meal.updatedAt, mealLabel: meal.mealLabel ?? meal.automaticMealLabel ?? null, time: date === today ? null : times[group.key] ?? null }))) };
}
/** Where the time picker starts for each moment. */
export const pickerStart = (key: string) => ({ breakfast: '08:00', lunch: '13:00', snack: '17:00', dinner: '21:00' })[key] ?? '12:00';
export const shortDay = (date: string, today = nutritionToday()) => date === today ? 'hoy'
  : new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric' }).format(new Date(`${date}T12:00:00Z`)).replace(',', '');
export const mealCount = (n: number) => `${n} ${n === 1 ? 'comida' : 'comidas'}`;
