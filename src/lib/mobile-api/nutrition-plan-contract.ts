import { isNutritionDate } from './nutrition-day-contract';
import { mealUuid, mealVersion } from './nutrition-meal-contract';
import { parseQuickSelection, type QuickPlateSource, type QuickQuantity, type QuickSource } from './nutrition-quick-contract';
/** Portable wire contract: what is planned for a day. A planned meal is not a meal: it never travels with the day's meals. */
export const PLAN_LIMIT = 50;
export const PLAN_DAYS_AHEAD = 7;
export type PlanLabel = 'breakfast' | 'lunch' | 'snack' | 'dinner' | 'extra';
type Nutrients = { calories: number; proteinG: number | null; carbsG: number | null; fatG: number | null };
/**
 * Its values are frozen when planned, for `base.quantity`, and scale from there. `unit` null: portions of the whole.
 * `source`: whether the saved meal or food it came from changed since; null when it was copied from a meal.
 */
export type PlannedMeal = Nutrients & { id: string; updatedAt: string; mealLabel: PlanLabel | null; time: string | null; title: string | null; description: string | null;
  quantity: number; unit: string | null; precision: 'catalog' | 'label' | 'estimated' | 'historical' | null; base: Nutrients & { quantity: number };
  source: 'same' | 'changed' | 'missing' | null };
export type PlannedDay = { date: string; today: string; meals: PlannedMeal[] };

export type PlanSelection = { source: QuickSource | QuickPlateSource; quantities: QuickQuantity[] | null; mealLabel: PlanLabel | null; time: string | null };
export type PlanCopy = { sourceDate: string; meals: { id: string; updatedAt: string; mealLabel: PlanLabel | null }[] };
/** One option, or several meals of a day. Exactly one of the two is not null. */
export type PlanCreateIntent = { idempotencyKey: string; date: string; selection: PlanSelection | null; copy: PlanCopy | null };
type Target = { idempotencyKey: string; id: string; updatedAt: string };
export type PlanChangeIntent = Target & ({ operation: 'edit'; date: string; mealLabel: PlanLabel | null; time: string | null; quantity: number } | { operation: 'remove' | 'refresh' });
/** `time` null: today, the moment of loading; on a past day, the meal has no time. */
export type PlanEatIntent = Target & { quantity: number; mealLabel: PlanLabel | null; time: string | null };
export type PlanUndoIntent = { idempotencyKey: string; operationId: string };

export type PlanCreateReceipt = { status: 'planned'; operationId: string; date: string; meals: { id: string; updatedAt: string }[] };
export type PlanChangeReceipt = { status: 'saved'; id: string; date: string; updatedAt: string } | { status: 'removed'; id: string; date: string };
export type PlanEatReceipt = { status: 'eaten'; operationId: string; date: string; id: string; meal: { id: string; updatedAt: string } };
export type PlanUndoReceipt = { status: 'undone'; operationId: string; date: string };
export const PLAN_ERRORS = ['NOT_FOUND', 'PLAN_CHANGED', 'PLAN_ALREADY_EATEN', 'PLAN_SOURCE_UNAVAILABLE', 'QUICK_SOURCE_CHANGED', 'QUICK_SOURCE_UNAVAILABLE', 'QUICK_SOURCE_UNUSABLE',
  'MEALS_CHANGED', 'MEAL_WITHOUT_CALORIES', 'HISTORICAL_SUMMARY_NOT_COPYABLE', 'DAY_HAS_HISTORICAL_SUMMARY', 'IDEMPOTENCY_KEY_REUSED'] as const;
export type PlanConflict = { error: (typeof PLAN_ERRORS)[number]; message: string };

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const only = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).length === keys.length && keys.every(k => k in v);
const key = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(v);
const label = (v: unknown): v is PlanLabel | null => v === null || ['breakfast', 'lunch', 'snack', 'dinner', 'extra'].includes(v as string);
const time = (v: unknown): v is string | null => v === null || typeof v === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
const text = (v: unknown): v is string | null => v === null || typeof v === 'string';
const amount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const macro = (v: unknown): v is number | null => v === null || amount(v);
/** The same limits as the database: positive, up to three decimals. */
export const planQuantity = (v: unknown): v is number => typeof v === 'number' && v > 0 && v <= 1_000_000 && Number(v.toFixed(3)) === v;

