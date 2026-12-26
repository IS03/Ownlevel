import { describe, expect, it, jest } from '@jest/globals';
import type { SupplementState } from '@/supplements/controller';
import { DAY, catalog, dayOf, daySupplementOf, occurrenceOf, supplement } from '@/supplements/fixture.test-helper';
import { applyReminders, planReminders, type ReminderNotifications } from './reminder-engine';
import { defaultNoticePreferences } from './notice-preferences';
import { planSupplementReminders, supplementRemindersCategory } from './supplement-reminders';

const state = (patch: Partial<SupplementState> = {}): SupplementState => ({ load: 'ready', catalog, days: {}, write: 'idle', intent: null, notice: null, completed: null, ...patch });
const enabled = { ...defaultNoticePreferences, supplementAlerts: { [supplement.id]: true } };
const now = Date.parse(`${DAY}T00:00:00Z`);
const plan = (value: SupplementState | null, preferences = enabled) => planReminders([supplementRemindersCategory], { preferences, today: DAY, now, supplements: value });

describe('local supplement reminders', () => {
  it('plans only timed slots on eligible scheduled days; no future conditional day is guessed', () => {
    const daily = plan(state());
    expect(daily).toHaveLength(7);
    expect(daily[0]).toMatchObject({ title: 'Magnesio · Mañana', path: `/nutrition?reminderSupplement=${supplement.id}&reminderDate=${DAY}` });
    const slot = supplement.versions[0].slots[0];
    const version = { ...supplement.versions[0], frequency: 'training' as const };
    const conditional = state({ catalog: { ...catalog, supplements: [{ ...supplement, versions: [version] }] } });
    expect(plan(conditional)).toEqual([]);
    const observed = dayOf({ supplements: [daySupplementOf({ version, occurrences: [occurrenceOf({ slotKey: slot.slotKey, eligible: true, conditional: null })] })] });
    expect(plan({ ...conditional, days: { [DAY]: { load: 'ready', day: observed, outdated: false } } })).toHaveLength(1);
  });
  it('cancels a take after registration or omission and skips unknown or outdated day readings', () => {
    for (const occurrenceState of ['registered', 'skipped'] as const) {
      const day = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ state: occurrenceState })] })] });
      const planned = plan(state({ days: { [DAY]: { load: 'ready', day, outdated: false } } }));
      expect(planned.some(item => item.id.endsWith(`.${DAY}`))).toBe(false);
    }
    expect(plan(state({ days: { [DAY]: { load: 'error', day: null, outdated: false } } }))).toHaveLength(6);
    expect(plan(state({ days: { [DAY]: { load: 'ready', day: dayOf(), outdated: true } } }))).toHaveLength(6);
  });
  it('uses each future effective version, cancels on archive, and honors the general and per-supplement switches', () => {
    const later = { ...supplement.versions[0], id: '52200000-0000-4000-8000-000000000099', effectiveFrom: '2026-12-17', effectiveTo: null,
      slots: [{ ...supplement.versions[0].slots[0], localTime: '20:00', moment: 'dinner' as const }] };
    const old = { ...supplement.versions[0], effectiveTo: '2026-12-17' };
    const changed = state({ catalog: { ...catalog, supplements: [{ ...supplement, versions: [old, later] }] } });
    expect(plan(changed).find(item => item.id.endsWith('.2026-12-17'))).toMatchObject({ title: 'Magnesio · Cena', at: Date.parse('2026-12-17T23:00:00Z') });
    expect(plan(state({ catalog: { ...catalog, supplements: [{ ...supplement, archivedAt: '2026-12-15T12:00:00Z' }] } }))).toEqual([]);
    expect(plan(state(), { ...enabled, supplementRemindersEnabled: false })).toEqual([]);
    expect(plan(state(), defaultNoticePreferences)).toEqual([]);
    expect(planSupplementReminders(state({ load: 'error' }), DAY, enabled.supplementAlerts)).toEqual([]);
  });
  it('does not notify before a future first schedule and selects weekdays from that version', () => {
    const first = { ...supplement.versions[0], effectiveFrom: '2026-12-18', frequency: 'weekdays' as const, weekdays: 1 << 4 };
    const scheduled = plan(state({ catalog: { ...catalog, supplements: [{ ...supplement, versions: [first] }] } }));
    expect(scheduled.map(item => item.id.split('.').at(-1))).toEqual(['2026-12-18']);
  });
  it('replaces a scheduled notification after a time edit and cancels it after a registration', async () => {
    const pending = new Map<string, { identifier: string; content: { data: Record<string, unknown> } }>();
    const api: ReminderNotifications = {
      getAllScheduledNotificationsAsync: async () => [...pending.values()],
      cancelScheduledNotificationAsync: jest.fn<ReminderNotifications['cancelScheduledNotificationAsync']>(async id => { pending.delete(id); }),
      scheduleNotificationAsync: jest.fn<ReminderNotifications['scheduleNotificationAsync']>(async request => { pending.set(request.identifier, { identifier: request.identifier, content: { data: request.content.data } }); return request.identifier; }),
      getPermissionsAsync: async () => ({ granted: true }),
    };
    const todayPlan = plan(state()).filter(item => item.id.endsWith(`.${DAY}`));
    await applyReminders(todayPlan, api);
    const editedVersion = { ...supplement.versions[0], slots: [{ ...supplement.versions[0].slots[0], localTime: '09:30' }] };
    const edited = state({ catalog: { ...catalog, supplements: [{ ...supplement, versions: [editedVersion] }] } });
    await applyReminders(plan(edited).filter(item => item.id.endsWith(`.${DAY}`)), api);
    expect(api.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(api.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    const registeredDay = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ state: 'registered' })] })] });
    const registered = state({ days: { [DAY]: { load: 'ready', day: registeredDay, outdated: false } } });
    await applyReminders(plan(registered).filter(item => item.id.endsWith(`.${DAY}`)), api);
    expect(pending.size).toBe(0);
  });
});
