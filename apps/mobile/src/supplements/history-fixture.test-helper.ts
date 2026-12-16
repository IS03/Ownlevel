// Synthetic history answers. The metrics come from the server's own aggregation, so a fixture cannot claim totals its days do not hold.
import { aggregateSupplementDays } from '../../../../src/lib/supplements/history';
import type { HistoryDay, HistoryVersion, SupplementHistory } from '@/api/supplements-history';
import { slotKey, supplementId, version } from './fixture.test-helper';

export const historyVersion: HistoryVersion = {
  id: version.id, effectiveFrom: '2026-11-01', effectiveTo: null, frequency: 'daily', weekdays: null, unit: 'capsule', customUnitLabel: null,
  equivalence: { quantity: 500, unit: 'mg' }, slots: [{ slotKey, moment: 'morning', localTime: '08:30', dose: 2, position: 0 }],
};

const counts = (patch: Partial<HistoryDay['occurrences']> = {}): HistoryDay['occurrences'] => {
  const o = { registered: 0, partialOpen: 0, partialRemainderSkipped: 0, skipped: 0, unregistered: 0, pendingContext: 0, ...patch };
  return { ...o, eligible: o.registered + o.partialOpen + o.partialRemainderSkipped + o.skipped + o.unregistered };
};
const capsules = (quantity: number, state: 'recorded' | 'partial' | 'zero') => ({ unit: 'capsule' as const, customUnitLabel: null, quantity, state });
const base = (date: string): HistoryDay => ({
  date, versionId: historyVersion.id, status: 'unknown', context: null, occurrences: counts({ unregistered: 1 }),
  consumedOnSchedule: false, consumedOffSchedule: false, events: 0, amounts: [],
});

export const dayKinds = {
  unknown: (date: string): HistoryDay => base(date),
  complete: (date: string): HistoryDay => ({ ...base(date), status: 'complete', occurrences: counts({ registered: 1 }), consumedOnSchedule: true, events: 1, amounts: [capsules(2, 'recorded')] }),
  partial: (date: string): HistoryDay => ({ ...base(date), status: 'partial', occurrences: counts({ partialOpen: 1 }), consumedOnSchedule: true, events: 1, amounts: [capsules(1, 'partial')] }),
  partialClosed: (date: string): HistoryDay => ({ ...base(date), status: 'partial', occurrences: counts({ partialRemainderSkipped: 1 }), consumedOnSchedule: true, events: 2, amounts: [capsules(1, 'recorded')] }),
  partlySkipped: (date: string): HistoryDay => ({ ...base(date), status: 'partial', occurrences: counts({ skipped: 1, unregistered: 1 }), events: 1 }),
  skipped: (date: string): HistoryDay => ({ ...base(date), status: 'skipped', occurrences: counts({ skipped: 1 }), events: 1, amounts: [capsules(0, 'zero')] }),
  notScheduled: (date: string): HistoryDay => ({ ...base(date), status: 'none', occurrences: counts() }),
  outside: (date: string): HistoryDay => ({ ...base(date), versionId: null, status: 'none', occurrences: counts() }),
  pending: (date: string): HistoryDay => ({ ...base(date), status: 'conditional', occurrences: counts({ pendingContext: 1 }) }),
  additional: (date: string): HistoryDay => ({ ...base(date), status: 'out_of_schedule', occurrences: counts(), consumedOffSchedule: true, events: 1, amounts: [capsules(1, 'recorded')] }),
  completeWithExtra: (date: string): HistoryDay => ({ ...base(date), status: 'complete', occurrences: counts({ registered: 1 }), consumedOnSchedule: true, consumedOffSchedule: true, events: 2, amounts: [capsules(3, 'recorded')] }),
};

const addDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** A well-formed answer for `from`–`to` read on `today`: every civil day up to today, unknown unless given. */
export function historyOf({ from = '2026-12-01', to = '2026-12-31', today = '2026-12-15', days = [], id = supplementId, name = 'Magnesio', archivedAt = null, versions = [historyVersion] }:
  { from?: string; to?: string; today?: string; days?: HistoryDay[]; id?: string; name?: string; archivedAt?: string | null; versions?: HistoryVersion[] } = {}): SupplementHistory {
  const through = from > today ? null : to < today ? to : today;
  const given = new Map(days.map(day => [day.date, day]));
  const all: HistoryDay[] = [];
  if (through !== null) for (let date = from; date <= through; date = addDay(date)) all.push(given.get(date) ?? base(date));
  return {
    today, from, to, through, includesToday: through === today, supplement: { id, name, iconKey: 'capsule', archivedAt }, versions, days: all,
    metrics: aggregateSupplementDays(all),
  };
}
