import type { MobileApiClient } from './client';
import { parsePlanChangeResponse, parsePlanCreateResponse, parsePlanEatResponse, parsePlannedDay, parsePlanUndoResponse, type PlanChangeIntent, type PlanCreateIntent, type PlanEatIntent, type PlanUndoIntent } from '../../../../src/lib/mobile-api/nutrition-plan-contract';
export { PLAN_DAYS_AHEAD, parsePlanChangeIntent, parsePlanCreateIntent, parsePlanEatIntent, parsePlanUndoIntent, planQuantity } from '../../../../src/lib/mobile-api/nutrition-plan-contract';
export type { PlanChangeIntent, PlanChangeReceipt, PlanCreateIntent, PlanCreateReceipt, PlanEatIntent, PlanEatReceipt, PlannedDay, PlannedMeal, PlanSelection, PlanUndoIntent, PlanUndoReceipt } from '../../../../src/lib/mobile-api/nutrition-plan-contract';

const root = '/api/mobile/v1/nutrition';
/** What is planned for a day and was not eaten. Never part of the day's meals. */
export function fetchPlannedMeals(client: MobileApiClient, date: string, signal?: AbortSignal, background = false) {
  return client.read({ path: `${root}/days/${date}/planned-meals`, signal, ...(background ? { background: true } : {}),
    parse: value => { const day = parsePlannedDay(value); return day?.date === date ? day : undefined; } });
}
export function createPlan(client: MobileApiClient, { date, ...body }: PlanCreateIntent, signal?: AbortSignal) {
  return client.request({ method: 'POST', path: `${root}/days/${date}/planned-meals`, body, signal, parse: value => {
    const result = parsePlanCreateResponse(value);
    return result && 'status' in result && result.date === date && result.meals.length === (body.copy?.meals.length ?? 1) ? result : undefined;
  } });
}
export function changePlanned(client: MobileApiClient, { id, ...body }: PlanChangeIntent, signal?: AbortSignal) {
  return client.request({ method: 'POST', path: `${root}/planned-meals/${id}`, body, signal, parse: value => {
    const result = parsePlanChangeResponse(value);
    return result && 'status' in result && result.id === id && (result.status === 'removed') === (body.operation === 'remove') ? result : undefined;
  } });
}
/** The meal and the mark on what was planned, as one operation. A repeated key answers with the first receipt. */
export function eatPlanned(client: MobileApiClient, { id, ...body }: PlanEatIntent, signal?: AbortSignal) {
  return client.request({ method: 'POST', path: `${root}/planned-meals/${id}/eat`, body, signal, parse: value => {
    const result = parsePlanEatResponse(value);
    return result && 'status' in result && result.id === id ? result : undefined;
  } });
}
export function undoPlan(client: MobileApiClient, { operationId, ...body }: PlanUndoIntent, signal?: AbortSignal) {
  return client.request({ method: 'POST', path: `${root}/meal-plans/${operationId}/undo`, body, signal, parse: value => {
    const result = parsePlanUndoResponse(value);
    return result && 'status' in result && result.operationId === operationId ? result : undefined;
  } });
}
