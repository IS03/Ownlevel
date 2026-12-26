import type { DayEntry, SupplementState } from '@/supplements/controller';
import { momentLabels, versionAt } from '@/supplements/model';
import { cordobaTime } from './close-day';
import type { PlannedReminder, ReminderCategory } from './reminder-engine';

const addDays = (date: string, offset: number) => { const day = new Date(`${date}T12:00:00Z`); day.setUTCDate(day.getUTCDate() + offset); return day.toISOString().slice(0, 10); };
const weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
const activeDay = (entry: DayEntry | undefined) => entry?.load === 'ready' && !entry.outdated && entry.day ? entry.day : null;

/** One plan from confirmed catalogue and day readings. An unknown conditional day never becomes a guessed workout/rest day. */
export function planSupplementReminders(state: SupplementState | null, today: string, alerts: Record<string, boolean>): PlannedReminder[] {
  if (state?.load !== 'ready' || !state.catalog) return [];
  const plan: PlannedReminder[] = [];
  for (const supplement of state.catalog.supplements) {
    if (supplement.archivedAt || !alerts[supplement.id]) continue;
    for (let offset = 0; offset < 7; offset++) {
      const date = addDays(today, offset);
      const version = versionAt(supplement, date);
      if (!version || version.frequency === 'occasional') continue;
      if (version.frequency === 'weekdays' && ((version.weekdays ?? 0) & (1 << weekday(date))) === 0) continue;
      const entry = state.days[date];
      // A stale or failed reading cannot certify that an already registered take still needs an alert.
      if (entry && !activeDay(entry)) continue;
      const observed = activeDay(entry)?.supplements.find(item => item.id === supplement.id);
      if (entry && !observed) continue;
      for (const slot of version.slots) {
        if (!slot.localTime) continue;
        const occurrence = observed?.occurrences.find(item => item.slotKey === slot.slotKey);
        if (version.frequency === 'training' || version.frequency === 'rest') {
          if (!occurrence?.eligible || occurrence.conditional !== null) continue;
        }
        if (observed && (!occurrence || occurrence.state !== 'unregistered' || !occurrence.eligible)) continue;
        const [hour, minute] = slot.localTime.split(':').map(Number);
        plan.push({ id: `supplement.${supplement.id}.${slot.slotKey}.${date}`, at: cordobaTime(date, hour, minute),
          title: `${supplement.name} · ${momentLabels[slot.moment]}`,
          path: `/nutrition?reminderSupplement=${supplement.id}&reminderDate=${date}` });
      }
    }
  }
  return plan;
}

export const supplementRemindersCategory: ReminderCategory = {
  id: 'supplements',
  plan: ({ preferences, today, supplements }) => preferences.supplementRemindersEnabled
    ? planSupplementReminders(supplements ?? null, today, preferences.supplementAlerts) : [],
};
