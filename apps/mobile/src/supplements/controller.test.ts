import { describe, expect, it, jest } from '@jest/globals';
import type { SupplementReceipt } from '@/api/supplements';
import { SupplementController, type SupplementApi } from './controller';
import { SupplementIntentRepository } from './storage';
import { catalog, failure, meta, supplement, supplementId } from './fixture.test-helper';

const settle = async () => { for (let n = 0; n < 30; n++) await Promise.resolve(); };
const receipt: SupplementReceipt = { operation: 'archive', supplement: { ...supplement, archivedAt: '2026-12-15T10:00:00Z' } };
const archive = { operation: 'archive', supplementId, expectedUpdatedAt: supplement.updatedAt } as const;

function fixture(userId = 'owner') {
  const map = new Map<string, string>();
  const storage = { getItem: async (k: string) => map.get(k) ?? null, setItem: async (k: string, v: string) => { map.set(k, v); }, removeItem: async (k: string) => { map.delete(k); } };
  const api = {
    read: jest.fn<SupplementApi['read']>().mockResolvedValue({ status: 'ok', data: catalog, meta }),
    readDay: jest.fn<SupplementApi['readDay']>(),
    write: jest.fn<SupplementApi['write']>().mockResolvedValue({ status: 'ok', data: receipt, meta }),
  };
  let n = 0;
  const repository = new SupplementIntentRepository(storage, userId);
  const controller = new SupplementController(api, repository, () => `supplement:${++n}`);
  return { api, controller, repository, map, storage, make: (u: string) => new SupplementController(api, new SupplementIntentRepository(storage, u), () => `other:${++n}`) };
}

