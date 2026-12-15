import { describe, expect, it, jest } from '@jest/globals';
import type { DayItem, SupplementDay, SupplementWriteReceipt } from '@/api/supplements-day';
import { DAY_REUSE_MS, SupplementController, type SupplementApi, type SupplementRequest } from './controller';
import { SupplementIntentRepository } from './storage';
import {
  DAY, catalog, dayOf, eventId, eventOf, failure, mealId, meta, occRevision, operationId, slotKey, supplement, supplementId,
} from './fixture.test-helper';

const settle = async () => { for (let n = 0; n < 30; n++) await Promise.resolve(); };
const registeredOf = (events = [eventOf()]): SupplementWriteReceipt => ({ operation: 'register', operationId, date: DAY, events });
const item: DayItem = { supplementId, kind: 'consume', slotKey, quantity: 2, unit: 'capsule', customUnitLabel: null, declaredTime: null, revision: occRevision };
const register: SupplementRequest = { operation: 'register', date: DAY, items: [item] };
const afterRegister = dayOf({
  supplements: [{ ...dayOf().supplements[0], occurrences: [{ ...dayOf().supplements[0].occurrences[0], state: 'registered', consumed: 2, remaining: 0, events: [eventOf()] }] }],
  summary: { scheduled: 1, resolved: 1, registered: 1, partialOpen: 0, skipped: 0, unregistered: 0, pendingContext: 0 },
});
const created = { mode: 'created', mealId, mealAvailable: true, mealChangedElsewhere: false, values: { foodQuantity: 3, foodUnit: 'g', calories: 12, proteinG: null, carbsG: null, fatG: null } } as const;
const deferred = <T,>() => { let resolve!: (v: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; };

function fixture(userId = 'owner') {
  const map = new Map<string, string>();
  const storage = { getItem: async (k: string) => map.get(k) ?? null, setItem: async (k: string, v: string) => { map.set(k, v); }, removeItem: async (k: string) => { map.delete(k); } };
  const api = {
    read: jest.fn<SupplementApi['read']>().mockResolvedValue({ status: 'ok', data: catalog, meta }),
    readDay: jest.fn<SupplementApi['readDay']>().mockResolvedValue({ status: 'ok', data: dayOf(), meta }),
    write: jest.fn<SupplementApi['write']>().mockResolvedValue({ status: 'ok', data: registeredOf(), meta }),
  };
  let n = 0, now = 1_000_000;
  const repository = new SupplementIntentRepository(storage, userId);
  const controller = new SupplementController(api, repository, () => `supplement:${++n}`, () => now);
  return { api, controller, repository, map, storage, advance: (ms: number) => { now += ms; } };
}
const ready = async (f = fixture()) => { await f.controller.initializeJournal(); await f.controller.loadDay(DAY); return f; };

describe('one shared reading per day', () => {
  it('the journal starts alone: no catalogue and no day are read until a surface asks', async () => {
    const f = fixture();
    await f.controller.initializeJournal();
    expect(f.api.read).not.toHaveBeenCalled();
    expect(f.api.readDay).not.toHaveBeenCalled();
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', days: {} });
  });
  it('two surfaces asking for the same day cost one request; a recent confirmed reading is reused', async () => {
    const f = fixture();
    await f.controller.initializeJournal();
    await Promise.all([f.controller.loadDay(DAY), f.controller.loadDay(DAY), f.controller.refreshDay(DAY)]);
    expect(f.api.readDay).toHaveBeenCalledTimes(1);
    f.advance(DAY_REUSE_MS - 1000);
    await f.controller.refreshDay(DAY);
    expect(f.api.readDay).toHaveBeenCalledTimes(1);
    f.advance(2000);
    await f.controller.refreshDay(DAY);
    expect(f.api.readDay).toHaveBeenCalledTimes(2);
  });
  it('a failed read is an error, never an empty day; a retry is not held back by the reuse window', async () => {
    const f = fixture();
    f.api.readDay.mockResolvedValueOnce(failure);
    await f.controller.initializeJournal();
    await f.controller.loadDay(DAY);
    expect(f.controller.getSnapshot().days[DAY]).toEqual({ load: 'error', day: null, outdated: false });
    f.advance(2000);
    await f.controller.refreshDay(DAY);
    expect(f.controller.getSnapshot().days[DAY]).toMatchObject({ load: 'ready', day: dayOf() });
  });
  it('a read that fails after a good one keeps the confirmed day, marked as not current', async () => {
    const f = await ready();
    f.api.readDay.mockResolvedValueOnce(failure);
    await f.controller.loadDay(DAY, false);
    expect(f.controller.getSnapshot().days[DAY]).toMatchObject({ load: 'error', day: dayOf() });
  });
  it('a denied session is not an empty day either', async () => {
    const f = fixture();
    f.api.readDay.mockResolvedValueOnce({ status: 'unauthorized', meta });
    await f.controller.initializeJournal();
    await f.controller.loadDay(DAY);
    expect(f.controller.getSnapshot().days[DAY]).toMatchObject({ load: 'denied', day: null });
  });
  it('a thrown read is unavailable, not a crash', async () => {
    const f = fixture();
    f.api.readDay.mockRejectedValueOnce(new Error('boom'));
    await f.controller.initializeJournal();
    await expect(f.controller.loadDay(DAY)).resolves.toBeUndefined();
    expect(f.controller.getSnapshot().days[DAY].load).toBe('error');
  });
  it('the app coming back refreshes only the days a screen shows (and the catalogue only if it was read)', async () => {
    const f = await ready();
    f.advance(DAY_REUSE_MS + 1000);
    f.controller.foreground();
    await settle();
    expect(f.api.readDay).toHaveBeenCalledTimes(1);
    const stop = f.controller.watchDay(DAY);
    f.controller.foreground();
    await settle();
    expect(f.api.readDay).toHaveBeenCalledTimes(2);
    expect(f.api.read).not.toHaveBeenCalled();
    stop();
  });
  it('keeps a few days only, never the one a pending intent belongs to nor one a screen shows', async () => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(register);
    expect(f.controller.getSnapshot().write).toBe('uncertain');
    const stop = f.controller.watchDay('2026-12-01');
    for (let d = 2; d <= 12; d++) { f.advance(10); await f.controller.loadDay(`2026-11-${String(d).padStart(2, '0')}`); }
    f.advance(10); await f.controller.loadDay('2026-12-01');
    const dates = Object.keys(f.controller.getSnapshot().days);
    expect(dates.length).toBeLessThanOrEqual(10);
    expect(dates).toContain(DAY);
    expect(dates).toContain('2026-12-01');
    stop();
  });
});

