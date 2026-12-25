import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const rpc = vi.fn();
vi.mock('./supabase', () => { const auth = vi.fn(async (token: string) => { if (token !== 'ok') throw new (await import('./auth')).MobileApiUnauthorizedError(); return { supabase: { rpc } }; });
  return { authenticateMobileAccessToken: auth, authenticateMobileMutationAccessToken: auth }; });
import { planChangeResponse, planCreateResponse, planEatResponse, plannedDayResponse, planUndoResponse } from './nutrition-plan-server';
import { parsePlanEatIntent, parsePlannedDay } from './nutrition-plan-contract';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, at = '2026-12-20T12:00:00.123456+00:00', date = '2026-12-26';
const request = (value?: unknown, token = 'ok') => new Request('https://x.test', { method: value === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, ...(value === undefined ? {} : { body: JSON.stringify(value) }) });
const selection = { source: { kind: 'saved', id: id(5), version: 'a'.repeat(64) }, quantities: null, mealLabel: 'lunch', time: '13:00' };
const planned = { id: id(1), updatedAt: at, mealLabel: 'lunch', time: null, title: 'POLLO', description: '200 G', quantity: 200, unit: 'g', precision: null, calories: 330, proteinG: 62.1, carbsG: null, fatG: 0,
  base: { quantity: 200, calories: 330, proteinG: 62.1, carbsG: null, fatG: 0 }, source: 'same' };
const eat = { idempotencyKey: 'k', updatedAt: at, quantity: 150, mealLabel: null, time: null };
const reply = (response_status: number, response_body: unknown) => rpc.mockResolvedValue({ data: [{ response_status, response_body, replayed: false }], error: null });

describe('day plan API', () => {
  beforeEach(() => { rpc.mockReset(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
  it('reads one day; an invalid answer is unavailable, never an empty plan', async () => {
    rpc.mockResolvedValue({ data: { date, today: '2026-12-25', meals: [planned] }, error: null });
    const response = await plannedDayResponse(request(), date);
    expect(response.status).toBe(200); expect((await response.json()).meals[0]).toEqual(planned);
    expect(rpc).toHaveBeenCalledWith('mobile_read_planned_meals', { p_date: date }, { get: true });
    for (const bad of [{ data: null, error: { code: '42883' } }, { data: { date: '2026-12-27', today: '2026-12-25', meals: [] }, error: null }, { data: { date, today: '2026-12-25', meals: [{ ...planned, calories: null }] }, error: null }]) {
      rpc.mockResolvedValue(bad); expect((await plannedDayResponse(request(), date)).status).toBe(503);
    }
    expect((await plannedDayResponse(request(), 'x')).status).toBe(400);
  });
  it('keeps missing nutrients missing, apart from zero', () => expect(parsePlannedDay({ date, today: date, meals: [planned] })?.meals[0]).toMatchObject({ carbsG: null, fatG: 0 }));
  it('forwards one option or a copy, with the date of the route', async () => {
    const receipt = { status: 'planned', operationId: id(9), date, meals: [{ id: id(1), updatedAt: at }] }; reply(201, receipt);
    const response = await planCreateResponse(request({ idempotencyKey: 'k', selection, copy: null }), date);
    expect(response.status).toBe(201); expect(await response.json()).toEqual(receipt);
    expect(rpc).toHaveBeenCalledWith('mobile_plan_meals', { p_intent: { idempotencyKey: 'k', date, selection, copy: null } });
    const copy = { sourceDate: '2026-12-20', meals: [{ id: id(2), updatedAt: at, mealLabel: null }] };
    expect((await planCreateResponse(request({ idempotencyKey: 'k', selection: null, copy }), date)).status).toBe(201);
  });
  it.each([['both', { selection, copy: { sourceDate: date, meals: [{ id: id(2), updatedAt: at, mealLabel: null }] } }], ['neither', { selection: null, copy: null }], ['a library write', { selection: { ...selection, source: { kind: 'plate', title: 'X', saveToLibrary: true }, quantities: [{ itemId: id(1), quantity: 1, version: 'a'.repeat(64) }] }, copy: null }],
    ['its own nutrients', { selection: { ...selection, calories: 1 }, copy: null }], ['a user', { selection, copy: null, userId: id(1) }]])('rejects %s before the database', async (_, value) => {
    expect((await planCreateResponse(request({ idempotencyKey: 'k', ...value }), date)).status).toBe(400); expect(rpc).not.toHaveBeenCalled();
  });
  it('edits with every field, removes and refreshes with none', async () => {
    reply(200, { status: 'saved', id: id(1), date, updatedAt: at });
    const edit = { idempotencyKey: 'k', updatedAt: at, operation: 'edit', date, mealLabel: null, time: null, quantity: 1.5 };
    expect((await planChangeResponse(request(edit), id(1))).status).toBe(200); expect(rpc).toHaveBeenCalledWith('mobile_change_planned_meal', { p_intent: { ...edit, id: id(1) } });
    expect((await planChangeResponse(request({ idempotencyKey: 'k', updatedAt: at, operation: 'refresh' }), id(1))).status).toBe(200);
    for (const bad of [{ ...edit, quantity: 0 }, { ...edit, quantity: 1.2345 }, { ...edit, operation: 'remove' }, { idempotencyKey: 'k', updatedAt: at, operation: 'edit' }]) expect((await planChangeResponse(request(bad), id(1))).status).toBe(400);
  });
  it('«Lo comí» needs the quantity and the time decision, and keeps the exact version', async () => {
    expect(parsePlanEatIntent(id(1), eat)?.updatedAt).toBe(at);
    expect(parsePlanEatIntent(id(1), { idempotencyKey: 'k', updatedAt: at, quantity: 150, mealLabel: null })).toBeUndefined();
    reply(201, { status: 'eaten', operationId: id(9), date, id: id(1), meal: { id: id(3), updatedAt: at } }); expect((await planEatResponse(request(eat), id(1))).status).toBe(201);
    reply(201, { status: 'eaten', operationId: id(9), date, id: id(1) }); expect((await planEatResponse(request(eat), id(1))).status).toBe(503);
    reply(409, { error: 'PLAN_ALREADY_EATEN', message: 'x' }); expect((await planEatResponse(request(eat), id(1))).status).toBe(409);
    rpc.mockResolvedValue({ data: null, error: { code: '22023', message: 'FUTURE_DATE' } }); const future = await planEatResponse(request(eat), id(1));
    expect(future.status).toBe(400); expect((await future.json()).message).toBe('Todavía no llegó ese día.');
  });
  it('an anonymous request never reaches the database', async () => {
    const answers = [await plannedDayResponse(request(undefined, 'no'), date), await planCreateResponse(request({}, 'no'), date), await planChangeResponse(request({}, 'no'), id(1)), await planEatResponse(request(eat, 'no'), id(1)), await planUndoResponse(request({ idempotencyKey: 'u' }, 'no'), id(9))];
    expect(answers.map(a => a.status)).toEqual([401, 401, 401, 401, 401]); expect(rpc).not.toHaveBeenCalled();
    reply(200, { status: 'undone', operationId: id(9), date }); expect((await planUndoResponse(request({ idempotencyKey: 'u' }), id(9))).status).toBe(200);
  });
});