describe('SupplementController', () => {
  it('loads the confirmed catalogue; unavailable is an error, never an empty list', async () => {
    const f = fixture();
    await f.controller.initialize();
    expect(f.controller.getSnapshot()).toMatchObject({ load: 'ready', catalog });
    f.api.read.mockResolvedValueOnce(failure);
    await f.controller.load();
    expect(f.controller.getSnapshot()).toMatchObject({ load: 'error', catalog });
    f.api.read.mockResolvedValueOnce({ status: 'unauthorized', meta });
    await f.controller.load();
    expect(f.controller.getSnapshot().load).toBe('denied');
    const g = fixture();
    g.api.read.mockResolvedValue(failure);
    await g.controller.initialize();
    expect(g.controller.getSnapshot()).toMatchObject({ load: 'error', catalog: null });
  });
  it('persists the intent before sending, confirms, clears it and reloads the truth', async () => {
    const f = fixture();
    await f.controller.initialize();
    f.api.write.mockImplementationOnce(async intent => {
      expect(JSON.parse(f.map.get(f.repository.key)!).intent).toEqual(intent);
      return { status: 'ok', data: receipt, meta };
    });
    await f.controller.submit(archive);
    expect(f.api.write).toHaveBeenCalledTimes(1);
    expect(f.api.write.mock.calls[0][0]).toEqual({ ...archive, idempotencyKey: 'supplement:1' });
    expect(f.map.size).toBe(0);
    expect(f.api.read).toHaveBeenCalledTimes(2);
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', intent: null, completed: { seq: 1, operation: 'archive', supplementId } });
  });
  it('a created supplement reports its new id', async () => {
    const f = fixture();
    await f.controller.initialize();
    f.api.write.mockResolvedValueOnce({ status: 'ok', data: { operation: 'create', supplement }, meta });
    await f.controller.submit({ operation: 'create', name: 'Magnesio', iconKey: 'pill', effectiveFrom: '2026-12-15',
      schedule: { frequency: 'daily', weekdays: null, unit: 'g', customUnitLabel: null, equivalence: null, slots: [], nutrition: null } });
    expect(f.controller.getSnapshot().completed).toMatchObject({ operation: 'create', supplementId });
  });
  it('gates double taps: no second write while one is in flight or unresolved', async () => {
    const f = fixture();
    await f.controller.initialize();
    let release!: (v: Awaited<ReturnType<SupplementApi['write']>>) => void;
    f.api.write.mockImplementationOnce(() => new Promise(r => { release = r; }));
    const first = f.controller.submit(archive);
    await settle();
    await f.controller.submit({ ...archive, operation: 'restore' });
    expect(f.api.write).toHaveBeenCalledTimes(1);
    release({ status: 'ok', data: receipt, meta });
    await first;
    expect(f.controller.getSnapshot().write).toBe('idle');
  });
  it('uncertain outcome keeps the intent and recover() resends the same key (no blind retry, no new key)', async () => {
    const f = fixture();
    await f.controller.initialize();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(archive);
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'uncertain' });
    expect(f.map.size).toBe(1);
    expect(f.api.write).toHaveBeenCalledTimes(1);
    await f.controller.submit({ ...archive, operation: 'restore' });
    expect(f.api.write).toHaveBeenCalledTimes(1);
    await f.controller.recover();
    expect(f.api.write).toHaveBeenCalledTimes(2);
    expect(f.api.write.mock.calls[1][0]).toEqual(f.api.write.mock.calls[0][0]);
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', intent: null });
    expect(f.map.size).toBe(0);
  });
  it('a throwing transport is uncertain too', async () => {
    const f = fixture();
    await f.controller.initialize();
    f.api.write.mockRejectedValueOnce(new Error('boom'));
    await f.controller.submit(archive);
    expect(f.controller.getSnapshot().write).toBe('uncertain');
  });
  it('a stored intent from a previous run is recovered as uncertain and resent with its own key', async () => {
    const f = fixture();
    await f.controller.initialize();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(archive);
    const again = new SupplementController(f.api, new SupplementIntentRepository(f.storage, 'owner'), () => 'never');
    await again.initialize();
    expect(again.getSnapshot()).toMatchObject({ write: 'uncertain', intent: { intent: { idempotencyKey: 'supplement:1' } } });
    await again.recover();
    expect(f.api.write.mock.calls[1][0].idempotencyKey).toBe('supplement:1');
  });
  it.each([
    ['SUPPLEMENT_CHANGED', 'conflict'], ['SUPPLEMENT_SCHEDULE_DAY_OBSERVED', 'conflict'], ['IDEMPOTENCY_KEY_REUSED', 'conflict'], ['SUPPLEMENT_DELETED', 'terminal'],
  ] as unknown as [Extract<Awaited<ReturnType<SupplementApi['write']>>, { status: 'conflict' }>['code'], string][])('%s clears the intent, reloads the truth and shows a %s notice', async (code, kind) => {
    const f = fixture();
    await f.controller.initialize();
    f.api.write.mockResolvedValueOnce({ status: 'conflict', code, message: 'server', meta });
    await f.controller.submit(archive);
    expect(f.api.read).toHaveBeenCalledTimes(2);
    expect(f.map.size).toBe(0);
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', intent: null, completed: null, notice: { kind, code } });
    // The next attempt is a new write with a new key.
    await f.controller.submit(archive);
    expect(f.api.write.mock.calls[1][0].idempotencyKey).toBe('supplement:2');
  });
  it('validation and not_found are definitive; the server message is shown', async () => {
    const f = fixture();
    await f.controller.initialize();
    f.api.write.mockResolvedValueOnce({ status: 'validation', message: 'Elegí qué hacer con el alimento.', meta });
    await f.controller.submit(archive);
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', notice: { kind: 'invalid', message: 'Elegí qué hacer con el alimento.' } });
    f.api.write.mockResolvedValueOnce({ status: 'not_found', message: 'No existe', meta });
    await f.controller.submit(archive);
    expect(f.controller.getSnapshot().notice?.kind).toBe('terminal');
  });
  it('an expired session keeps the intent as uncertain', async () => {
    const f = fixture();
    await f.controller.initialize();
    f.api.write.mockResolvedValueOnce({ status: 'unauthorized', meta });
    await f.controller.submit(archive);
    expect(f.controller.getSnapshot().write).toBe('uncertain');
    expect(f.map.size).toBe(1);
  });
  it('if the intent cannot be stored the write is not sent', async () => {
    const f = fixture();
    await f.controller.initialize();
    jest.spyOn(f.repository, 'write').mockRejectedValueOnce(new Error('disk'));
    await f.controller.submit(archive);
    expect(f.api.write).not.toHaveBeenCalled();
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'blocked', notice: { kind: 'error' } });
  });
  it('accounts never share intents: each user has their own namespaced key', async () => {
    const f = fixture('owner');
    await f.controller.initialize();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(archive);
    expect([...f.map.keys()]).toEqual(['ownlevel.supplements.catalog.v1.owner']);
    const other = f.make('someone-else');
    await other.initialize();
    expect(other.getSnapshot()).toMatchObject({ write: 'idle', intent: null });
    f.controller.dispose();
    await f.controller.submit(archive);
    expect(f.api.write).toHaveBeenCalledTimes(1);
  });
  it('a stale read never replaces a newer one', async () => {
    const f = fixture();
    let late!: (v: Awaited<ReturnType<SupplementApi['read']>>) => void;
    f.api.read.mockImplementationOnce(() => new Promise(r => { late = r; }));
    const stale = f.controller.load();
    await f.controller.load();
    late({ status: 'ok', data: { ...catalog, supplements: [] }, meta });
    await stale;
    expect(f.controller.getSnapshot().catalog).toEqual(catalog);
  });
});

