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
