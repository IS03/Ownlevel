import { defaultMuscles, MUSCLES } from '@/notices/muscle-reminders';
import { remindersPaused, type NoticePreferences } from '@/notices/notice-preferences';
import { MUSCLE_GROUP_OPTIONS } from '@/training/exercise-library-model';

/**
 * #785 · Which groups of Progreso › Músculos the «Grupos musculares» reminder watches, read from the preferences of Avisos. Only
 * reads: choosing them stays there. Off or with none chosen there is nothing to mark.
 */
export function watchedMuscles(preferences: NoticePreferences): ReadonlySet<string> {
  const setting = preferences.reminders[MUSCLES];
  return new Set(setting?.enabled ? setting.groups : []);
}

const list = (names: readonly string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
/** What the bell means, naming the chosen groups this list does not show (Cardio is never a row); null without any. */
export function watchedNote(preferences: NoticePreferences, shown: readonly string[], now = Date.now()): { marked: boolean; text: string } | null {
  const watched = watchedMuscles(preferences);
  if (!watched.size) return null;
  const marked = shown.some(key => watched.has(key)), days = preferences.reminders[MUSCLES]?.afterDays ?? defaultMuscles.afterDays;
  const others = list(MUSCLE_GROUP_OPTIONS.filter(option => watched.has(option.value) && !shown.includes(option.value)).map(option => option.label));
  if (!marked && !others) return null;
  return { marked, text: [marked ? `En tus avisos a los ${days} días sin series.` : null, others ? `${marked ? 'También' : 'Tus avisos'} incluyen ${others}.` : null,
    remindersPaused(preferences, now) ? 'Están pausados.' : null].filter(Boolean).join(' ') };
}
