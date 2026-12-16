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

function fixture(userId = 'owner', external?: () => number) {
  const map = new Map<string, string>();
  const storage = { getItem: async (k: string) => map.get(k) ?? null, setItem: async (k: string, v: string) => { map.set(k, v); }, removeItem: async (k: string) => { map.delete(k); } };
  const api = {
    read: jest.fn<SupplementApi['read']>().mockResolvedValue({ status: 'ok', data: catalog, meta }),
    readDay: jest.fn<SupplementApi['readDay']>().mockResolvedValue({ status: 'ok', data: dayOf(), meta }),
    write: jest.fn<SupplementApi['write']>().mockResolvedValue({ status: 'ok', data: registeredOf(), meta }),
  };
  let n = 0, now = 1_000_000;
  const repository = new SupplementIntentRepository(storage, userId);
  const controller = new SupplementController(api, repository, () => `supplement:${++n}`, () => now, external);
  return { api, controller, repository, map, storage, advance: (ms: number) => { now += ms; } };
}
const ready = async (f = fixture()) => { await f.controller.initializeJournal(); await f.controller.loadDay(DAY); return f; };

describe('losing authorization', () => {
  const unauthorized = { status: 'unauthorized', meta: { ...meta, httpStatus: 401, outcome: 'unauthorized' } } as const;
  const forbidden = { status: 'unavailable', reason: 'server', meta: { ...meta, httpStatus: 403, outcome: 'unavailable' } } as const;
  const denials: [string, typeof unauthorized | typeof forbidden][] = [['401', unauthorized], ['403', forbidden]];
  const loaded = async () => { const f = await ready(); await f.controller.load(); return f; };
  it.each(denials)('%s on the catalogue drops the catalogue and every retained day', async (_code, denied) => {
    const f = await loaded();
    f.api.read.mockResolvedValueOnce(denied);
    await f.controller.load();
    expect(f.controller.getSnapshot()).toMatchObject({ load: 'denied', catalog: null, days: { [DAY]: { load: 'denied', day: null } } });
  });
  it.each(denials)('%s on a day drops that day, the other days and the catalogue', async (_code, denied) => {
    const f = await loaded();
    await f.controller.loadDay('2026-12-10');
    f.api.readDay.mockResolvedValueOnce(denied);
    await f.controller.loadDay(DAY, false);
    const state = f.controller.getSnapshot();
    expect(state).toMatchObject({ load: 'denied', catalog: null });
    expect(state.days[DAY]).toMatchObject({ load: 'denied', day: null });
    expect(state.days['2026-12-10']).toMatchObject({ load: 'denied', day: null });
  });
  it('a catalogue answer that was already on its way when the denial arrived does not bring the data back', async () => {
    const f = await loaded();
    const late = deferred<Awaited<ReturnType<SupplementApi['read']>>>();
    f.api.read.mockReturnValueOnce(late.promise);
    const reading = f.controller.load();
    f.api.readDay.mockResolvedValueOnce(unauthorized);
    await f.controller.loadDay(DAY, false);
    late.resolve({ status: 'ok', data: catalog, meta });
    await reading;
    expect(f.controller.getSnapshot()).toMatchObject({ load: 'denied', catalog: null });
  });
  it('a day answer that was already on its way when the denial arrived does not bring the day back', async () => {
    const f = await loaded();
    const late = deferred<Awaited<ReturnType<SupplementApi['readDay']>>>();
    f.api.readDay.mockReturnValueOnce(late.promise);
    const reading = f.controller.loadDay('2026-12-10');
    f.api.read.mockResolvedValueOnce(unauthorized);
    await f.controller.load();
    late.resolve({ status: 'ok', data: dayOf(), meta });
    await reading;
    expect(f.controller.getSnapshot().days['2026-12-10']?.day ?? null).toBeNull();
  });
  it('a valid read after signing in again brings catalogue and day back', async () => {
    const f = await loaded();
    f.api.read.mockResolvedValueOnce(unauthorized);
    await f.controller.load();
    await f.controller.load();
    await f.controller.loadDay(DAY, false);
    expect(f.controller.getSnapshot()).toMatchObject({ load: 'ready', catalog, days: { [DAY]: { load: 'ready', day: dayOf() } } });
  });
  it.each(['network', 'timeout', 'server'] as const)('a recoverable failure (%s) keeps what was confirmed', async reason => {
    const f = await loaded();
    f.api.read.mockResolvedValueOnce({ ...failure, reason });
    await f.controller.load();
    f.api.readDay.mockResolvedValueOnce({ ...failure, reason });
    await f.controller.loadDay(DAY, false);
    expect(f.controller.getSnapshot()).toMatchObject({ load: 'error', catalog, days: { [DAY]: { load: 'error', day: dayOf() } } });
  });
  it('an account that was switched away (disposed) takes no late answer', async () => {
    const f = fixture();
    const late = deferred<Awaited<ReturnType<SupplementApi['readDay']>>>();
    f.api.readDay.mockReturnValueOnce(late.promise);
    await f.controller.initializeJournal();
    const reading = f.controller.loadDay(DAY);
    const before = f.controller.getSnapshot();
    f.controller.dispose();
    late.resolve({ status: 'ok', data: dayOf(), meta });
    await reading;
    expect(f.controller.getSnapshot()).toBe(before);
  });
});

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
    f.api.write.mockResolvedValueOnce({ status: 'ok', data: { operation: 'undo', operationId, date: DAY, events: [{ id: eventId, updatedAt: '2026-12-15T12:00:00.000001Z', voidedAt: '2026-12-15T12:00:00.000001Z' }], removedMealIds: [mealId] }, meta });
    await f.controller.submit({ operation: 'undo', date: DAY, operationId, events: [{ id: eventId, updatedAt: '2026-12-15T11:00:00.000001Z' }], mealIds: [mealId] });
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

