import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const rpc = vi.fn();
vi.mock('./supabase', () => ({ authenticateMobileMutationAccessToken: vi.fn(async (token: string) => { if (token !== 'ok') throw new (await import('./auth')).MobileApiUnauthorizedError(); return { supabase: { rpc } }; }) }));
import { mealCopyResponse, mealCopyUndoResponse } from './nutrition-meal-copy-server';
import { parseMealCopyIntent, type MealCopyItem } from './nutrition-meal-copy-contract';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, at = '2026-12-20T12:00:00.123456+00:00';
const item = (n: number, patch: Partial<MealCopyItem> = {}): MealCopyItem => ({ id: id(n), updatedAt: at, mealLabel: 'lunch', time: null, ...patch });
const body = { idempotencyKey: 'k', sourceDate: '2026-12-20', meals: [item(1), item(2)] };
const request = (value: unknown, token = 'ok') => new Request('https://x.test', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(value) });
const copied = { status: 'copied', operationId: id(9), sourceDate: '2026-12-20', date: '2026-12-21', meals: [{ id: id(3), updatedAt: at }, { id: id(4), updatedAt: at }] };

describe('meal copy API', () => {
  beforeEach(() => { rpc.mockReset(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
  it('forwards one intent with the date of the route and returns what it created', async () => {
    rpc.mockResolvedValue({ data: [{ response_status: 201, response_body: copied, replayed: false }], error: null });
    const response = await mealCopyResponse(request(body), '2026-12-21');
    expect(response.status).toBe(201); expect(await response.json()).toEqual(copied);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('mobile_copy_meals', { p_intent: { ...body, date: '2026-12-21' } });
  });
  it('keeps the exact version of each meal: no rounding of microseconds', () => expect(parseMealCopyIntent('2026-12-21', body)?.meals[0].updatedAt).toBe(at));
  it.each([['no meals', { ...body, meals: [] }], ['repeated', { ...body, meals: [item(1), item(1)] }], ['too many', { ...body, meals: Array.from({ length: 51 }, (_, i) => item(i + 1)) }],
    ['bad time', { ...body, meals: [item(1, { time: '24:00' })] }], ['extra key', { ...body, userId: id(1) }], ['nutrients', { ...body, meals: [{ ...item(1), calories: 1 }] }]])('rejects %s before the database', async (_, value) => {
    expect((await mealCopyResponse(request(value), '2026-12-21')).status).toBe(400); expect(rpc).not.toHaveBeenCalled();
  });
  it('says why a future day is refused', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '22023', message: 'FUTURE_DATE' } });
    const response = await mealCopyResponse(request(body), '2999-01-01');
    expect(response.status).toBe(400); expect((await response.json()).message).toBe('No se puede copiar a un día futuro.');
  });
  it('passes conflicts through and never invents a success', async () => {
    rpc.mockResolvedValue({ data: [{ response_status: 409, response_body: { error: 'DAY_HAS_HISTORICAL_SUMMARY', message: 'x' } }], error: null });
    expect((await mealCopyResponse(request(body), '2026-12-21')).status).toBe(409);
    for (const bad of [{ data: [{ response_status: 201, response_body: { status: 'copied' } }], error: null }, { data: [{ response_status: 201, response_body: { error: 'NOT_FOUND', message: 'x' } }], error: null }, { data: null, error: { code: '55P03', message: 'x' } }]) {
      rpc.mockResolvedValue(bad); expect((await mealCopyResponse(request(body), '2026-12-21')).status).toBe(503);
    }
  });
  it('undo takes only the operation, and an anonymous request never reaches the database', async () => {
    rpc.mockResolvedValue({ data: [{ response_status: 200, response_body: { status: 'undone', operationId: id(9), date: '2026-12-21', removedMealIds: [id(3)] } }], error: null });
    expect((await mealCopyUndoResponse(request({ idempotencyKey: 'u' }), id(9))).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('mobile_undo_meal_copy', { p_intent: { idempotencyKey: 'u', operationId: id(9) } });
    rpc.mockClear();
    expect((await mealCopyUndoResponse(request({ idempotencyKey: 'u' }, 'no'), id(9))).status).toBe(401);
    expect((await mealCopyResponse(request(body, 'no'), '2026-12-21')).status).toBe(401);
    expect((await mealCopyUndoResponse(request({ idempotencyKey: 'u' }), 'x')).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
});
