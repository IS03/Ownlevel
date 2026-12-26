import { BODY_MEASURES, BODY_WEIGHT } from '@/notices/body-reminders';
import { CLOSE_DAY } from '@/notices/close-day';
import { MEAL_MOMENTS, mealReminderId } from '@/notices/meal-reminders';
import { MUSCLES } from '@/notices/muscle-reminders';
import { remindersPaused, type NoticePreferences } from '@/notices/notice-preferences';
import { TRAINING_DAYS, TRAINING_RETURN } from '@/notices/training-reminders';
import { WEEKLY } from '@/notices/weekly-reminder';

export const noticeGroups = {
  meals: [CLOSE_DAY, ...MEAL_MOMENTS.map(mealReminderId)],
  supplements: ['supplements'],
  training: [TRAINING_DAYS, TRAINING_RETURN],
  body: [BODY_WEIGHT, BODY_MEASURES],
  progress: [WEEKLY, MUSCLES],
};
const allReminders = Object.values(noticeGroups).flat();

export function enabledReminders(preferences: NoticePreferences, ids: readonly string[] = allReminders) {
  return ids.filter(id => id === 'supplements'
    ? preferences.supplementRemindersEnabled && Object.values(preferences.supplementAlerts).some(Boolean)
    : preferences.reminders[id]?.enabled).length;
}

export function enabledReminderLabel(count: number) {
  return count === 1 ? '1 recordatorio habilitado' : `${count} recordatorios habilitados`;
}

export function noticesSummary(preferences: NoticePreferences, now = Date.now()) {
  const count = enabledReminderLabel(enabledReminders(preferences));
  return remindersPaused(preferences, now) ? `${count} · recordatorios pausados` : count;
}

/**
 * Which muscle groups the reminder watches, named in the list's own order (#785): the chips alone left it unclear whether a group
 * was on. Says nothing about which group triggered a past notice.
 */
export function chosenMuscleGroupsText(chosen: readonly string[], options: readonly { value: string; label: string }[]): string {
  const names = options.filter(option => chosen.includes(option.value)).map(option => option.label);
  if (!names.length) return 'Ninguno elegido.';
  if (names.length === 1) return `Elegido: ${names[0]}.`;
  return `Elegidos: ${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}.`;
}