function parseSelection(date: string, v: unknown): PlanSelection | undefined {
  if (!record(v) || !only(v, ['source', 'quantities', 'mealLabel', 'time']) || !label(v.mealLabel) || !time(v.time)) return undefined;
  const parsed = parseQuickSelection({ date, source: v.source, quantities: v.quantities });
  // Planning never writes the library.
  if (!parsed || parsed.source.kind === 'plate' && parsed.source.saveToLibrary) return undefined;
  return { source: parsed.source, quantities: parsed.quantities, mealLabel: v.mealLabel, time: v.time };
}
function parseCopy(v: unknown): PlanCopy | undefined {
  if (!record(v) || !only(v, ['sourceDate', 'meals']) || !isNutritionDate(v.sourceDate) || !Array.isArray(v.meals) || v.meals.length < 1 || v.meals.length > PLAN_LIMIT) return undefined;
  const meals: PlanCopy['meals'] = [];
  for (const m of v.meals) {
    if (!record(m) || !only(m, ['id', 'updatedAt', 'mealLabel']) || !mealUuid(m.id) || !mealVersion(m.updatedAt) || !label(m.mealLabel)) return undefined;
    const id = m.id.toLowerCase();
    if (meals.some(x => x.id === id)) return undefined;
    meals.push({ id, updatedAt: m.updatedAt, mealLabel: m.mealLabel });
  }
  return { sourceDate: v.sourceDate, meals };
}
export function parsePlanCreateIntent(date: unknown, v: unknown): PlanCreateIntent | undefined {
  if (!isNutritionDate(date) || !record(v) || !only(v, ['idempotencyKey', 'selection', 'copy']) || !key(v.idempotencyKey) || (v.selection === null) === (v.copy === null)) return undefined;
  const selection = v.selection === null ? null : parseSelection(date, v.selection), copy = v.copy === null ? null : parseCopy(v.copy);
  return selection === undefined || copy === undefined ? undefined : { idempotencyKey: v.idempotencyKey, date, selection, copy };
}
export function parsePlanChangeIntent(id: unknown, v: unknown): PlanChangeIntent | undefined {
  if (!mealUuid(id) || !record(v) || !key(v.idempotencyKey) || !mealVersion(v.updatedAt)) return undefined;
  const target = { idempotencyKey: v.idempotencyKey, id: id.toLowerCase(), updatedAt: v.updatedAt };
  if (v.operation === 'remove' || v.operation === 'refresh') return only(v, ['idempotencyKey', 'updatedAt', 'operation']) ? { ...target, operation: v.operation } : undefined;
  return v.operation === 'edit' && only(v, ['idempotencyKey', 'updatedAt', 'operation', 'date', 'mealLabel', 'time', 'quantity']) && isNutritionDate(v.date) && label(v.mealLabel) && time(v.time)
    && planQuantity(v.quantity) ? { ...target, operation: 'edit', date: v.date, mealLabel: v.mealLabel, time: v.time, quantity: v.quantity } : undefined;
}
export function parsePlanEatIntent(id: unknown, v: unknown): PlanEatIntent | undefined {
  return mealUuid(id) && record(v) && only(v, ['idempotencyKey', 'updatedAt', 'quantity', 'mealLabel', 'time']) && key(v.idempotencyKey) && mealVersion(v.updatedAt) && planQuantity(v.quantity)
    && label(v.mealLabel) && time(v.time) ? { idempotencyKey: v.idempotencyKey, id: id.toLowerCase(), updatedAt: v.updatedAt, quantity: v.quantity, mealLabel: v.mealLabel, time: v.time } : undefined;
}
export function parsePlanUndoIntent(operationId: unknown, v: unknown): PlanUndoIntent | undefined {
  return mealUuid(operationId) && record(v) && only(v, ['idempotencyKey']) && key(v.idempotencyKey) ? { idempotencyKey: v.idempotencyKey, operationId: operationId.toLowerCase() } : undefined;
}

