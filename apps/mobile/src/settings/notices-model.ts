import { BODY_MEASURES, BODY_WEIGHT } from '@/notices/body-reminders';
import { CLOSE_DAY } from '@/notices/close-day';
import { MEAL_MOMENTS, mealReminderId } from '@/notices/meal-reminders';
import { MUSCLES } from '@/notices/muscle-reminders';
import { remindersPaused, type NoticePreferences } from '@/notices/notice-preferences';
import { TRAINING_DAYS, TRAINING_RETURN } from '@/notices/training-reminders';
import { WEEKLY } from '@/notices/weekly-reminder';

export const noticeGroups = {
  meals: [CLOSE_DAY, ...MEAL_MOMENTS.map(mealReminderId)],
  training: [TRAINING_DAYS, TRAINING_RETURN],
  body: [BODY_WEIGHT, BODY_MEASURES],
  progress: [WEEKLY, MUSCLES],
};
const allReminders = Object.values(noticeGroups).flat();

export function enabledReminders(preferences: NoticePreferences, ids: readonly string[] = allReminders) {
  return ids.filter(id => preferences.reminders[id]?.enabled).length;
}

export function enabledReminderLabel(count: number) {
  return count === 1 ? '1 recordatorio habilitado' : `${count} recordatorios habilitados`;
}

export function noticesSummary(preferences: NoticePreferences, now = Date.now()) {
  const count = enabledReminderLabel(enabledReminders(preferences));
  return remindersPaused(preferences, now) ? `${count} · recordatorios pausados` : count;
}
