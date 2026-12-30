import { describe, expect, it, jest } from '@jest/globals';
import { nutritionFixture } from './day-fixture.test-helper';
import { DayWriteController, type DayWriteApi } from './day-write-controller';
import { DayWriteRepository } from './day-write-storage';
import { MealController, type MealApi } from './meal-controller';
import { MealIntentRepository } from './meal-storage';

/** #1038: one write at a time per account, from before the kept intent is read until it is cleaned up. Every step that matters is
 * held by hand: no timers, and nothing passes because it happened to be fast. */
const DATE = '2026-10-02', meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
const saved = { status: 'ok' as const, data: { status: 'saved' as const, date: DATE, operation: 'metrics' as const }, meta };
const lost = { status: 'unavailable' as const, reason: 'network' as const, meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' as const } };
const refused = { status: 'conflict' as const, code: 'METRICS_CHANGED' as const, message: 'changed', meta: { ...meta, httpStatus: 409, outcome: 'conflict' as const } };
type Answer = Awaited<ReturnType<DayWriteApi['mutate']>>;
function gate<T = void>() { let open!: (value: T) => void; const wait = new Promise<T>(resolve => { open = resolve; }); return { wait, open }; }
/** Lets everything that is not held run to its end. */
const drain = async () => { for (let i = 0; i < 200; i++) await Promise.resolve(); };

function account() {
  const map = new Map<string, string>(), hooks: { read?: () => Promise<void>; remove?: () => Promise<void> } = {};
  const port = {
    getItem: async (k: string) => { const value = map.get(k) ?? null; await hooks.read?.(); return value; },
    setItem: async (k: string, v: string) => { map.set(k, v); },
    removeItem: async (k: string) => { await hooks.remove?.(); map.delete(k); },
  };
  const mutate = jest.fn<DayWriteApi['mutate']>().mockResolvedValue(saved);
  const read = jest.fn<DayWriteApi['read']>().mockImplementation(async d => ({ status: 'ok', data: nutritionFixture(d), meta }));
  let n = 0;
  const make = (owner = 'owner') => new DayWriteController({ mutate, read }, new DayWriteRepository(port, owner), () => {}, () => `k:${++n}`);
  const day = nutritionFixture(DATE), id = day.activity.status === 'ok' ? day.activity.data.metrics[0]!.id : '';
  const type = (c: DayWriteController, value: string) => { c.open('metrics', day); c.changeMetric(id, 'value', value); };
  const typed = (c: DayWriteController) => c.getSnapshot().draft?.metrics[id]?.value;
  const values = () => mutate.mock.calls.map(([intent]) => intent.operation === 'metrics' ? intent.changes[0]!.value : null);
  const keys = () => mutate.mock.calls.map(([intent]) => intent.idempotencyKey);
  const kept = () => [...map.values()].map(raw => (JSON.parse(raw) as { intent: { idempotencyKey: string } }).intent.idempotencyKey);
  const uncertain = async (c: DayWriteController, value: string) => { await c.initialize(); type(c, value); mutate.mockResolvedValueOnce(lost); await c.save(true); };
  return { map, hooks, port, mutate, read, make, type, typed, values, keys, kept, uncertain };
}

describe('two saves at once', () => {
  it('only one reads, keeps and sends; the other starts when the first is cleaned up', async () => {
    const f = account(), home = f.make(), day = f.make(); await home.initialize(); await day.initialize(); f.type(home, '1'); f.type(day, '2');
    // Both are asked before either has read the device: the window the previous version left open.
    const reading = gate(); let reads = 0; f.hooks.read = () => { reads++; return reads === 1 ? reading.wait : Promise.resolve(); };
    const answer = gate<Answer>(), cleaning = gate(); f.mutate.mockReturnValueOnce(answer.wait); f.hooks.remove = () => cleaning.wait;
    const both = [home.save(true), day.save(true)]; await drain();
    expect(reads).toBe(1); expect(f.mutate).not.toHaveBeenCalled();
    reading.open(); await drain(); expect(f.values()).toEqual([1]); expect(f.kept()).toEqual(['k:1']);
    answer.open(saved); await drain(); expect(f.values()).toEqual([1]);
    f.hooks.remove = undefined; cleaning.open(); await Promise.all(both);
    expect(f.values()).toEqual([1, 2]); expect(f.map.size).toBe(0);
    for (const c of [home, day]) expect(c.getSnapshot()).toMatchObject({ phase: 'idle', intent: null, draft: null });
  });
});

describe('two recoveries at once', () => {
  it('the second reads again after waiting: the settled intent is not sent twice', async () => {
    const f = account(), home = f.make(), day = f.make(); await f.uncertain(home, '1'); await day.initialize();
    const answer = gate<Answer>(); f.mutate.mockReturnValueOnce(answer.wait);
    const both = [home.recover(), day.recover()]; await drain(); expect(f.mutate).toHaveBeenCalledTimes(2);
    answer.open(saved); await Promise.all(both);
    expect(f.keys()).toEqual(['k:1', 'k:1']); expect(f.map.size).toBe(0);
    for (const c of [home, day]) expect(c.getSnapshot()).toMatchObject({ phase: 'idle', intent: null, draft: null });
  });
  it('a receipt left by the first is used by the second: it reads the day and sends nothing', async () => {
    const f = account(), home = f.make(), day = f.make(); await f.uncertain(home, '1'); await day.initialize();
    f.read.mockResolvedValueOnce(lost); await Promise.all([home.recover(), day.recover()]); await drain();
    expect(f.mutate).toHaveBeenCalledTimes(2); expect(f.read).toHaveBeenCalledTimes(2); expect(f.map.size).toBe(0);
    for (const c of [home, day]) expect(c.getSnapshot()).toMatchObject({ phase: 'idle', intent: null });
  });
  it('an intent settled from another screen is let go without sending; a different one is shown, not sent', async () => {
    const f = account(), home = f.make(), day = f.make(); await f.uncertain(home, '1'); await day.initialize();
    // Settled behind their back, without the notice the controllers give each other.
    const [key, raw] = [...f.map][0]!; f.map.clear(); await day.recover();
    expect(f.mutate).toHaveBeenCalledTimes(1); expect(day.getSnapshot()).toMatchObject({ phase: 'idle', intent: null, draft: null });
    const other = JSON.parse(raw) as { intent: { idempotencyKey: string } }; other.intent.idempotencyKey = 'other'; f.map.set(key, JSON.stringify(other));
    await home.recover(); expect(f.mutate).toHaveBeenCalledTimes(1);
    expect(home.getSnapshot()).toMatchObject({ phase: 'uncertain', intent: { intent: { idempotencyKey: 'other' } } });
  });
});

describe('a second draft while the first is unresolved', () => {
  async function second() {
    const f = account(), home = f.make(), day = f.make(); await home.initialize(); await day.initialize(); f.type(home, '1'); f.type(day, '2');
    const answer = gate<Answer>(); f.mutate.mockReturnValueOnce(answer.wait); const both = [home.save(true), day.save(true)];
    await drain(); answer.open(lost); await Promise.all(both); await drain();
    return { ...f, home, day };
  }
  it('stays as typed, neither sent nor written over the first', async () => {
    const f = await second();
    expect(f.values()).toEqual([1]); expect(f.kept()).toEqual(['k:1']); expect(f.typed(f.day)).toBe('2');
    expect(f.day.getSnapshot()).toMatchObject({ phase: 'uncertain', waiting: true, background: false, intent: { intent: { idempotencyKey: 'k:1' } } });
  });
  it('comes back to be saved by hand once the first is confirmed, and then goes with its own key', async () => {
    const f = await second(); await f.day.recover();
    expect(f.keys()).toEqual(['k:1', 'k:1']); expect(f.typed(f.day)).toBe('2');
    expect(f.day.getSnapshot()).toMatchObject({ phase: 'idle', waiting: false, intent: null }); expect(f.day.getSnapshot().message).toMatch(/ya se guardó/);
    await f.day.save(true); expect(f.values()).toEqual([1, 1, 2]); expect(f.keys()[2]).not.toBe('k:1'); expect(f.day.getSnapshot().draft).toBeNull();
  });
  it('survives a refusal, another unknown result and being settled from the other screen', async () => {
    const f = await second(); f.mutate.mockResolvedValueOnce(lost); await f.day.recover();
    expect(f.day.getSnapshot()).toMatchObject({ phase: 'uncertain', waiting: true }); expect(f.typed(f.day)).toBe('2');
    f.mutate.mockResolvedValueOnce(refused); await f.day.recover();
    expect(f.day.getSnapshot()).toMatchObject({ phase: 'idle', waiting: false, intent: null }); expect(f.day.getSnapshot().message).toMatch(/No se guardó el registro anterior/); expect(f.typed(f.day)).toBe('2');
    const g = await second(); await g.home.recover(); await drain();
    expect(g.day.getSnapshot()).toMatchObject({ phase: 'idle', waiting: false, intent: null }); expect(g.typed(g.day)).toBe('2');
  });
  it('an open draft is kept when entering the screen finds an unresolved record; leaving the sheet drops only the draft', async () => {
    const f = account(), home = f.make(), day = f.make(); await day.initialize(); f.type(day, '2'); await f.uncertain(home, '1');
    await day.resync(); expect(f.typed(day)).toBe('2'); expect(day.getSnapshot().waiting).toBe(true);
    day.close(); expect(day.getSnapshot()).toMatchObject({ phase: 'uncertain', waiting: false, draft: null }); expect(f.kept()).toEqual(['k:1']);
  });
});

describe('leaving in the middle of a write', () => {
  it('unmounting does not free the turn: the next screen waits for the request to end, and finds the kept intent', async () => {
    const f = account(), home = f.make(), day = f.make(); await home.initialize(); await day.initialize(); f.type(home, '1'); f.type(day, '2');
    const answer = gate<Answer>(); f.mutate.mockReturnValueOnce(answer.wait); const first = home.save(true); await drain();
    home.dispose(); const next = day.save(true), late = f.make(), entering = late.initialize(); await drain();
    expect(f.values()).toEqual([1]); expect(day.getSnapshot().phase).toBe('pending'); expect(late.getSnapshot().phase).toBe('loading');
    answer.open(lost); await Promise.all([first, next, entering]);
    expect(f.values()).toEqual([1]); expect(f.kept()).toEqual(['k:1']); expect(f.typed(day)).toBe('2');
    expect(late.getSnapshot()).toMatchObject({ phase: 'uncertain', intent: { intent: { idempotencyKey: 'k:1' } } });
  });
  it('who leaves while waiting never writes nor sends, and does not hold the ones behind', async () => {
    const f = account(), home = f.make(), gone = f.make(), day = f.make();
    for (const c of [home, gone, day]) await c.initialize(); f.type(home, '1'); f.type(gone, '2'); f.type(day, '3');
    const answer = gate<Answer>(); f.mutate.mockReturnValueOnce(answer.wait); const all = [home.save(true), gone.save(true), day.save(true)]; await drain();
    gone.dispose(); answer.open(saved); await Promise.all(all); expect(f.values()).toEqual([1, 3]); expect(f.map.size).toBe(0);
  });
  it('another account writes at once, and coming back to the first still waits for its own', async () => {
    const f = account(), first = f.make('one'); await first.initialize(); f.type(first, '1');
    const answer = gate<Answer>(); f.mutate.mockReturnValueOnce(answer.wait); const leaving = first.save(true); await drain(); first.dispose();
    const other = f.make('two'); await other.initialize(); f.type(other, '2'); await other.save(true);
    expect(f.values()).toEqual([1, 2]); expect(f.kept()).toEqual(['k:1']); expect(other.getSnapshot().phase).toBe('idle');
    const back = f.make('one'), entering = back.initialize(); await drain(); expect(back.getSnapshot().phase).toBe('loading');
    answer.open(saved); await Promise.all([leaving, entering]);
    expect(back.getSnapshot()).toMatchObject({ phase: 'idle', intent: null }); expect(f.map.size).toBe(0);
  });
});

it('a meal and a metric do not wait for each other', async () => {
  const f = account(), metric = f.make(), held = gate<Answer>(), eaten = gate<Awaited<ReturnType<MealApi['mutate']>>>();
  const meal = new MealController({ mutate: () => eaten.wait, read: f.read }, new MealIntentRepository(f.port, 'owner'), () => {});
  await metric.initialize(); await meal.initialize(); f.type(metric, '1'); meal.open(DATE); meal.change('title', 'MILANESA'); meal.change('calories', '640');
  f.mutate.mockReturnValueOnce(held.wait); const writing = metric.save(true), eating = meal.save(false, false, true); await drain();
  expect(f.map.size).toBe(2); expect(metric.getSnapshot()).toMatchObject({ phase: 'pending', background: true }); expect(meal.getSnapshot()).toMatchObject({ phase: 'pending', background: true });
  eaten.open({ status: 'ok', data: { status: 'saved', mealId: '41200000-0000-4000-8000-000000000003', sourceDate: DATE, destinationDate: DATE, updatedAt: `${DATE}T12:00:00Z` }, meta }); await eating;
  expect(meal.getSnapshot().phase).toBe('idle'); expect(metric.getSnapshot().phase).toBe('pending');
  held.open(saved); await writing; expect(metric.getSnapshot().phase).toBe('idle'); expect(f.map.size).toBe(0);
});
