import type { MobileApiClient } from './client';
import { parseMealCopyResponse, parseMealCopyUndoResponse, type MealCopyIntent, type MealCopyUndoIntent } from '../../../../src/lib/mobile-api/nutrition-meal-copy-contract';
export { MEAL_COPY_LIMIT, parseMealCopyIntent, parseMealCopyUndoIntent } from '../../../../src/lib/mobile-api/nutrition-meal-copy-contract';
export type { MealCopyIntent, MealCopyItem, MealCopyReceipt, MealCopyUndoIntent, MealCopyUndoReceipt } from '../../../../src/lib/mobile-api/nutrition-meal-copy-contract';

/** All the meals or none, as one operation. A repeated key answers with the first receipt. */
export function copyMeals(client: MobileApiClient, { date, ...body }: MealCopyIntent, signal?: AbortSignal) {
  return client.request({ method: 'POST', path: `/api/mobile/v1/nutrition/days/${date}/meal-copies`, body, signal, parse: value => {
    const result = parseMealCopyResponse(value);
    return result && 'status' in result && result.date === date && result.sourceDate === body.sourceDate && result.meals.length === body.meals.length ? result : undefined;
  } });
}
export function undoMealCopy(client: MobileApiClient, { operationId, idempotencyKey }: MealCopyUndoIntent, signal?: AbortSignal) {
  return client.request({ method: 'POST', path: `/api/mobile/v1/nutrition/meal-copies/${operationId}/undo`, body: { idempotencyKey }, signal, parse: value => {
    const result = parseMealCopyUndoResponse(value);
    return result && 'status' in result && result.operationId === operationId ? result : undefined;
  } });
}
