import 'server-only';
import { NextResponse } from 'next/server';
import { MobileApiUnauthorizedError, MobileApiValidationError, mobileBearerToken } from './auth';
import { mobileApiResponseHeaders, readMobileJson } from './http';
import { parseMealCopyIntent, parseMealCopyResponse, parseMealCopyUndoIntent, parseMealCopyUndoResponse } from './nutrition-meal-copy-contract';
import { authenticateMobileMutationAccessToken } from './supabase';

const INVALID = ['22023', '22007', '22008', '22P02', '22003'];
const invalid = (reason?: string) => new MobileApiValidationError(reason === 'FUTURE_DATE' ? 'No se puede copiar a un día futuro.' : 'Revisá las comidas que querés copiar.');

/** The RPC decides and keeps the receipt; this only forwards it. A replayed receipt is the same answer. */
async function respond(request: Request, rpc: 'mobile_copy_meals' | 'mobile_undo_meal_copy', intentOf: (payload: unknown) => object | undefined, parse: (body: unknown) => object | undefined) {
  let status = 503;
  let body: unknown = { error: 'DATA_UNAVAILABLE' };
  try {
    const context = await authenticateMobileMutationAccessToken(mobileBearerToken(request.headers.get('authorization')));
    const intent = intentOf(await readMobileJson(request));
    if (!intent) throw invalid();
    const { data, error } = await context.supabase.rpc(rpc, { p_intent: intent });
    if (error?.code === 'PT401') throw new MobileApiUnauthorizedError();
    if (error) throw INVALID.includes(error.code) ? invalid(error.message) : new Error('Meal copy unavailable');
    const receipt = Array.isArray(data) && data.length === 1 ? data[0] : null;
    const parsed = parse(receipt?.response_body);
    if (!parsed || !([200, 201].includes(receipt.response_status) ? 'status' in parsed : [404, 409].includes(receipt.response_status) && 'error' in parsed)) throw new Error('Invalid meal copy receipt');
    status = receipt.response_status; body = parsed;
  } catch (error) {
    if (error instanceof MobileApiUnauthorizedError) { status = 401; body = { error: 'UNAUTHORIZED' }; }
    else if (error instanceof MobileApiValidationError) { status = 400; body = { error: 'VALIDATION_ERROR', message: error.message }; }
    else console.warn('[mobile.nutrition.copy] unavailable');
  }
  return NextResponse.json(body, { status, headers: mobileApiResponseHeaders(request) });
}
export const mealCopyResponse = (request: Request, date: string) => respond(request, 'mobile_copy_meals', v => parseMealCopyIntent(date, v), parseMealCopyResponse);
export const mealCopyUndoResponse = (request: Request, operationId: string) => respond(request, 'mobile_undo_meal_copy', v => parseMealCopyUndoIntent(operationId, v), parseMealCopyUndoResponse);
