import { describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import type { MobileNutritionDayResponse } from '@/api/nutrition-day';
import { nutritionFixture } from './day-fixture.test-helper';
import { DayWriteController, type DayWriteApi } from './day-write-controller';
import { DayWriteRepository } from './day-write-storage';
import { MealController, type MealApi } from './meal-controller';
import { MealIntentRepository } from './meal-storage';
import { QuickController, type QuickApi } from './quick-controller';
import { quickDate, quickOption, quickOptions, quickPreview, quickReceipt } from './quick-fixture.test-helper';
import { QuickIntentRepository } from './quick-storage';
import { apart, mealTicket, metricTicket, quickTicket, settled } from './save-tickets';

/** #1038: a write that goes on without its sheet, one family at a time. */
const DATE = '2026-10-02', MEAL = '41200000-0000-4000-8000-000000000003';
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
const down = { status: 'unavailable' as const, reason: 'network' as const, meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' as const } };
const refused = (code: string) => ({ status: 'conflict' as const, code, message: 'changed', meta: { ...meta, outcome: 'conflict' as const } });
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
function storage() {
  const map = new Map<string, string>(), order: string[] = [];
  return { map, order, port: { getItem: async (k: string) => map.get(k) ?? null, setItem: async (k: string, v: string) => { order.push('kept'); map.set(k, v); }, removeItem: async (k: string) => { map.delete(k); } } };
}
function hold<T>() { let answer!: (value: T) => void; const promise = new Promise<T>(resolve => { answer = resolve; }); return { promise, answer }; }

function meals() {
  const s = storage(), mutate = jest.fn<MealApi['mutate']>(), read = jest.fn<MealApi['read']>().mockImplementation(async d => ({ status: 'ok', data: nutritionFixture(d), meta }));
  const controller = new MealController({ mutate, read }, new MealIntentRepository(s.port, 'owner'), () => {});
  const saved = { status: 'ok' as const, data: { status: 'saved' as const, mealId: MEAL, sourceDate: DATE, destinationDate: DATE, updatedAt: `${DATE}T12:00:00Z` }, meta };
  const open = async () => { await controller.initialize(); controller.open(DATE); controller.change('title', 'MILANESA'); controller.change('calories', '640'); };
  return { ...s, controller, mutate, saved, open, ticket: () => mealTicket(controller, controller.getSnapshot()) };
}
describe('A mano', () => {
  it('leaves its sheet only after the intent is kept on this device, and names what it is saving', async () => {
    const f = meals(), held = hold<Awaited<ReturnType<MealApi['mutate']>>>(); await f.open();
    f.controller.subscribe(() => { if (f.controller.getSnapshot().background) f.order.push('left'); });
    f.mutate.mockImplementation(() => { f.order.push('sent'); return held.promise; });
    void f.controller.save(false, false, true); await settle();
    expect(f.order.filter((step, i, all) => all.indexOf(step) === i)).toEqual(['kept', 'left', 'sent']);
    expect(f.ticket()).toMatchObject({ id: 'meal', state: 'pending', title: 'Guardando comida…', detail: 'MILANESA · 640 kcal' });
    expect(apart(f.controller.getSnapshot())).toBe(true); expect(settled(f.controller.getSnapshot())).toBe(false);
    held.answer(f.saved); await settle();
    expect(f.ticket()).toBeNull(); expect(f.controller.getSnapshot()).toMatchObject({ phase: 'idle', background: false, editor: null, intent: null });
  });
  it('a store that cannot keep it leaves the sheet open and sends nothing', async () => {
    const f = meals(); await f.open(); f.port.setItem = async () => { throw new Error('full'); };
    await f.controller.save(false, false, true);
    expect(f.mutate).not.toHaveBeenCalled(); expect(f.controller.getSnapshot()).toMatchObject({ phase: 'blocked', background: false }); expect(f.ticket()).toBeNull();
  });
  it('an unknown result is never an error nor a success: it waits for «Comprobar», with the same intent', async () => {
    const f = meals(); await f.open(); f.mutate.mockResolvedValueOnce(down as never).mockResolvedValueOnce(f.saved);
    await f.controller.save(false, false, true);
    expect(f.ticket()).toMatchObject({ state: 'attention', title: 'No sabemos si se guardó', action: { label: 'Comprobar' } }); expect(apart(f.controller.getSnapshot())).toBe(false);
    f.controller.open(DATE); expect(f.controller.getSnapshot().editor?.draft.title).toBe('MILANESA');
    f.ticket()!.action!.onPress(); expect(f.ticket()).toMatchObject({ state: 'pending' }); await settle();
    expect(f.mutate.mock.calls[1]![0].idempotencyKey).toBe(f.mutate.mock.calls[0]![0].idempotencyKey); expect(f.controller.getSnapshot().phase).toBe('idle');
  });
  it('a possible duplicate asks from the capsule; going back opens the form with everything typed', async () => {
    const ask = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const f = meals(); await f.open(); f.mutate.mockResolvedValue(refused('POSSIBLE_DUPLICATE') as never);
    await f.controller.save(false, false, true);
    expect(f.ticket()).toMatchObject({ state: 'attention', title: 'Puede estar repetida' }); expect(ask).not.toHaveBeenCalled();
    f.ticket()!.action!.onPress(); expect(f.mutate).toHaveBeenCalledTimes(1);
    const [back, again] = ask.mock.calls[0]![2]!; expect(again!.text).toBe('Agregar igual');
    back!.onPress!(); expect(f.controller.getSnapshot()).toMatchObject({ background: false, phase: 'idle', editor: { draft: { title: 'MILANESA', calories: '640' } } });
    ask.mockRestore();
  });
});
describe('Rápido', () => {
  function quick() {
    const s = storage(), confirm = jest.fn<QuickApi['confirm']>();
    const controller = new QuickController({ options: async () => ({ status: 'ok', data: quickOptions(), meta }), preview: async x => ({ status: 'ok', data: quickPreview(x), meta }), confirm, read: async d => ({ status: 'ok', data: nutritionFixture(d), meta }) } as QuickApi,
      new QuickIntentRepository(s.port, 'owner'), () => {});
    const open = async () => { await controller.initialize(); controller.open(quickDate); controller.choose(quickOption()); await settle(); };
    return { controller, confirm, open, ticket: () => quickTicket(controller, controller.getSnapshot()) };
  }
  it('confirms without its sheet and does not open it again', async () => {
    const f = quick(); await f.open(); f.confirm.mockResolvedValue({ status: 'ok', data: quickReceipt, meta });
    const seen: boolean[] = []; f.controller.subscribe(() => { if (f.controller.getSnapshot().phase !== 'pending' || f.controller.getSnapshot().background) seen.push(f.controller.getSnapshot().open); });
    await f.controller.save('register', true); await settle();
    expect(seen).not.toContain(true); expect(f.controller.getSnapshot()).toMatchObject({ phase: 'idle', open: false, background: false });
  });
  it('a refusal keeps the quantities and holds the next one until it is reviewed', async () => {
    const f = quick(); await f.open(); f.confirm.mockResolvedValue(refused('QUICK_SOURCE_CHANGED') as never);
    await f.controller.save('register', true); const draft = f.controller.getSnapshot().draft;
    expect(f.ticket()).toMatchObject({ state: 'attention', title: 'Cambió en otro lado. No se guardó', action: { label: 'Revisar' } });
    f.controller.open(quickDate); expect(f.controller.getSnapshot().open).toBe(false);
    f.ticket()!.action!.onPress(); expect(f.controller.getSnapshot()).toMatchObject({ open: true, background: false }); expect(f.controller.getSnapshot().draft).toBe(draft); expect(f.confirm).toHaveBeenCalledTimes(1);
  });
});
describe('Métricas, shared by Inicio, Nutrición and Métricas', () => {
  function shared() {
    const s = storage(), mutate = jest.fn<DayWriteApi['mutate']>(), data: MobileNutritionDayResponse = nutritionFixture(DATE);
    const api: DayWriteApi = { mutate, read: async d => ({ status: 'ok', data: nutritionFixture(d), meta }) };
    const make = () => new DayWriteController(api, new DayWriteRepository(s.port, 'owner'), () => {});
    const id = data.activity.status === 'ok' ? data.activity.data.metrics[0]!.id : '';
    const type = (c: DayWriteController, value: string) => { c.open('metrics', data); c.changeMetric(id, 'value', value); };
    const saved = { status: 'ok' as const, data: { status: 'saved' as const, date: DATE, operation: 'metrics' as const }, meta };
    return { ...s, mutate, make, type, saved };
  }
  it('what one screen is still sending is not «uncertain» for the others', async () => {
    const f = shared(), home = f.make(), other = f.make(), held = hold<Awaited<ReturnType<DayWriteApi['mutate']>>>();
    await home.initialize(); f.type(home, '2,5'); f.mutate.mockReturnValueOnce(held.promise); void home.save(true); await settle();
    void other.initialize(); await settle(); expect(other.getSnapshot()).toMatchObject({ phase: 'loading', intent: null });
    held.answer(f.saved); await settle();
    expect(other.getSnapshot()).toMatchObject({ phase: 'idle', intent: null }); expect(home.getSnapshot().phase).toBe('idle');
  });
  it('a second save from another screen waits its turn: two writes, one after the other, never at once', async () => {
    const f = shared(), home = f.make(), other = f.make(), held = hold<Awaited<ReturnType<DayWriteApi['mutate']>>>();
    await home.initialize(); await other.initialize(); f.type(home, '2,5'); f.type(other, '3');
    f.mutate.mockReturnValueOnce(held.promise).mockResolvedValueOnce(f.saved); void home.save(true); await settle(); void other.save(true); await settle();
    expect(f.mutate).toHaveBeenCalledTimes(1); held.answer(f.saved); await settle(); await settle();
    expect(f.mutate).toHaveBeenCalledTimes(2); expect(other.getSnapshot().phase).toBe('idle');
  });
  it('an unknown result is found by the other screens once it is over; leaving the account frees them only when its request ends', async () => {
    const f = shared(), home = f.make(), other = f.make(), late = f.make();
    await home.initialize(); f.type(home, '2,5'); f.mutate.mockResolvedValueOnce(down as never); await home.save(true);
    expect(metricTicket(home, home.getSnapshot())).toMatchObject({ state: 'attention', action: { label: 'Comprobar' } });
    await other.initialize(); expect(other.getSnapshot()).toMatchObject({ phase: 'uncertain', background: false });
    const held = hold<Awaited<ReturnType<DayWriteApi['mutate']>>>(); f.mutate.mockReturnValueOnce(held.promise); void home.recover(); await settle(); void late.initialize(); await settle(); expect(late.getSnapshot().phase).toBe('loading');
    home.dispose(); await settle(); expect(late.getSnapshot().phase).toBe('loading');
    held.answer(down as never); await settle(); expect(late.getSnapshot().phase).toBe('uncertain');
  });
});
