import type { Supplement, SupplementCatalog, SupplementVersion } from '@/api/supplements';
import type { DayOccurrence, DaySupplement, SupplementDay, SupplementEvent } from '@/api/supplements-day';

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

// ----------------------------------------------------------------------------------------------- daily log (F1.2b)

export const eventId = '52200000-0000-4000-8000-0000000000e1';
export const operationId = '52200000-0000-4000-8000-0000000000c1';
export const mealId = '52200000-0000-4000-8000-0000000000d1';
export const occRevision = 'b'.repeat(64);
export const dayRevision = 'c'.repeat(64);
export const DAY = '2026-12-15';

export const eventOf = (patch: Partial<SupplementEvent> = {}): SupplementEvent => ({
  id: eventId, supplementId, date: DAY, kind: 'consume', slotKey, scheduleVersionId: version.id, quantity: 2, unit: 'capsule', customUnitLabel: null, declaredTime: null,
  timeSource: 'registered_at', context: { value: null, source: null }, operationId, voidedAt: null, createdAt: '2026-12-15T11:00:00.000Z', updatedAt: '2026-12-15T11:00:00.000001Z',
  nutrition: null, ...patch,
});
export const occurrenceOf = (patch: Partial<DayOccurrence> = {}): DayOccurrence => ({
  slotKey, moment: 'morning', localTime: '08:30', dose: 2, unit: 'capsule', customUnitLabel: null, position: 0, eligible: true, conditional: null, state: 'unregistered',
  consumed: 0, remaining: 2, skipEventId: null, events: [], revision: occRevision, countsAsAdditional: false, ...patch,
});
export const daySupplementOf = (patch: Partial<DaySupplement> = {}): DaySupplement => ({
  id: supplementId, name: 'Magnesio', iconKey: 'capsule', sortOrder: 0, archivedAt: null, updatedAt: supplement.updatedAt, scheduleRevision: revision, version,
  occurrences: [occurrenceOf()], additional: [], consumedByUnit: [], ...patch,
});
export const dayOf = (patch: Partial<SupplementDay> = {}): SupplementDay => ({
  date: DAY, today: DAY, context: { value: null, source: null, manual: null, revision: dayRevision }, supplements: [daySupplementOf()],
  summary: { scheduled: 1, resolved: 0, registered: 0, partialOpen: 0, skipped: 0, unregistered: 1, pendingContext: 0 }, ...patch,
});
