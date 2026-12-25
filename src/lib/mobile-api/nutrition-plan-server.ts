import 'server-only';
import { NextResponse } from 'next/server';
import { MobileApiUnauthorizedError, MobileApiValidationError, mobileBearerToken } from './auth';
import { mobileApiResponseHeaders, readMobileJson } from './http';
import { parseNutritionDate } from './nutrition-day';
import { parsePlanChangeIntent, parsePlanChangeResponse, parsePlanCreateIntent, parsePlanCreateResponse, parsePlanEatIntent, parsePlanEatResponse, parsePlannedDay, parsePlanUndoIntent,
  parsePlanUndoResponse } from './nutrition-plan-contract';
import { authenticateMobileAccessToken, authenticateMobileMutationAccessToken, type MobileSupabaseAuthenticatedContext } from './supabase';

const INVALID = ['22023', '22007', '22008', '22P02', '22003', '23514'];
const MESSAGES: Record<string, string> = { DATE_OUT_OF_RANGE: 'Se puede prever de hoy a siete días.', FUTURE_DATE: 'Todavía no llegó ese día.', INVALID_QUANTITY: 'Revisá la cantidad.' };
const invalid = (reason?: string) => new MobileApiValidationError(MESSAGES[reason ?? ''] ?? 'Revisá lo que querés prever.');

async function answer(request: Request, authenticate: typeof authenticateMobileAccessToken, run: (context: MobileSupabaseAuthenticatedContext) => Promise<{ status: number; body: unknown }>) {
  let status = 503;
  let body: unknown = { error: 'DATA_UNAVAILABLE' };
  try {
    ({ status, body } = await run(await authenticate(mobileBearerToken(request.headers.get('authorization')))));
  } catch (error) {
    if (error instanceof MobileApiUnauthorizedError) { status = 401; body = { error: 'UNAUTHORIZED' }; }
    else if (error instanceof MobileApiValidationError) { status = 400; body = { error: 'VALIDATION_ERROR', message: error.message }; }
    else console.warn('[mobile.nutrition.plan] unavailable');
  }
  return NextResponse.json(body, { status, headers: mobileApiResponseHeaders(request) });
}
/** What is planned and not eaten yet. Its own read: the day's meals never carry it. */
export const plannedDayResponse = (request: Request, date: string) => answer(request, authenticateMobileAccessToken, async context => {
  const requested = parseNutritionDate(date);
  const { data, error } = await context.supabase.rpc('mobile_read_planned_meals', { p_date: requested }, { get: true });
  if (error?.code === 'PT401') throw new MobileApiUnauthorizedError();
  const body = error ? undefined : parsePlannedDay(data);
  if (!body || body.date !== requested) throw new Error('Plan unavailable');
  return { status: 200, body };
});
/** The RPC decides and keeps the receipt; this only forwards it. A replayed receipt is the same answer. */
const mutate = (request: Request, rpc: string, intentOf: (payload: unknown) => object | undefined, parse: (body: unknown) => object | undefined) =>
  answer(request, authenticateMobileMutationAccessToken, async context => {
    const intent = intentOf(await readMobileJson(request));
    if (!intent) throw invalid();
    const { data, error } = await context.supabase.rpc(rpc, { p_intent: intent });
    if (error?.code === 'PT401') throw new MobileApiUnauthorizedError();
    if (error) throw INVALID.includes(error.code) ? invalid(error.message) : new Error('Plan unavailable');
    const receipt = Array.isArray(data) && data.length === 1 ? data[0] : null;
    const body = parse(receipt?.response_body);
    if (!body || !([200, 201].includes(receipt.response_status) ? 'status' in body : [404, 409].includes(receipt.response_status) && 'error' in body)) throw new Error('Invalid plan receipt');
    return { status: receipt.response_status, body };
  });
export const planCreateResponse = (request: Request, date: string) => mutate(request, 'mobile_plan_meals', v => parsePlanCreateIntent(date, v), parsePlanCreateResponse);
export const planChangeResponse = (request: Request, id: string) => mutate(request, 'mobile_change_planned_meal', v => parsePlanChangeIntent(id, v), parsePlanChangeResponse);
export const planEatResponse = (request: Request, id: string) => mutate(request, 'mobile_eat_planned_meal', v => parsePlanEatIntent(id, v), parsePlanEatResponse);
export const planUndoResponse = (request: Request, operationId: string) => mutate(request, 'mobile_undo_planned_meals', v => parsePlanUndoIntent(operationId, v), parsePlanUndoResponse);