describe('catalogue → day synchronisation', () => {
  const OTHER = '2026-12-14';
  const archive = { operation: 'archive', supplementId, expectedUpdatedAt: supplement.updatedAt } as const;
  const archived = { status: 'ok', data: { operation: 'archive', supplement: { ...supplement, archivedAt: '2026-12-15T10:00:00Z' } }, meta } as const;
  const emptied = dayOf({ supplements: [] });

  it('a day read that started BEFORE a confirmed catalogue change and ends after it never clears «outdated» nor wins', async () => {
    const f = await ready();
    await f.controller.load();
    f.controller.watchDay(DAY);
    const late = deferred<Awaited<ReturnType<SupplementApi['readDay']>>>();
    f.api.readDay.mockImplementationOnce(() => late.promise);
    f.advance(DAY_REUSE_MS + 1000);
    const slow = f.controller.refreshDay(DAY);
    f.api.readDay.mockResolvedValueOnce({ status: 'ok', data: emptied, meta });
    f.api.write.mockResolvedValueOnce(archived);
    await f.controller.submit(archive);
    // Resolved after the write confirmed: it carries the old truth.
    late.resolve({ status: 'ok', data: dayOf(), meta });
    await slow;
    await settle();
    expect(f.controller.getSnapshot().days[DAY]).toEqual({ load: 'ready', day: emptied, outdated: false });
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', completed: { operation: 'archive' } });
  });
  it('…not even in the window while the catalogue is being read again: the old answer cannot clear «outdated» (writes stay blocked)', async () => {
    const f = await ready();
    await f.controller.load();
    f.controller.watchDay(DAY);
    const late = deferred<Awaited<ReturnType<SupplementApi['readDay']>>>();
    f.api.readDay.mockImplementationOnce(() => late.promise);
    f.advance(DAY_REUSE_MS + 1000);
    const slow = f.controller.refreshDay(DAY);
    const catalogue = deferred<Awaited<ReturnType<SupplementApi['read']>>>();
    f.api.read.mockImplementationOnce(() => catalogue.promise);
    f.api.write.mockResolvedValueOnce(archived);
    const writing = f.controller.submit(archive);
    await settle();
    late.resolve({ status: 'ok', data: dayOf(), meta });
    await slow;
    await settle();
    expect(f.controller.getSnapshot().days[DAY].outdated).toBe(true);
    f.api.readDay.mockResolvedValueOnce({ status: 'ok', data: emptied, meta });
    catalogue.resolve({ status: 'ok', data: catalog, meta });
    await writing;
    expect(f.controller.getSnapshot().days[DAY]).toEqual({ load: 'ready', day: emptied, outdated: false });
  });
  it('a read in flight is not joined by the one that follows the change (each gets its own request)', async () => {
    const f = await ready();
    await f.controller.load();
    f.controller.watchDay(DAY);
    const late = deferred<Awaited<ReturnType<SupplementApi['readDay']>>>();
    f.api.readDay.mockImplementationOnce(() => late.promise);
    f.advance(DAY_REUSE_MS + 1000);
    void f.controller.refreshDay(DAY);
    f.api.write.mockResolvedValueOnce(archived);
    f.api.readDay.mockResolvedValueOnce({ status: 'ok', data: emptied, meta });
    await f.controller.submit(archive);
    expect(f.api.readDay).toHaveBeenCalledTimes(3);
    late.resolve({ status: 'ok', data: dayOf(), meta });
  });
  it('only the days a screen shows (or was being read) are read again after the change; the rest wait outdated, and two watchers cost one read', async () => {
    const f = await ready();
    await f.controller.loadDay(OTHER);
    await f.controller.load();
    f.controller.watchDay(DAY); f.controller.watchDay(DAY);
    f.api.write.mockResolvedValueOnce(archived);
    const before = f.api.readDay.mock.calls.length;
    await f.controller.submit(archive);
    expect(f.api.readDay.mock.calls.slice(before).map(call => call[0])).toEqual([DAY]);
    expect(f.controller.getSnapshot().days[OTHER].outdated).toBe(true);
    expect(f.controller.getSnapshot().days[DAY].outdated).toBe(false);
  });
  it('creating the first supplement is visible on the day that is on screen with no further action', async () => {
    const f = fixture();
    await f.controller.initializeJournal();
    f.api.readDay.mockResolvedValueOnce({ status: 'ok', data: emptied, meta });
    await f.controller.loadDay(DAY);
    await f.controller.load();
    f.controller.watchDay(DAY);
    f.api.write.mockResolvedValueOnce({ status: 'ok', data: { operation: 'restore', supplement }, meta });
    await f.controller.submit({ operation: 'restore', supplementId, expectedUpdatedAt: supplement.updatedAt });
    expect(f.controller.getSnapshot().days[DAY].day).toEqual(dayOf());
  });
  it('a failed re-read after the change keeps the confirmation (not a failure), marks the day not current and recovers on the next refresh', async () => {
    const f = await ready();
    await f.controller.load();
    f.controller.watchDay(DAY);
    f.api.write.mockResolvedValueOnce(archived);
    f.api.readDay.mockResolvedValueOnce(failure);
    await f.controller.submit(archive);
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', notice: null, completed: { operation: 'archive' } });
    expect(f.controller.getSnapshot().days[DAY]).toMatchObject({ load: 'error', outdated: true });
    f.advance(2000);
    await f.controller.refreshDay(DAY);
    expect(f.controller.getSnapshot().days[DAY]).toMatchObject({ load: 'ready', outdated: false });
  });
  it('a recovery (same key) that finally confirms goes through the same invalidation', async () => {
    const f = await ready();
    await f.controller.load();
    f.controller.watchDay(DAY);
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(archive);
    expect(f.controller.getSnapshot().write).toBe('uncertain');
    f.api.write.mockResolvedValueOnce(archived);
    f.api.readDay.mockResolvedValueOnce({ status: 'ok', data: emptied, meta });
    await f.controller.recover();
    expect(f.controller.getSnapshot().days[DAY]).toEqual({ load: 'ready', day: emptied, outdated: false });
  });

  it('a surface that gains focus while a write settles is refreshed when the write is free (not forgotten), and only if it is still shown', async () => {
    const f = await ready();
    await f.controller.loadDay(OTHER);
    f.controller.watchDay(OTHER);
    f.advance(DAY_REUSE_MS + 1000);
    const slow = deferred<Awaited<ReturnType<SupplementApi['write']>>>();
    f.api.write.mockImplementationOnce(() => slow.promise);
    const writing = f.controller.submit(register);
    await settle();
    const before = f.api.readDay.mock.calls.length;
    await f.controller.refreshDay(OTHER);
    expect(f.api.readDay.mock.calls.length).toBe(before);
    slow.resolve({ status: 'ok', data: registeredOf(), meta });
    await writing;
    await settle();
    expect(f.api.readDay.mock.calls.map(call => call[0]).slice(before)).toEqual([DAY, OTHER]);
  });
  it('a deferred refresh of a day nobody shows anymore is dropped', async () => {
    const f = await ready();
    await f.controller.loadDay(OTHER);
    const stop = f.controller.watchDay(OTHER);
    f.advance(DAY_REUSE_MS + 1000);
    const slow = deferred<Awaited<ReturnType<SupplementApi['write']>>>();
    f.api.write.mockImplementationOnce(() => slow.promise);
    const writing = f.controller.submit(register);
    await settle();
    await f.controller.refreshDay(OTHER);
    stop();
    const before = f.api.readDay.mock.calls.length;
    slow.resolve({ status: 'ok', data: registeredOf(), meta });
    await writing;
    await settle();
    expect(f.api.readDay.mock.calls.map(call => call[0]).slice(before)).toEqual([DAY]);
  });

  it('a day write that ends because the supplement is gone makes the retained catalogue known-obsolete: shown, blocked and re-read', async () => {
    const f = await ready();
    await f.controller.load();
    f.api.write.mockResolvedValueOnce({ status: 'conflict', code: 'SUPPLEMENT_DELETED', message: 'x', meta } as never);
    const reads = f.api.read.mock.calls.length;
    const catalogue = deferred<Awaited<ReturnType<SupplementApi['read']>>>();
    f.api.read.mockImplementationOnce(() => catalogue.promise);
    const writing = f.controller.submit(register);
    await settle();
    // While the catalogue is re-read it is retained but not trustworthy: no catalogue write.
    expect(f.controller.getSnapshot()).toMatchObject({ load: 'loading', write: 'pending' });
    expect(f.controller.getSnapshot().catalog).not.toBeNull();
    catalogue.resolve({ status: 'ok', data: catalog, meta });
    await writing;
    expect(f.api.read.mock.calls.length).toBe(reads + 1);
    expect(f.controller.getSnapshot()).toMatchObject({ load: 'ready', write: 'idle', notice: { kind: 'terminal', date: DAY } });
  });
  it('…and stays blocked, marked stale, when that re-read fails (until a read confirms it)', async () => {
    const f = await ready();
    await f.controller.load();
    f.api.write.mockResolvedValueOnce({ status: 'conflict', code: 'SUPPLEMENT_DELETED', message: 'x', meta } as never);
    f.api.read.mockResolvedValueOnce(failure);
    await f.controller.submit(register);
    expect(f.controller.getSnapshot()).toMatchObject({ load: 'error', write: 'idle' });
    const writes = f.api.write.mock.calls.length;
    await f.controller.submit(archive);
    expect(f.api.write.mock.calls.length).toBe(writes);
    expect(f.controller.getSnapshot().notice?.kind).toBe('error');
  });
  it('with no catalogue ever read, a deleted supplement on a day triggers no catalogue read', async () => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce({ status: 'conflict', code: 'SUPPLEMENT_DELETED', message: 'x', meta } as never);
    await f.controller.submit(register);
    expect(f.api.read).not.toHaveBeenCalled();
  });
  it('notices of a day write carry the day they refer to (so they survive a closed sheet), a confirmation clears them', async () => {
    const f = await ready();
    f.api.write.mockResolvedValueOnce({ status: 'conflict', code: 'SUPPLEMENT_DAY_CHANGED', message: 'x', meta } as never);
    await f.controller.submit(register);
    expect(f.controller.getSnapshot().notice).toMatchObject({ kind: 'conflict', code: 'SUPPLEMENT_DAY_CHANGED', date: DAY });
    await f.controller.submit(register);
    expect(f.controller.getSnapshot().notice).toBeNull();
    f.controller.dismissNotice();
    const g = fixture();
    await g.controller.initializeJournal();
    await g.controller.submit(register);
    expect(g.controller.getSnapshot().notice).toMatchObject({ kind: 'error', date: DAY });
  });
});

describe('context changed elsewhere (a session, a Nutrición mark)', () => {
  it('a reading older than the last such write is read again even inside the reuse window; one read per day, never polling', async () => {
    let external = 0;
    const f = fixture('owner', () => external);
    await f.controller.initializeJournal();
    await f.controller.loadDay(DAY);
    await f.controller.refreshDay(DAY);
    expect(f.api.readDay).toHaveBeenCalledTimes(1);
    external = 1;
    await f.controller.refreshDay(DAY);
    await f.controller.refreshDay(DAY);
    expect(f.api.readDay).toHaveBeenCalledTimes(2);
  });
  it('our own meal invalidation does not make the day we just read look stale', async () => {
    let external = 0;
    const f = fixture('owner', () => external);
    await f.controller.initializeJournal();
    await f.controller.loadDay(DAY);
    external = 1;
    f.controller.absorbExternal(0, 1);
    await f.controller.refreshDay(DAY);
    expect(f.api.readDay).toHaveBeenCalledTimes(1);
    // A real change after that still counts; a day read at another value is not absorbed.
    external = 2;
    await f.controller.refreshDay(DAY);
    expect(f.api.readDay).toHaveBeenCalledTimes(2);
  });
});