// ---------------------------------------------------------------- durable recovery (review of #783, point 1)

/** Storage whose operations can be made to fail, or to fail *after* they took effect, or to wait. */
function flaky(userId = 'owner') {
  const map = new Map<string, string>();
  const fail = { get: false, set: false, setAfterCommit: false, remove: false };
  const gate: { set: Promise<void> | null; get: Promise<void> | null } = { set: null, get: null };
  const storage = {
    getItem: async (k: string) => { if (gate.get) await gate.get; if (fail.get) throw new Error('read'); return map.get(k) ?? null; },
    setItem: async (k: string, v: string) => {
      if (gate.set) await gate.set;
      if (fail.set) throw new Error('write');
      map.set(k, v);
      if (fail.setAfterCommit) throw new Error('write after commit');
    },
    removeItem: async (k: string) => { if (fail.remove) throw new Error('remove'); map.delete(k); },
  };
  const api = {
    read: jest.fn<SupplementApi['read']>().mockResolvedValue({ status: 'ok', data: catalog, meta }),
    readDay: jest.fn<SupplementApi['readDay']>(),
    write: jest.fn<SupplementApi['write']>().mockResolvedValue({ status: 'ok', data: receipt, meta }),
  };
  let n = 0;
  const make = (user = userId) => new SupplementController(api, new SupplementIntentRepository(storage, user), () => `k${++n}`);
  return { map, fail, gate, storage, api, make, controller: make() };
}