describe('writing a day', () => {
  it('persists the intent (with its day) before sending, then re-reads that day and settles once', async () => {
    const f = await ready();
    f.api.readDay.mockResolvedValue({ status: 'ok', data: afterRegister, meta });
    f.api.write.mockImplementationOnce(async intent => {
      expect(JSON.parse(f.map.get(f.repository.key)!).intent).toEqual(intent);
      return { status: 'ok', data: registeredOf(), meta };
    });
    await f.controller.submit(register, 'sheet');
    expect(f.api.write).toHaveBeenCalledTimes(1);
    expect(f.api.write.mock.calls[0][0]).toEqual({ ...register, idempotencyKey: 'supplement:1' });
    expect(f.map.size).toBe(0);
    expect(f.api.readDay).toHaveBeenCalledTimes(2);
    const snapshot = f.controller.getSnapshot();
    expect(snapshot).toMatchObject({ write: 'idle', intent: null, completed: { seq: 1, operation: 'register', date: DAY, origin: 'sheet', nutritionTouched: false, operationId } });
    expect(snapshot.days[DAY].day).toEqual(afterRegister);
  });
  it('reports a write that touched a meal, from the receipt', async () => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce({ status: 'ok', data: registeredOf([eventOf({ nutrition: created })]), meta });
    await f.controller.submit({ ...register, items: [{ ...item, nutrition: { mode: 'create' } }] });
    expect(f.controller.getSnapshot().completed?.nutritionTouched).toBe(true);
  });
  it('undo that removed a meal also touches Nutrición', async () => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce({ status: 'ok', data: { operation: 'undo', operationId, date: DAY, events: [eventOf({ voidedAt: '2026-12-15T12:00:00Z' })], removedMealIds: [mealId] }, meta });
    await f.controller.submit({ operation: 'undo', date: DAY, operationId, events: [{ id: eventId, updatedAt: '2026-12-15T11:00:00.000001Z' }] });
    expect(f.controller.getSnapshot().completed).toMatchObject({ operation: 'undo', nutritionTouched: true, operationId: null });
  });
  it.each([
    ['not read yet', undefined],
    ['read failed and nothing confirmed', { load: 'error', day: null, outdated: false }],
  ])('does not write from a day that is %s', async (_name, entry) => {
    const f = fixture();
    await f.controller.initializeJournal();
    if (entry) { f.api.readDay.mockResolvedValueOnce(failure); await f.controller.loadDay(DAY); }
    await f.controller.submit(register);
    expect(f.api.write).not.toHaveBeenCalled();
    expect(f.map.size).toBe(0);
    expect(f.controller.getSnapshot().notice?.kind).toBe('error');
  });
  it('does not write from a day whose last read failed (stale), but a recovery of the stored intent is still allowed', async () => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(register);
    expect(f.controller.getSnapshot().write).toBe('uncertain');
    f.api.readDay.mockResolvedValue(failure);
    await f.controller.loadDay(DAY, false);
    f.api.write.mockResolvedValueOnce({ status: 'ok', data: registeredOf(), meta });
    await f.controller.recover();
    expect(f.api.write).toHaveBeenCalledTimes(2);
    expect(f.api.write.mock.calls[1][0].idempotencyKey).toBe(f.api.write.mock.calls[0][0].idempotencyKey);
  });
  it('refuses a registration for a day that has not arrived yet', async () => {
    const f = fixture();
    f.api.readDay.mockResolvedValue({ status: 'ok', data: dayOf({ date: '2026-12-16', today: DAY }), meta });
    await f.controller.initializeJournal();
    await f.controller.loadDay('2026-12-16');
    await f.controller.submit({ ...register, date: '2026-12-16' });
    expect(f.api.write).not.toHaveBeenCalled();
    expect(f.controller.getSnapshot().notice?.message).toMatch(/todavía no llegaron/);
  });
  it('an unknown outcome keeps the intent and its day; checking resends the same key and re-reads THAT day', async () => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(register, 'sheet');
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'uncertain', intent: { intent: { date: DAY, idempotencyKey: 'supplement:1' } } });
    expect(f.map.size).toBe(1);
    // Navigation or another day never moves the intent.
    await f.controller.loadDay('2026-12-10');
    f.api.write.mockResolvedValueOnce({ status: 'ok', data: registeredOf(), meta });
    f.api.readDay.mockClear();
    await f.controller.recover();
    expect(f.api.write.mock.calls[1][0]).toEqual({ ...register, idempotencyKey: 'supplement:1' });
    expect(f.api.readDay).toHaveBeenCalledTimes(1);
    expect(f.api.readDay).toHaveBeenCalledWith(DAY);
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', intent: null, completed: { seq: 1, date: DAY } });
    expect(f.map.size).toBe(0);
  });
  it('after a restart the stored day intent is found and recovered with its key (a second controller of the same account)', async () => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(register);
    const again = new SupplementController(f.api, new SupplementIntentRepository(f.storage, 'owner'), () => 'other', () => 0);
    await again.initializeJournal();
    expect(again.getSnapshot()).toMatchObject({ write: 'uncertain', intent: { intent: { operation: 'register', date: DAY, idempotencyKey: 'supplement:1' } } });
    f.api.write.mockResolvedValueOnce({ status: 'ok', data: registeredOf(), meta });
    await again.recover();
    expect(f.api.write.mock.calls[1][0].idempotencyKey).toBe('supplement:1');
    expect(again.getSnapshot().write).toBe('idle');
  });
  it('another account never sees nor settles that intent', async () => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(register);
    const other = new SupplementController(f.api, new SupplementIntentRepository(f.storage, 'someone-else'));
    await other.initializeJournal();
    expect(other.getSnapshot()).toMatchObject({ write: 'idle', intent: null });
  });
  it('no second write starts while one is unsettled', async () => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(register);
    await f.controller.submit(register);
    await f.controller.submit({ operation: 'context', date: DAY, context: 'rest', expectedUpdatedAt: null });
    expect(f.api.write).toHaveBeenCalledTimes(1);
  });
  it.each([
    ['SUPPLEMENT_DAY_CHANGED', /cambió mientras la registrabas/], ['SUPPLEMENT_EVENT_CHANGED', /ya cambió o se deshizo/], ['SUPPLEMENT_CONTEXT_CHANGED', /contexto del día/],
    ['SUPPLEMENT_NUTRITION_CHANGED', /comida cambió en Nutrición/], ['DAY_HAS_HISTORICAL_SUMMARY', /resumen histórico/],
  ])('%s: explicit message, intent cleared, truth re-read, nothing resent', async (code, message) => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce({ status: 'conflict', code, message: 'server', meta } as never);
    await f.controller.submit(register);
    const snapshot = f.controller.getSnapshot();
    expect(snapshot).toMatchObject({ write: 'idle', intent: null, completed: null, notice: { kind: 'conflict', code } });
    expect(snapshot.notice?.message).toMatch(message);
    expect(f.api.readDay).toHaveBeenCalledTimes(2);
    expect(f.map.size).toBe(0);
    await f.controller.recover();
    expect(f.api.write).toHaveBeenCalledTimes(1);
  });
  it('a server validation message is shown as invalid and the day is re-read', async () => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce({ status: 'validation', message: 'FUTURE_DATE', meta } as never);
    await f.controller.submit(register);
    expect(f.controller.getSnapshot().notice).toMatchObject({ kind: 'invalid' });
    expect(f.controller.getSnapshot().write).toBe('idle');
  });
  it('a day write is not writable again until its re-read ends, and an older read never overwrites the newer truth', async () => {
    const f = await ready();
    const old = deferred<Awaited<ReturnType<SupplementApi['readDay']>>>();
    f.api.readDay.mockReturnValueOnce(old.promise);
    const stale = f.controller.loadDay(DAY);
    f.api.readDay.mockResolvedValue({ status: 'ok', data: afterRegister, meta });
    await f.controller.submit(register);
    expect(f.controller.getSnapshot().days[DAY].day).toEqual(afterRegister);
    old.resolve({ status: 'ok', data: dayOf() as SupplementDay, meta });
    await stale;
    expect(f.controller.getSnapshot().days[DAY].day).toEqual(afterRegister);
  });
  it('a write confirmed on the server while its re-read fails is still settled and keeps its confirmation, with the day marked as not current', async () => {
    const f = await ready();
    f.api.readDay.mockResolvedValueOnce(failure);
    await f.controller.submit(register);
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', completed: { seq: 1 }, days: { [DAY]: { load: 'error' } } });
    f.api.write.mockClear();
    await f.controller.submit(register);
    expect(f.api.write).not.toHaveBeenCalled();
  });
  it('dispose while persisting: nothing is sent and the intent stays in its own journal', async () => {
    const f = await ready();
    const gate = deferred<void>();
    const original = f.storage.setItem;
    f.storage.setItem = async (k: string, v: string) => { await gate.promise; await original(k, v); };
    const pending = f.controller.submit(register);
    await settle();
    f.controller.dispose();
    gate.resolve();
    await pending;
    expect(f.api.write).not.toHaveBeenCalled();
  });
  it('a corrupt or foreign stored value blocks writes instead of being trusted', async () => {
    const f = fixture();
    f.map.set(f.repository.key, JSON.stringify({ version: 1, intent: { operation: 'register', idempotencyKey: 'k', date: '2026-02-30', items: [] } }));
    await f.controller.initializeJournal();
    expect(f.controller.getSnapshot().write).not.toBe('idle');
  });
});

