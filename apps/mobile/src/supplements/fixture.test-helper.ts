import type { Supplement, SupplementCatalog, SupplementVersion } from '@/api/supplements';

export const supplementId = '52200000-0000-4000-8000-000000000001';
export const secondId = '52200000-0000-4000-8000-000000000002';
export const slotKey = '52200000-0000-4000-8000-0000000000a1';
export const foodId = '52200000-0000-4000-8000-0000000000f1';
export const revision = 'a'.repeat(64);

export const version: SupplementVersion = {
  id: '52200000-0000-4000-8000-0000000000b1', effectiveFrom: '2026-12-01', effectiveTo: null, frequency: 'daily', weekdays: null, unit: 'capsule',
  customUnitLabel: null, equivalence: { quantity: 500, unit: 'mg' }, nutrition: null,
  slots: [{ slotKey, moment: 'morning', localTime: '08:30', dose: 2, position: 0 }],
};
export const supplement: Supplement = {
  id: supplementId, name: 'Magnesio', iconKey: 'capsule', sortOrder: 0, archivedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.123456Z', versions: [version],
};
export const catalog: SupplementCatalog = { today: '2026-12-15', orderRevision: revision, supplements: [supplement] };
export const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
export const failure = { status: 'unavailable' as const, reason: 'network' as const, meta: { ...meta, httpStatus: null, outcome: 'unavailable' as const } };
