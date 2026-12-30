import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const rpc = vi.fn();
vi.mock('./supabase', () => ({ authenticateMobileMutationAccessToken: vi.fn(async (token: string) => { if (token !== 'ok') throw new (await import('./auth')).MobileApiUnauthorizedError(); return { supabase: { rpc } }; }) }));
import { nutritionRecipeResponse } from './nutrition-saved-server';
import { parseRecipeIntent, parseSavedIntent } from './nutrition-saved-contract';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, at = '2026-12-20T12:00:00.123456+00:00';
const meal = (n: number) => ({ id: id(n), updatedAt: at });
const body = { idempotencyKey: 'recipe:1', name: 'Merienda', meals: [meal(1), meal(2)] };
const request = (value: unknown, token = 'ok') => new Request('https://x.test', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(value) });
const receipt = { status: 'confirmed', operation: 'create', id: id(9), version: 'a'.repeat(64), updatedAt: at };

describe('N7 · recipe from registered meals', () => {
  beforeEach(() => { rpc.mockReset(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
  it('forwards only the name and the chosen meals, and returns the receipt', async () => {
    rpc.mockResolvedValue({ data: [{ response_status: 201, response_body: receipt, replayed: false }], error: null });
    const response = await nutritionRecipeResponse(request(body));
    expect(response.status).toBe(201); expect(await response.json()).toEqual(receipt);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('mobile_create_recipe_from_meals', { p_intent: body });
  });
  it('keeps the exact version of each meal and tidies the name', () => {
    expect(parseRecipeIntent({ ...body, name: '  merienda   larga ' })).toEqual({ ...body, name: 'merienda larga' });
    expect(parseRecipeIntent(body)?.meals[0]!.updatedAt).toBe(at);
  });
  it.each([['one meal', { ...body, meals: [meal(1)] }], ['too many', { ...body, meals: Array.from({ length: 51 }, (_, i) => meal(i + 1)) }], ['repeated', { ...body, meals: [meal(1), meal(1)] }],
    ['no name', { ...body, name: '  ' }], ['long name', { ...body, name: 'a'.repeat(121) }], ['another account', { ...body, userId: id(1) }], ['nutrients', { ...body, meals: [{ ...meal(1), calories: 1 }, meal(2)] }]])('rejects %s before the database', async (_name, value) => {
    expect((await nutritionRecipeResponse(request(value))).status).toBe(400); expect(rpc).not.toHaveBeenCalled();
  });
  it('passes definite refusals through and never invents a success', async () => {
    for (const [status, error] of [[409, 'SAVED_NAME_EXISTS'], [409, 'MEALS_CHANGED'], [409, 'MEAL_WITHOUT_CALORIES'], [404, 'NOT_FOUND']] as const) {
      rpc.mockResolvedValue({ data: [{ response_status: status, response_body: { error, message: 'x' } }], error: null });
      const response = await nutritionRecipeResponse(request(body));
      expect([response.status, (await response.json()).error]).toEqual([status, error]);
    }
    for (const bad of [{ data: [{ response_status: 201, response_body: { status: 'confirmed' } }], error: null }, { data: [{ response_status: 201, response_body: { ...receipt, operation: 'update' } }], error: null },
      { data: [{ response_status: 409, response_body: receipt }], error: null }, { data: [], error: null }, { data: null, error: { code: '42883', message: 'no function' } }]) {
      rpc.mockResolvedValue(bad); expect((await nutritionRecipeResponse(request(body))).status).toBe(503);
    }
  });
  it('an anonymous request never reaches the database, and the older saved-meal contract is untouched', async () => {
    expect((await nutritionRecipeResponse(request(body, 'no'))).status).toBe(401); expect(rpc).not.toHaveBeenCalled();
    const create = { operation: 'create', id: null, expectedVersion: null, idempotencyKey: 'k', fields: { name: 'x', description: null, templateType: 'composite', calories: null, proteinG: null, carbsG: null, fatG: null, items: [{ kind: 'snapshot', id: id(1), quantity: 1 }] } };
    expect(parseSavedIntent(create)).toBeUndefined();
  });
});