describe('SupplementController durable recovery', () => {
  it('nothing can be written before the journal has been read', async () => {
    const f = flaky();
    let open!: () => void;
    f.gate.get = new Promise<void>(r => { open = r; });
    const init = f.controller.initialize();
    await f.controller.submit(archive);
    expect(f.api.write).not.toHaveBeenCalled();
    expect(f.map.size).toBe(0);
    open();
    await init;
    await f.controller.submit(archive);
    expect(f.api.write).toHaveBeenCalledTimes(1);
  });
  it('an unreadable journal blocks writes visibly and «Comprobar» re-reads the storage before unlocking', async () => {
    const f = flaky();
    f.fail.get = true;
    await f.controller.initialize();
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'blocked', notice: { kind: 'error' } });
    await f.controller.submit(archive);
    expect(f.api.write).not.toHaveBeenCalled();
    await f.controller.recover();
    expect(f.controller.getSnapshot().write).toBe('blocked');
    f.fail.get = false;
    await f.controller.recover();
    expect(f.controller.getSnapshot().write).toBe('idle');
    await f.controller.submit(archive);
    expect(f.api.write).toHaveBeenCalledTimes(1);
  });
  it('a stored intent found while recovering a blocked journal becomes the pending one (same key), not a new write', async () => {
    const f = flaky();
    f.fail.get = true;
    await f.controller.initialize();
    f.map.set('ownlevel.supplements.catalog.v1.owner', JSON.stringify({ version: 1, intent: { ...archive, idempotencyKey: 'old-key' } }));
    f.fail.get = false;
    await f.controller.recover();
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'uncertain', intent: { intent: { idempotencyKey: 'old-key' } } });
    await f.controller.recover();
    expect(f.api.write.mock.calls[0][0].idempotencyKey).toBe('old-key');
  });
  it('setItem failing BEFORE commit: nothing was sent, the error says so and the next attempt is clean', async () => {
    const f = flaky();
    await f.controller.initialize();
    f.fail.set = true;
    await f.controller.submit(archive);
    expect(f.api.write).not.toHaveBeenCalled();
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'blocked', intent: null, notice: { message: expect.stringContaining('no lo enviamos') } });
    f.fail.set = false;
    await f.controller.recover();
    expect(f.controller.getSnapshot().write).toBe('idle');
    await f.controller.submit(archive);
    expect(f.api.write).toHaveBeenCalledTimes(1);
  });
  it('setItem failing AFTER commit: the intent on disk is found again, never dropped, and is sent once with its key', async () => {
    const f = flaky();
    await f.controller.initialize();
    f.fail.setAfterCommit = true;
    await f.controller.submit(archive);
    expect(f.api.write).not.toHaveBeenCalled();
    expect(f.map.size).toBe(1);
    f.fail.setAfterCommit = false;
    await f.controller.recover();
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'uncertain', intent: { intent: { idempotencyKey: 'k1' } } });
    await f.controller.recover();
    expect(f.api.write).toHaveBeenCalledTimes(1);
    expect(f.api.write.mock.calls[0][0].idempotencyKey).toBe('k1');
    expect(f.map.size).toBe(0);
  });
  it.each([
    ['confirmed', { status: 'ok', data: receipt, meta }],
    ['conflict', { status: 'conflict', code: 'SUPPLEMENT_CHANGED', message: 'x', meta }],
    ['validation', { status: 'validation', message: 'x', meta }],
  ] as unknown as [string, Awaited<ReturnType<SupplementApi['write']>>][])('removeItem failing after the server answered (%s): the intent and the answer are kept, uncertain, and replayed with the same key', async (_name, answer) => {
    const f = flaky();
    await f.controller.initialize();
    f.fail.remove = true;
    f.api.write.mockResolvedValueOnce(answer);
    await f.controller.submit(archive);
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'uncertain', completed: null, intent: { intent: { idempotencyKey: 'k1' } } });
    expect(f.map.size).toBe(1);
    // A restart still finds it, and a second action while it is unresolved starts nothing new.
    const restarted = f.make();
    await restarted.initialize();
    expect(restarted.getSnapshot().write).toBe('uncertain');
    await f.controller.submit({ ...archive, operation: 'restore' });
    expect(f.api.write).toHaveBeenCalledTimes(1);
    f.fail.remove = false;
    f.api.write.mockResolvedValueOnce(answer);
    await f.controller.recover();
    expect(f.api.write).toHaveBeenCalledTimes(2);
    expect(f.api.write.mock.calls[1][0].idempotencyKey).toBe('k1');
    expect(f.map.size).toBe(0);
    expect(f.controller.getSnapshot().write).toBe('idle');
    if (answer.status === 'ok') expect(f.controller.getSnapshot().completed).toMatchObject({ seq: 1, operation: 'archive' });
  });
  it('double «Comprobar» sends once', async () => {
    const f = flaky();
    await f.controller.initialize();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(archive);
    let release!: (v: Awaited<ReturnType<SupplementApi['write']>>) => void;
    f.api.write.mockImplementationOnce(() => new Promise(r => { release = r; }));
    const first = f.controller.recover();
    await settle();
    await f.controller.recover();
    expect(f.api.write).toHaveBeenCalledTimes(2);
    release({ status: 'ok', data: receipt, meta });
    await first;
  });
  it('dispose while persisting: nothing is sent, the intent stays in its own journal and only the same account recovers it', async () => {
    const f = flaky('account-a');
    await f.controller.initialize();
    let open!: () => void;
    f.gate.set = new Promise<void>(r => { open = r; });
    const pending = f.controller.submit(archive);
    await settle();
    f.controller.dispose();
    open();
    await pending;
    expect(f.api.write).not.toHaveBeenCalled();
    expect([...f.map.keys()]).toEqual(['ownlevel.supplements.catalog.v1.account-a']);
    f.gate.set = null;
    const other = f.make('account-b');
    await other.initialize();
    expect(other.getSnapshot()).toMatchObject({ write: 'idle', intent: null });
    const again = f.make('account-a');
    await again.initialize();
    expect(again.getSnapshot()).toMatchObject({ write: 'uncertain', intent: { intent: { idempotencyKey: 'k1' } } });
  });
  it('the write is not free again until the confirmed truth has been read back', async () => {
    const f = flaky();
    await f.controller.initialize();
    let release!: (v: Awaited<ReturnType<SupplementApi['read']>>) => void;
    f.api.read.mockImplementationOnce(() => new Promise(r => { release = r; }));
    const pending = f.controller.submit(archive);
    await settle();
    expect(f.controller.getSnapshot().write).toBe('pending');
    expect(f.controller.getSnapshot().completed).toBeNull();
    release({ status: 'ok', data: { ...catalog, orderRevision: 'c'.repeat(64) }, meta });
    await pending;
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', catalog: { orderRevision: 'c'.repeat(64) }, completed: { seq: 1 } });
  });
  it('a failed read after a confirmed write keeps the confirmation and marks the catalogue stale instead of hiding it', async () => {
    const f = flaky();
    await f.controller.initialize();
    f.api.read.mockResolvedValueOnce(failure);
    await f.controller.submit(archive);
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', load: 'error', catalog, completed: { seq: 1 } });
  });
  it('after a conflict the old catalogue is not writable until the reload ends, and the same payload is never resent', async () => {
    const f = flaky();
    await f.controller.initialize();
    f.api.write.mockResolvedValueOnce({ status: 'conflict', code: 'SUPPLEMENT_CHANGED', message: 'x', meta });
    let release!: (v: Awaited<ReturnType<SupplementApi['read']>>) => void;
    f.api.read.mockImplementationOnce(() => new Promise(r => { release = r; }));
    const pending = f.controller.submit(archive);
    await settle();
    expect(f.controller.getSnapshot().write).toBe('pending');
    await f.controller.submit(archive);
    expect(f.api.write).toHaveBeenCalledTimes(1);
    release({ status: 'ok', data: catalog, meta });
    await pending;
    expect(f.controller.getSnapshot().write).toBe('idle');
  });
  it('only the screen that asked is told about the confirmation (origin)', async () => {
    const f = flaky();
    await f.controller.initialize();
    await f.controller.submit(archive, 'screen-a');
    expect(f.controller.getSnapshot().completed).toMatchObject({ origin: 'screen-a', supplementId });
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(archive, 'screen-b');
    f.api.write.mockResolvedValueOnce({ status: 'ok', data: receipt, meta });
    await f.controller.recover();
    expect(f.controller.getSnapshot().completed).toMatchObject({ seq: 2, origin: 'screen-b' });
    // After a restart the origin is gone: nobody navigates for a recovered write.
    const again = flaky();
    await again.controller.initialize();
    again.api.write.mockResolvedValueOnce(failure);
    await again.controller.submit(archive, 'gone');
    const restarted = again.make();
    await restarted.initialize();
    await restarted.recover();
    expect(restarted.getSnapshot().completed).toMatchObject({ origin: null });
  });
  it('refresh revalidates but not twice in a burst, nor while a write is settling', async () => {
    let t = 10_000;
    const f = flaky();
    const c = new SupplementController(f.api, new SupplementIntentRepository(f.storage, 'owner'), () => 'k', () => t);
    await c.initialize();
    expect(f.api.read).toHaveBeenCalledTimes(1);
    await c.refresh();
    expect(f.api.read).toHaveBeenCalledTimes(1);
    t += 2000;
    await c.refresh();
    expect(f.api.read).toHaveBeenCalledTimes(2);
  });
});

