import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { MobileApiClient } from '@/api/client';
import { changePlanned, createPlan, eatPlanned, fetchPlannedMeals, undoPlan, type PlannedMeal } from '@/api/nutrition-plan';
import { inputNutritionDate, loadableDay, nutritionToday, shiftNutritionDate } from './day-format';
import { nutritionFixture } from './day-fixture.test-helper';
import { MealController } from './meal-controller';
import { mealDraft } from './meal-form-model';
import { PlanController, type PlanApi } from './plan-controller';
import { dayGroups, eatable, parsePlanQuantity, plannable, plannedValues, planRange, withPlanned } from './plan-model';
import { PlanRepository } from './plan-storage';
import { PlateController } from './plate-controller';

const id = (n: number) => `96100000-0000-4000-8000-${String(n).padStart(12, '0')}`, TODAY = '2026-10-02', V = '2026-10-01T12:00:00.000001Z';
const base = { calories: 200, proteinG: 10.5, carbsG: null, fatG: 3 };
const planned = (n: number, patch: Partial<PlannedMeal> = {}): PlannedMeal => ({ id: id(n), updatedAt: V, mealLabel: 'dinner', time: null, title: `Prevista ${n}`, description: null, quantity: 100, unit: 'g', precision: 'label', ...base, base: { ...base, quantity: 100 }, source: 'same', ...patch });
const eaten = (patch = {}) => { const day = nutritionFixture(TODAY).nutrition; if (day.status !== 'ok' || day.data.dayState !== 'recorded') throw new Error('fixture'); return { ...day.data.meals[0], ...patch }; };
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' } as const;
const offline = { status: 'unavailable', reason: 'network', meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' } } as const;
const port = () => { const rows = new Map<string, string>(); return { rows, getItem: async (k: string) => rows.get(k) ?? null, setItem: async (k: string, v: string) => { rows.set(k, v); }, removeItem: async (k: string) => { rows.delete(k); } }; };

describe('modelo', () => {
  it('scales from the frozen base and keeps what is missing missing', () => {
    expect(plannedValues(planned(1), 150)).toEqual({ calories: 300, proteinG: 15.75, carbsG: null, fatG: 4.5 });
    expect(['1,5', '0', '-1', '1,2345', 'x', '100'].map(parsePlanQuantity)).toEqual([1.5, null, null, null, null, 100]);
  });
  it('plans from today to seven days ahead and registers up to a week late', () => {
    expect(planRange('2026-12-28')).toEqual({ from: '2026-12-28', to: '2027-01-04' });
    expect(['2026-10-01', TODAY, '2026-10-09', '2026-10-10'].map(d => plannable(d, TODAY))).toEqual([false, true, true, false]);
    expect(['2026-09-24', '2026-09-25', TODAY, '2026-10-03'].map(d => eatable(d, TODAY))).toEqual([false, true, true, false]);
    expect([loadableDay('2026-10-03', TODAY), loadableDay('2026-10-01', TODAY)]).toEqual([TODAY, '2026-10-01']);
  });
  it('puts what is planned under what was eaten in its moment, by time, without touching the totals', () => {
    const lunch = eaten({ mealLabel: 'lunch' });
    const groups = dayGroups([lunch], [planned(1, { time: '22:00' }), planned(2, { time: '20:30' }), planned(3, { mealLabel: 'lunch' })]);
    expect(groups.map(g => [g.key, g.meals.length, g.planned.map(p => p.title)])).toEqual([['lunch', 1, ['Prevista 3']], ['dinner', 0, ['Prevista 2', 'Prevista 1']]]);
    const plain = eaten({ mealLabel: null, automaticMealLabel: null });
    expect(dayGroups([plain], [planned(1)]).map(g => g.label)).toEqual(['Cena', 'Sin momento']);
    expect(dayGroups([plain], []).map(g => g.label)).toEqual([null]);
    expect(withPlanned({ knownTotal: 500, missingCount: 1 }, [planned(1)])).toEqual({ calories: 700, partial: true });
  });
});

describe('controlador', () => {
  const setup = async (storage = port()) => {
    let key = 0;
    const api = { create: jest.fn<PlanApi['create']>(), change: jest.fn<PlanApi['change']>(), eat: jest.fn<PlanApi['eat']>(async i => ({ status: 'ok', meta, data: { status: 'eaten', operationId: id(9), date: TODAY, id: i.id, meal: { id: id(8), updatedAt: V } } })),
      undo: jest.fn<PlanApi['undo']>(async i => ({ status: 'ok', meta, data: { status: 'undone', operationId: i.operationId, date: TODAY } })) };
    const invalidate = jest.fn(), controller = new PlanController(api, new PlanRepository(storage, 'owner'), invalidate, () => `key-${++key}`);
    await controller.initialize(); return { api, controller, invalidate, storage };
  };
  it('two taps send one «Lo comí»; a lost answer is checked with the same key, also after reopening', async () => {
    const t = await setup(); t.api.eat.mockResolvedValueOnce(offline);
    const chosen = { quantity: 100, mealLabel: 'dinner' as const, time: '21:10' };
    await Promise.all([t.controller.eat(planned(1), chosen), t.controller.eat(planned(1), chosen)]);
    expect(t.api.eat).toHaveBeenCalledTimes(1); expect(t.controller.getSnapshot()).toMatchObject({ phase: 'uncertain' });
    const again = await setup(t.storage); expect(again.api.eat).not.toHaveBeenCalled();
    await again.controller.recover();
    expect(again.api.eat.mock.calls[0][0]).toEqual({ idempotencyKey: 'key-1', id: id(1), updatedAt: V, ...chosen });
    expect(again.controller.getSnapshot()).toEqual({ phase: 'idle', intent: null, message: null }); expect(again.storage.rows.size).toBe(0);
  });
  it('a refusal says nothing was done and re-reads', async () => {
    const t = await setup();
    t.api.eat.mockResolvedValue({ status: 'conflict', code: 'PLAN_ALREADY_EATEN', message: 'Ya la registraste como comida.', meta: { ...meta, outcome: 'conflict' } });
    await t.controller.eat(planned(1), { quantity: 1, mealLabel: null, time: null });
    expect(t.controller.getSnapshot().message).toBe('Ya la registraste como comida. No se registró nada.'); expect(t.invalidate).toHaveBeenCalledTimes(1);
  });
  it('keeps every kind of attempt on the device and blocks on one it cannot read', async () => {
    for (const run of [(c: PlanController) => c.create({ date: TODAY, selection: null, copy: { sourceDate: TODAY, meals: [{ id: id(1), updatedAt: V, mealLabel: null }] } }), (c: PlanController) => c.edit(planned(1), { date: TODAY, mealLabel: null, time: '20:00', quantity: 1.5 }),
      (c: PlanController) => c.remove(planned(1)), (c: PlanController) => c.refresh(planned(1)), (c: PlanController) => c.undo(id(9))]) {
      const t = await setup(); t.api.create.mockResolvedValue(offline); t.api.change.mockResolvedValue(offline); t.api.undo.mockResolvedValue(offline);
      await run(t.controller); const again = await setup(t.storage);
      expect(again.controller.getSnapshot()).toMatchObject({ phase: 'uncertain', intent: t.controller.getSnapshot().intent });
    }
    const broken = port(); broken.rows.set('ownlevel.nutrition.plan.v1.owner', '{"version":1,"kind":"eat","intent":{}}');
    expect((await setup(broken)).controller.getSnapshot().phase).toBe('blocked');
  });
});

describe('wire', () => {
  it('addresses each route and rejects an answer for something else', () => {
    const request = jest.fn(), read = jest.fn(), client = { request, read } as unknown as MobileApiClient, k = { idempotencyKey: 'k' };
    void fetchPlannedMeals(client, TODAY); void createPlan(client, { ...k, date: TODAY, selection: null, copy: { sourceDate: TODAY, meals: [{ id: id(1), updatedAt: V, mealLabel: null }] } });
    void changePlanned(client, { ...k, id: id(1), updatedAt: V, operation: 'remove' }); void eatPlanned(client, { ...k, id: id(1), updatedAt: V, quantity: 1, mealLabel: null, time: null }); void undoPlan(client, { ...k, operationId: id(9) });
    type Call = { path: string; body: unknown; parse: (v: unknown) => unknown };
    const day = read.mock.calls[0][0] as Call, [create, change, eat, undo] = request.mock.calls.map(([o]) => o as Call);
    expect([day, create, change, eat, undo].map(c => c.path.replace('/api/mobile/v1/nutrition/', ''))).toEqual([`days/${TODAY}/planned-meals`, `days/${TODAY}/planned-meals`, `planned-meals/${id(1)}`, `planned-meals/${id(1)}/eat`, `meal-plans/${id(9)}/undo`]);
    expect(change.body).toEqual({ ...k, updatedAt: V, operation: 'remove' });
    expect(day.parse({ date: TODAY, today: TODAY, meals: [planned(1)] })).toBeTruthy(); expect(day.parse({ date: '2026-10-01', today: TODAY, meals: [] })).toBeUndefined();
    expect(change.parse({ status: 'removed', id: id(1), date: TODAY })).toBeTruthy(); expect(change.parse({ status: 'saved', id: id(1), date: TODAY, updatedAt: V })).toBeUndefined();
    expect(eat.parse({ status: 'eaten', operationId: id(9), date: TODAY, id: id(2), meal: { id: id(3), updatedAt: V } })).toBeUndefined();
  });
});

describe('B4-4: nada real en un día futuro', () => {
  beforeEach(() => { jest.useFakeTimers({ now: new Date('2026-10-02T15:00:00Z') }); }); afterEach(() => { jest.useRealTimers(); });
  const memory = () => { let value: unknown = null; return { read: async () => value, write: async (v: unknown) => { value = v; }, clear: async () => { value = null; } } as never; };
  it('«A mano» opens, resumes and saves on today at the latest', async () => {
    const mutate = jest.fn(), controller = new MealController({ mutate, read: jest.fn() } as never, memory(), () => {}); await controller.initialize();
    const tomorrow = shiftNutritionDate(nutritionToday(), 1)!;
    controller.open(tomorrow); expect(controller.getSnapshot().editor?.sourceDate).toBe(TODAY); controller.close();
    controller.resume({ ...mealDraft(tomorrow), title: 'Guiso', calories: '300' }); expect(controller.getSnapshot().editor?.draft).toMatchObject({ date: inputNutritionDate(TODAY), title: 'Guiso' });
    controller.change('date', inputNutritionDate(tomorrow)); await controller.save();
    expect(mutate).not.toHaveBeenCalled(); expect(controller.getSnapshot().errors.date).toBe('Elegí hoy o un día pasado.');
  });
  it('«Plato» opens and moves to today at the latest', async () => {
    const down = async () => offline, controller = new PlateController({ foods: down, saved: down, preview: down, confirm: down, read: down } as never, memory(), () => {}); await controller.initialize();
    controller.open('2026-10-05'); expect(controller.getSnapshot().date).toBe(TODAY); controller.changeDate('2026-10-06'); expect(controller.getSnapshot()).toMatchObject({ date: TODAY, draft: { date: TODAY } });
  });
});
