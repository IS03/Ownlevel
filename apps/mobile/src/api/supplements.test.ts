import { describe, expect, it, jest } from '@jest/globals';
import type { MobileApiClient } from './client';
import { fetchSupplementCatalog, mutateSupplement, parseSupplementCatalog, parseSupplementIntent, parseSupplementReceipt, type SupplementIntent } from './supplements';
import { catalog, foodId, revision, supplement, supplementId } from '@/supplements/fixture.test-helper';

const food = { foodId, name: 'Creatina', servingQuantity: 5, servingUnit: 'g', calories: 0.1, proteinG: null, carbsG: null, fatG: 0, precision: 'label', version: 'b'.repeat(64) };
const withFood = { ...catalog, supplements: [{ ...supplement, versions: [{ ...supplement.versions[0], nutrition: { food, quantityPerUnit: 1.5 } }] }] };

describe('supplements parsers (synthetic fixtures)', () => {
  it('accepts the catalogue and keeps missing nutrition distinct from zero values', () => {
    expect(parseSupplementCatalog(catalog)).toEqual(catalog);
    const parsed = parseSupplementCatalog(withFood)!;
    expect(parsed.supplements[0].versions[0].nutrition?.food).toMatchObject({ proteinG: null, fatG: 0, calories: 0.1 });
  });
  it.each([
    ['unknown frequency', { frequency: 'monthly' }], ['weekdays with another frequency', { weekdays: 3 }], ['custom unit without label', { unit: 'custom' }],
    ['label without custom unit', { customUnitLabel: 'sobre' }], ['slot with zero dose', { slots: [{ slotKey: supplementId, moment: 'morning', localTime: null, dose: 0, position: 0 }] }],
    ['bad time', { slots: [{ slotKey: supplementId, moment: 'morning', localTime: '25:99', dose: 1, position: 0 }] }],
    ['bad equivalence unit', { equivalence: { quantity: 1, unit: 'capsule' } }],
  ])('rejects %s: unavailable, never an empty catalogue', (_name, patch) => {
    expect(parseSupplementCatalog({ ...catalog, supplements: [{ ...supplement, versions: [{ ...supplement.versions[0], ...patch }] }] })).toBeUndefined();
  });
  it('a version without `nutrition` is not an answer: F1.1b is active and an absent link must not read as «none»', () => {
    const { nutrition: _omitted, ...legacy } = catalog.supplements[0].versions[0];
    expect(parseSupplementCatalog({ ...catalog, supplements: [{ ...supplement, versions: [legacy] }] })).toBeUndefined();
    expect(parseSupplementCatalog({ ...catalog, supplements: [{ ...supplement, versions: [{ ...legacy, nutrition: undefined }] }] })).toBeUndefined();
  });
  it.each(['2026-99-99', '2026-02-30', '9999-13-45', '0000-00-00', '2026-1-1', 'not a date', 20261215])('an impossible date (%s) is refused without throwing', bad => {
    expect(() => parseSupplementCatalog({ ...catalog, today: bad })).not.toThrow();
    expect(parseSupplementCatalog({ ...catalog, today: bad })).toBeUndefined();
    expect(() => parseSupplementCatalog({ ...catalog, supplements: [{ ...supplement, versions: [{ ...supplement.versions[0], effectiveFrom: bad }] }] })).not.toThrow();
    expect(parseSupplementCatalog({ ...catalog, supplements: [{ ...supplement, versions: [{ ...supplement.versions[0], effectiveTo: bad }] }] })).toBeUndefined();
    expect(parseSupplementIntent({ operation: 'create', idempotencyKey: 'k', name: 'A', iconKey: 'pill', effectiveFrom: bad, schedule: { frequency: 'daily', weekdays: null, unit: 'g', customUnitLabel: null, equivalence: null, slots: [] } })).toBeUndefined();
  });
  it('rejects malformed catalogues', () => {
    for (const bad of [null, [], { ...catalog, today: '2026-02-30' }, { ...catalog, orderRevision: 'short' }, { ...catalog, supplements: [supplement, supplement] },
      { ...catalog, supplements: [{ ...supplement, iconKey: 'star' }] }]) expect(parseSupplementCatalog(bad)).toBeUndefined();
  });
  it('a receipt must answer the operation and the supplement that were sent', () => {
    const edit: SupplementIntent = { operation: 'edit', idempotencyKey: 'k1', supplementId, expectedUpdatedAt: supplement.updatedAt, name: 'Magnesio', iconKey: 'capsule' };
    expect(parseSupplementReceipt({ status: 'saved', supplement }, edit)).toEqual({ operation: 'edit', supplement });
    expect(parseSupplementReceipt({ status: 'created', supplement }, edit)).toBeUndefined();
    expect(parseSupplementReceipt({ status: 'saved', supplement: { ...supplement, id: '52200000-0000-4000-8000-000000000009' } }, edit)).toBeUndefined();
    const del: SupplementIntent = { operation: 'delete', idempotencyKey: 'k2', supplementId, expectedUpdatedAt: supplement.updatedAt, confirmation: 'Magnesio' };
    expect(parseSupplementReceipt({ status: 'deleted', supplementId }, del)).toEqual({ operation: 'delete', supplementId });
    expect(parseSupplementReceipt({ status: 'deleted', supplementId: secondOf(supplementId) }, del)).toBeUndefined();
    const reorder: SupplementIntent = { operation: 'reorder', idempotencyKey: 'k3', order: [supplementId], expectedOrderRevision: revision };
    expect(parseSupplementReceipt({ status: 'saved', orderRevision: revision, order: [supplementId] }, reorder)).toEqual({ operation: 'reorder', orderRevision: revision });
    expect(parseSupplementReceipt({ status: 'saved' }, reorder)).toBeUndefined();
  });
  it('a persisted intent round-trips and anything else is refused', () => {
    const intent: SupplementIntent = { operation: 'schedule', idempotencyKey: 'supplement:1:a', supplementId, expectedUpdatedAt: supplement.updatedAt, effectiveFrom: '2026-12-16',
      schedule: { frequency: 'weekdays', weekdays: 5, unit: 'custom', customUnitLabel: 'sobre', equivalence: null,
        slots: [{ slotKey: null, moment: 'pre_workout', localTime: null, dose: 1.5 }], nutrition: { foodId, foodVersion: 'b'.repeat(64), quantityPerUnit: 2 } } };
    expect(parseSupplementIntent(JSON.parse(JSON.stringify(intent)))).toEqual(intent);
    expect(parseSupplementIntent({ ...intent, idempotencyKey: 'has space' })).toBeUndefined();
    expect(parseSupplementIntent({ ...intent, operation: 'wipe' })).toBeUndefined();
    expect(parseSupplementIntent({ ...intent, schedule: { ...intent.schedule, nutrition: { keep: true, extra: 1 } } })).toBeUndefined();
  });
});