// ---------------------------------------------------------------- write barrier in the controller (final adjustments)

describe('SupplementController write barrier', () => {
  it.each([
    ['error', { status: 'unavailable', meta }],
    ['denied', { status: 'unauthorized', meta }],
  ] as unknown as [string, Awaited<ReturnType<SupplementApi['read']>>][])('a retained callback cannot send after the refresh ended in %s', async (_n, answer) => {
    const f = flaky();
    await f.controller.initialize();
    expect(f.controller.getSnapshot().load).toBe('ready');
    // The screen captured `submit` while the data was confirmed (an open Alert); the refresh then fails.
    const retained = () => f.controller.submit(archive);
    f.api.read.mockResolvedValueOnce(answer);
    await f.controller.load();
    expect(f.controller.getSnapshot().load).not.toBe('ready');
    await retained();
    expect(f.api.write).not.toHaveBeenCalled();
    expect(f.map.size).toBe(0);
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', intent: null, notice: { kind: 'error' } });
  });
  it('without a confirmed catalogue nothing is sent', async () => {
    const f = flaky();
    f.api.read.mockResolvedValue({ status: 'unavailable', meta } as never);
    await f.controller.initialize();
    expect(f.controller.getSnapshot().catalog).toBeNull();
    await f.controller.submit(archive);
    expect(f.api.write).not.toHaveBeenCalled();
    expect(f.map.size).toBe(0);
  });
  it('a refresh in flight over a confirmed catalogue keeps the last confirmed data writable; a failed one does not', async () => {
    const f = flaky();
    await f.controller.initialize();
    let release!: (v: Awaited<ReturnType<SupplementApi['read']>>) => void;
    f.api.read.mockImplementationOnce(() => new Promise(r => { release = r; }));
    const refreshing = f.controller.load();
    await settle();
    expect(f.controller.getSnapshot().load).toBe('ready');
    release({ status: 'unavailable', meta } as never);
    await refreshing;
    await f.controller.submit(archive);
    expect(f.api.write).not.toHaveBeenCalled();
  });
  it('recovering the SAME stored intent stays allowed with the read down, and a confirmed receipt is not turned into a failure', async () => {
    const f = flaky();
    await f.controller.initialize();
    f.api.write.mockResolvedValueOnce(failure);
    await f.controller.submit(archive);
    expect(f.controller.getSnapshot().write).toBe('uncertain');
    f.api.read.mockResolvedValue({ status: 'unavailable', meta } as never);
    await f.controller.load();
    await f.controller.recover();
    expect(f.api.write).toHaveBeenCalledTimes(2);
    expect(f.api.write.mock.calls[1][0].idempotencyKey).toBe('k1');
    expect(f.controller.getSnapshot()).toMatchObject({ write: 'idle', intent: null, completed: { seq: 1, operation: 'archive' } });
    expect(f.map.size).toBe(0);
  });
});
