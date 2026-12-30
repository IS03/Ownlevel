import type { NutritionDayMeal } from '../../../../src/lib/mobile-api/nutrition-day-contract';
import { RECIPE_MEALS_MAX, RECIPE_MEALS_MIN, type RecipeIntent } from '@/api/nutrition-saved';
import { copyable, type CopyRequest } from './copy-model';

export type RecipeTotal = { value: number | null; missing: number };
/** A meal that can be an ingredient: a real meal with calories, like the ones that can be copied. */
export const recipeMeals = (meals: NutritionDayMeal[]) => copyable(meals);
export const canMakeRecipe = (meals: NutritionDayMeal[]) => recipeMeals(meals).length >= RECIPE_MEALS_MIN;
/**
 * The recipe's total, as the server computes it: a nutrient unknown in any ingredient is unknown in the recipe (never 0,
 * and never a partial sum saved as if it were the whole).
 */
export function recipeTotals(meals: NutritionDayMeal[]) {
  const total = (field: 'calories' | 'proteinG' | 'carbsG' | 'fatG'): RecipeTotal => {
    const known = meals.flatMap(meal => meal[field] === null ? [] : [meal[field]]);
    return { value: meals.length && known.length === meals.length ? Math.round(known.reduce((a, b) => a + b, 0) * 100) / 100 : null, missing: meals.length - known.length };
  };
  return { calories: total('calories'), proteinG: total('proteinG'), carbsG: total('carbsG'), fatG: total('fatG') };
}
/** The chosen meals in the order of the day, each with the version that was on screen. */
export function recipeIntent(request: CopyRequest, chosen: ReadonlySet<string>, name: string, idempotencyKey: string): RecipeIntent | null {
  const meals = recipeMeals(request.meals).filter(meal => chosen.has(meal.id));
  if (!name.trim() || meals.length < RECIPE_MEALS_MIN || meals.length > RECIPE_MEALS_MAX) return null;
  return { idempotencyKey, name: name.trim().replace(/\s+/g, ' '), meals: meals.map(meal => ({ id: meal.id, updatedAt: meal.updatedAt })) };
}