const secondOf = (id: string) => id.slice(0, -1) + '9';

describe('supplements adapter', () => {
  const client = () => {
    const read = jest.fn(async (o: { path: string; parse: (v: unknown) => unknown }) => ({ status: 'ok', data: o.parse(catalog) }));
    const request = jest.fn(async (o: { parse: (v: unknown) => unknown }) => ({ status: 'ok', data: o.parse(null) }));
    return { read, request, api: { read, request } as unknown as MobileApiClient };
  };
  it('reads the catalogue from the Mobile API path with the strict parser', async () => {
    const c = client();
    await fetchSupplementCatalog(c.api);
    expect(c.read.mock.calls[0][0].path).toBe('/api/mobile/v1/supplements');
    expect(c.read.mock.calls[0][0].parse(catalog)).toEqual(catalog);
    expect(c.read.mock.calls[0][0].parse({ ...catalog, today: 'x' })).toBeUndefined();
  });
  it.each([
    [{ operation: 'create', idempotencyKey: 'k', name: 'A', iconKey: 'pill', effectiveFrom: '2026-12-15', schedule: { frequency: 'daily', weekdays: null, unit: 'g', customUnitLabel: null, equivalence: null, slots: [], nutrition: null } }, 'POST', '/api/mobile/v1/supplements', ['idempotencyKey', 'name', 'iconKey', 'effectiveFrom', 'schedule']],
    [{ operation: 'edit', idempotencyKey: 'k', supplementId, expectedUpdatedAt: 't', name: 'A', iconKey: 'pill' }, 'PATCH', `/api/mobile/v1/supplements/${supplementId}`, ['idempotencyKey', 'expectedUpdatedAt', 'name', 'iconKey']],
    [{ operation: 'archive', idempotencyKey: 'k', supplementId, expectedUpdatedAt: 't' }, 'POST', `/api/mobile/v1/supplements/${supplementId}/archive`, ['idempotencyKey', 'expectedUpdatedAt']],
    [{ operation: 'restore', idempotencyKey: 'k', supplementId, expectedUpdatedAt: 't' }, 'POST', `/api/mobile/v1/supplements/${supplementId}/restore`, ['idempotencyKey', 'expectedUpdatedAt']],
    [{ operation: 'delete', idempotencyKey: 'k', supplementId, expectedUpdatedAt: 't', confirmation: 'A' }, 'DELETE', `/api/mobile/v1/supplements/${supplementId}`, ['idempotencyKey', 'expectedUpdatedAt', 'confirmation']],
    [{ operation: 'reorder', idempotencyKey: 'k', order: [supplementId], expectedOrderRevision: revision }, 'POST', '/api/mobile/v1/supplements/order', ['idempotencyKey', 'order', 'expectedOrderRevision']],
  ] as unknown as [SupplementIntent, string, string, string[]][])('%#: routes %s with only the fields the contract accepts', async (intent, method, path, keys) => {
    const c = client();
    await mutateSupplement(c.api, intent);
    const call = c.request.mock.calls[0][0] as unknown as { method: string; path: string; body: Record<string, unknown> };
    expect(call.method).toBe(method);
    expect(call.path).toBe(path);
    expect(Object.keys(call.body).sort()).toEqual([...keys].sort());
  });
  it('schedule changes carry the explicit nutrition decision and never the userId', async () => {
    const c = client();
    await mutateSupplement(c.api, { operation: 'schedule', idempotencyKey: 'k', supplementId, expectedUpdatedAt: 't', effectiveFrom: '2026-12-16',
      schedule: { frequency: 'daily', weekdays: null, unit: 'g', customUnitLabel: null, equivalence: null, slots: [], nutrition: { keep: true } } });
    const call = c.request.mock.calls[0][0] as unknown as { path: string; body: Record<string, unknown> };
    expect(call.path).toBe(`/api/mobile/v1/supplements/${supplementId}/schedule`);
    expect(call.body.schedule).toMatchObject({ nutrition: { keep: true } });
    expect(JSON.stringify(call.body)).not.toMatch(/userId|user_id/);
  });
});