export function parsePlannedDay(v: unknown): PlannedDay | undefined {
  if (!record(v) || !isNutritionDate(v.date) || !isNutritionDate(v.today) || !Array.isArray(v.meals)) return undefined;
  const meals: PlannedMeal[] = [];
  for (const m of v.meals) {
    if (!record(m) || !record(m.base) || !mealUuid(m.id) || !mealVersion(m.updatedAt) || !label(m.mealLabel) || !time(m.time) || !text(m.title) || !text(m.description) || !text(m.unit)
      || !planQuantity(m.quantity) || !planQuantity(m.base.quantity) || ![null, 'catalog', 'label', 'estimated', 'historical'].includes(m.precision as string | null)
      || ![null, 'same', 'changed', 'missing'].includes(m.source as string | null) || ![m, m.base].every(n => amount(n.calories) && macro(n.proteinG) && macro(n.carbsG) && macro(n.fatG))) return undefined;
    const values = (n: Record<string, unknown>) => ({ calories: n.calories as number, proteinG: n.proteinG as number | null, carbsG: n.carbsG as number | null, fatG: n.fatG as number | null });
    meals.push({ ...values(m), id: m.id, updatedAt: m.updatedAt, mealLabel: m.mealLabel, time: m.time, title: m.title, description: m.description, quantity: m.quantity, unit: m.unit,
      precision: m.precision as PlannedMeal['precision'], base: { ...values(m.base), quantity: m.base.quantity }, source: m.source as PlannedMeal['source'] });
  }
  return new Set(meals.map(m => m.id)).size === meals.length ? { date: v.date, today: v.today, meals } : undefined;
}
const conflict = (v: Record<string, unknown>): PlanConflict | undefined =>
  PLAN_ERRORS.includes(v.error as PlanConflict['error']) && typeof v.message === 'string' ? { error: v.error as PlanConflict['error'], message: v.message } : undefined;
const version = (v: unknown): v is { id: string; updatedAt: string } => record(v) && mealUuid(v.id) && mealVersion(v.updatedAt);

export function parsePlanCreateResponse(v: unknown): PlanCreateReceipt | PlanConflict | undefined {
  if (!record(v)) return undefined;
  if (v.status !== 'planned') return conflict(v);
  return mealUuid(v.operationId) && isNutritionDate(v.date) && Array.isArray(v.meals) && v.meals.length > 0 && v.meals.every(version)
    ? { status: 'planned', operationId: v.operationId, date: v.date, meals: v.meals.map(m => ({ id: m.id, updatedAt: m.updatedAt })) } : undefined;
}
export function parsePlanChangeResponse(v: unknown): PlanChangeReceipt | PlanConflict | undefined {
  if (!record(v)) return undefined;
  if (v.status !== 'saved' && v.status !== 'removed') return conflict(v);
  if (!mealUuid(v.id) || !isNutritionDate(v.date)) return undefined;
  if (v.status === 'removed') return { status: 'removed', id: v.id, date: v.date };
  return mealVersion(v.updatedAt) ? { status: 'saved', id: v.id, date: v.date, updatedAt: v.updatedAt } : undefined;
}
export function parsePlanEatResponse(v: unknown): PlanEatReceipt | PlanConflict | undefined {
  if (!record(v)) return undefined;
  if (v.status !== 'eaten') return conflict(v);
  return mealUuid(v.operationId) && isNutritionDate(v.date) && mealUuid(v.id) && version(v.meal)
    ? { status: 'eaten', operationId: v.operationId, date: v.date, id: v.id, meal: { id: v.meal.id, updatedAt: v.meal.updatedAt } } : undefined;
}
export function parsePlanUndoResponse(v: unknown): PlanUndoReceipt | PlanConflict | undefined {
  if (!record(v)) return undefined;
  if (v.status !== 'undone') return conflict(v);
  return mealUuid(v.operationId) && isNutritionDate(v.date) ? { status: 'undone', operationId: v.operationId, date: v.date } : undefined;
}
