import { isNutritionDate } from './nutrition-day-contract';
import { mealUuid, mealVersion } from './nutrition-meal-contract';
/** Portable wire contract: copy several meals to one day as a single operation, with a single undo. */
export const MEAL_COPY_LIMIT = 50;
type Label = 'breakfast' | 'lunch' | 'snack' | 'dinner' | 'extra';
/** `mealLabel` is the moment the person saw; a stored one wins. `time` (HH:MM) only for a past day: null leaves the meal without a time. */
export type MealCopyItem = { id: string; updatedAt: string; mealLabel: Label | null; time: string | null };
export type MealCopyIntent = { idempotencyKey: string; sourceDate: string; date: string; meals: MealCopyItem[] };
export type MealCopyUndoIntent = { idempotencyKey: string; operationId: string };
export type MealCopyReceipt = { status: 'copied'; operationId: string; sourceDate: string; date: string; meals: { id: string; updatedAt: string }[] };
export type MealCopyUndoReceipt = { status: 'undone'; operationId: string; date: string; removedMealIds: string[] };
export const MEAL_COPY_ERRORS = ['NOT_FOUND', 'MEALS_CHANGED', 'MEAL_WITHOUT_CALORIES', 'HISTORICAL_SUMMARY_NOT_COPYABLE', 'DAY_HAS_HISTORICAL_SUMMARY',
  'COPY_CHANGED', 'IDEMPOTENCY_KEY_REUSED'] as const;
export type MealCopyConflict = { error: (typeof MEAL_COPY_ERRORS)[number]; message: string };

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const only = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).length === keys.length && keys.every(k => k in v);
const key = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(v);

export function parseMealCopyIntent(date: unknown, v: unknown): MealCopyIntent | undefined {
  if (!isNutritionDate(date) || !record(v) || !only(v, ['idempotencyKey', 'sourceDate', 'meals']) || !key(v.idempotencyKey) || !isNutritionDate(v.sourceDate)
    || !Array.isArray(v.meals) || v.meals.length < 1 || v.meals.length > MEAL_COPY_LIMIT) return undefined;
  const meals: MealCopyItem[] = [];
  for (const m of v.meals) {
    if (!record(m) || !only(m, ['id', 'updatedAt', 'mealLabel', 'time']) || !mealUuid(m.id) || !mealVersion(m.updatedAt)
      || ![null, 'breakfast', 'lunch', 'snack', 'dinner', 'extra'].includes(m.mealLabel as string | null)
      || m.time !== null && (typeof m.time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(m.time))) return undefined;
    const id = m.id.toLowerCase();
    if (meals.some(x => x.id === id)) return undefined;
    meals.push({ id, updatedAt: m.updatedAt, mealLabel: m.mealLabel as MealCopyItem['mealLabel'], time: m.time as string | null });
  }
  return { idempotencyKey: v.idempotencyKey, sourceDate: v.sourceDate, date, meals };
}
export function parseMealCopyUndoIntent(operationId: unknown, v: unknown): MealCopyUndoIntent | undefined {
  return mealUuid(operationId) && record(v) && only(v, ['idempotencyKey']) && key(v.idempotencyKey) ? { idempotencyKey: v.idempotencyKey, operationId: operationId.toLowerCase() } : undefined;
}
const conflict = (v: Record<string, unknown>): MealCopyConflict | undefined =>
  MEAL_COPY_ERRORS.includes(v.error as MealCopyConflict['error']) && typeof v.message === 'string' ? { error: v.error as MealCopyConflict['error'], message: v.message } : undefined;

export function parseMealCopyResponse(v: unknown): MealCopyReceipt | MealCopyConflict | undefined {
  if (!record(v)) return undefined;
  if (v.status !== 'copied') return conflict(v);
  return mealUuid(v.operationId) && isNutritionDate(v.sourceDate) && isNutritionDate(v.date) && Array.isArray(v.meals) && v.meals.length > 0
    && v.meals.every(m => record(m) && mealUuid(m.id) && mealVersion(m.updatedAt))
    ? { status: 'copied', operationId: v.operationId, sourceDate: v.sourceDate, date: v.date, meals: v.meals.map(m => ({ id: m.id, updatedAt: m.updatedAt })) } : undefined;
}
export function parseMealCopyUndoResponse(v: unknown): MealCopyUndoReceipt | MealCopyConflict | undefined {
  if (!record(v)) return undefined;
  if (v.status !== 'undone') return conflict(v);
  return mealUuid(v.operationId) && isNutritionDate(v.date) && Array.isArray(v.removedMealIds) && v.removedMealIds.every(mealUuid)
    ? { status: 'undone', operationId: v.operationId, date: v.date, removedMealIds: v.removedMealIds } : undefined;
}