describe('catalogue and day share the same queue', () => {
  it('a confirmed catalogue write marks the days as outdated: no day write until they are read again', async () => {
    const f = await ready();
    await f.controller.load();
    f.api.write.mockResolvedValueOnce({ status: 'ok', data: { operation: 'archive', supplement: { ...supplement, archivedAt: '2026-12-15T10:00:00Z' } }, meta });
    await f.controller.submit({ operation: 'archive', supplementId, expectedUpdatedAt: supplement.updatedAt });
    expect(f.controller.getSnapshot().days[DAY].outdated).toBe(true);
    await f.controller.submit(register);
    expect(f.api.write).toHaveBeenCalledTimes(1);
    await f.controller.refreshDay(DAY);
    expect(f.controller.getSnapshot().days[DAY].outdated).toBe(false);
    await f.controller.submit(register);
    expect(f.api.write).toHaveBeenCalledTimes(2);
  });
  it('a pending catalogue intent blocks a day write (one queue), and vice versa', async () => {
    const f = await ready();
    await f.controller.load();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit({ operation: 'archive', supplementId, expectedUpdatedAt: supplement.updatedAt });
    await f.controller.submit(register);
    expect(f.api.write).toHaveBeenCalledTimes(1);
    expect(f.controller.getSnapshot().intent?.intent.operation).toBe('archive');
  });
  it('unwritable catalogue (never read) still blocks catalogue writes only', async () => {
    const f = await ready();
    await f.controller.submit({ operation: 'archive', supplementId, expectedUpdatedAt: supplement.updatedAt });
    expect(f.api.write).not.toHaveBeenCalled();
    await f.controller.submit(register);
    expect(f.api.write).toHaveBeenCalledTimes(1);
  });
});
