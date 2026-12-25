import { describe, expect, it, jest } from '@jest/globals';
import type { NutritionDayMeal } from '@/api/nutrition-day';
import type { MobileApiClient } from '@/api/client';
import { copyMeals, parseMealCopyIntent, undoMealCopy, type MealCopyIntent } from '@/api/nutrition-meal-copy';
import { MealCopyController, type CopyApi } from './copy-controller';
import { copyable, copyIntent, copyPlan, shortDay } from './copy-model';
import { MealCopyRepository } from './copy-storage';

const id = (n: number) => `41100000-0000-4000-8000-00000000000${n}`;
const meal = (n: number, patch: Partial<NutritionDayMeal> = {}): NutritionDayMeal => ({ id: id(n), title: `Comida ${n}`, description: null, calories: 200, proteinG: 10, carbsG: null, fatG: 0,
  consumedAt: '2026-10-01T12:00:00Z', updatedAt: `2026-10-01T12:00:00.12345${n}Z`, timeKnown: true, entryKind: 'meal', sourceType: 'manual', precision: null, mealLabel: 'lunch', ...patch });
const TODAY = '2026-10-02', SOURCE = '2026-10-01';
const request = (meals: NutritionDayMeal[]) => ({ sourceDate: SOURCE, title: 'Copiar día', meals });

describe('what is copied', () => {
  it('leaves out imported summaries and meals without calories, and never turns a missing nutrient into 0', () => {
    const meals = [meal(1), meal(2, { proteinG: null }), meal(3, { calories: null }), meal(4, { calories: 0 }), meal(5, { entryKind: 'legacy_daily_summary' })];
    expect(copyable(meals).map(m => m.id)).toEqual([id(1), id(2)]);
    expect(copyPlan(request(meals))).toMatchObject({ withoutCalories: 2, tooMany: false,
      totals: { calories: { value: 400, missing: 0 }, proteinG: { value: 10, missing: 1 }, carbsG: { value: null, missing: 2 }, fatG: { value: 0, missing: 0 } } });
  });
  it('sends the moment shown and the exact version; today has no time, a past day takes one per moment or none', () => {
    const meals = [meal(1), meal(2, { mealLabel: null, automaticMealLabel: 'dinner' })], times = { lunch: '13:15' };
    expect(copyIntent(request(meals), TODAY, times, 'k', TODAY).meals.map(m => m.time)).toEqual([null, null]);
    const past = copyIntent(request(meals), '2026-09-30', times, 'k', TODAY);
    expect(past.meals).toEqual([{ id: id(1), updatedAt: meals[0].updatedAt, mealLabel: 'lunch', time: '13:15' }, { id: id(2), updatedAt: meals[1].updatedAt, mealLabel: 'dinner', time: null }]);
    const { date, ...body } = past;
    expect(parseMealCopyIntent(date, body)).toEqual(past);
    expect(shortDay(TODAY, TODAY)).toBe('hoy');
  });
});

const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
const intent: MealCopyIntent = { idempotencyKey: 'x', sourceDate: SOURCE, date: TODAY, meals: [{ id: id(1), updatedAt: meal(1).updatedAt, mealLabel: 'lunch', time: null }] };
const receipt = { status: 'copied' as const, operationId: id(9), sourceDate: SOURCE, date: TODAY, meals: [{ id: id(8), updatedAt: '2026-10-02T12:00:00.000001Z' }] };
const undone = { status: 'undone' as const, operationId: id(9), date: TODAY, removedMealIds: [id(8)] };
function port() {
  const rows = new Map<string, string>();
  return { rows, getItem: async (k: string) => rows.get(k) ?? null, setItem: async (k: string, v: string) => { rows.set(k, v); }, removeItem: async (k: string) => { rows.delete(k); } };
}
async function setup(storage = port()) {
  const api = { copy: jest.fn<CopyApi['copy']>(async () => ({ status: 'ok', data: receipt, meta })), undo: jest.fn<CopyApi['undo']>(async () => ({ status: 'ok', data: undone, meta })) };
  const invalidate = jest.fn(), confirmed = jest.fn(); let n = 0;
  const controller = new MealCopyController(api, new MealCopyRepository(storage, 'owner'), invalidate, () => `key-${++n}`);
  controller.subscribeConfirmed(confirmed); await controller.initialize();
  return { api, storage, controller, invalidate, confirmed, copy: () => controller.copy(idempotencyKey => ({ ...intent, idempotencyKey })) };
}
const offline = { status: 'unavailable' as const, reason: 'network' as const, meta: { ...meta, httpStatus: null, outcome: 'unavailable' as const } };

describe('one operation, never twice', () => {
  it('a repeated touch sends one copy; the attempt is stored before it is sent and dropped once confirmed', async () => {
    const t = await setup();
    t.api.copy.mockImplementation(async sent => { expect([...t.storage.rows.values()][0]).toContain(sent.idempotencyKey); return { status: 'ok', data: receipt, meta }; });
    await Promise.all([t.copy(), t.copy()]);
    expect(t.api.copy).toHaveBeenCalledTimes(1); expect(t.storage.rows.size).toBe(0);
    expect(t.confirmed).toHaveBeenCalledWith(receipt); expect(t.invalidate).toHaveBeenCalledTimes(1);
  });
  it('a lost answer keeps the key: even after reopening the app, checking repeats it and a new copy is not sent', async () => {
    const first = await setup(); first.api.copy.mockResolvedValue(offline); await first.copy();
    expect(first.controller.getSnapshot()).toMatchObject({ phase: 'uncertain' }); await first.copy();
    expect(first.api.copy).toHaveBeenCalledTimes(1);
    const again = await setup(first.storage);
    expect(again.controller.getSnapshot().phase).toBe('uncertain'); expect(again.api.copy).not.toHaveBeenCalled();
    await again.controller.recover();
    expect(again.api.copy.mock.calls[0][0].idempotencyKey).toBe('key-1'); expect(again.controller.getSnapshot()).toMatchObject({ phase: 'idle', intent: null });
  });
  it('a refusal says nothing was copied and leaves no attempt behind', async () => {
    const t = await setup();
    t.api.copy.mockResolvedValue({ status: 'conflict', code: 'DAY_HAS_HISTORICAL_SUMMARY', message: 'Ese día contiene un resumen histórico y no admite comidas detalladas.', meta: { ...meta, outcome: 'conflict' } });
    await t.copy();
    expect(t.controller.getSnapshot()).toEqual({ phase: 'idle', intent: null, message: 'Ese día contiene un resumen histórico y no admite comidas detalladas. No se copió nada.' });
    expect(t.storage.rows.size).toBe(0); expect(t.confirmed).not.toHaveBeenCalled();
  });
  it('undoes the group with its own key; a lost undo is checked the same way', async () => {
    const t = await setup(); await t.copy(); t.api.undo.mockResolvedValueOnce(offline);
    await t.controller.undo(receipt.operationId);
    expect(t.controller.getSnapshot()).toMatchObject({ phase: 'uncertain', message: 'No sabemos si se deshizo la copia. Comprobalo.' });
    await t.controller.recover();
    expect(t.api.undo.mock.calls.map(([i]) => i)).toEqual([{ operationId: id(9), idempotencyKey: 'key-2' }, { operationId: id(9), idempotencyKey: 'key-2' }]);
    expect(t.confirmed).toHaveBeenLastCalledWith(undone);
  });
  it('storage that cannot be read or written blocks before sending', async () => {
    const broken = port(); broken.rows.set('ownlevel.nutrition.meal-copy.v1.owner', '{"version":1}');
    const t = await setup(broken); expect(t.controller.getSnapshot().phase).toBe('blocked');
    await t.copy(); expect(t.api.copy).not.toHaveBeenCalled();
  });
});

describe('wire', () => {
  it('addresses the destination day, and rejects an answer for something else', async () => {
    const call = jest.fn(); const client = { request: call } as unknown as MobileApiClient;
    void copyMeals(client, intent); void undoMealCopy(client, { operationId: id(9), idempotencyKey: 'u' });
    const [copy, undo] = call.mock.calls.map(([o]) => o as { path: string; body: unknown; parse: (v: unknown) => unknown });
    expect(copy).toMatchObject({ method: 'POST', path: `/api/mobile/v1/nutrition/days/${TODAY}/meal-copies`, body: { idempotencyKey: 'x', sourceDate: SOURCE, meals: intent.meals } });
    expect(copy.parse(receipt)).toEqual(receipt); expect(copy.parse({ ...receipt, date: SOURCE })).toBeUndefined();
    expect(undo).toMatchObject({ path: `/api/mobile/v1/nutrition/meal-copies/${id(9)}/undo`, body: { idempotencyKey: 'u' } });
    expect(undo.parse(undone)).toEqual(undone); expect(undo.parse({ ...undone, operationId: id(1) })).toBeUndefined();
  });
});
