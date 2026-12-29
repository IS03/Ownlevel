import type { MobileApiClient } from '@/api/client';
import { confirmedReads, scopedReadKey } from '@/api/confirmed-read-cache';
import type { MobileApiReadResult } from '@/api/results';
import { fetchTrainingHistory, type TrainingHistorySession } from '@/api/training-history';
import { addIsoDays } from '@/home/format';
import { mondayOf } from '@/home/home-day';
import { useSharedDayRead } from '@/home/shared-home-read';
import { nutritionToday } from '@/nutrition/day-format';
import { rememberingSessions } from './recent-sessions';

/**
 * Completed sessions of one Monday–Sunday week (by the server's logDate, oldest first) plus whether the user ever trained.
 * `recent` keeps every session read on the way, newest first and also of other weeks; `historyComplete` says whether that is
 * the whole history.
 */
export type TrainingWeek = {
  weekStart: string; sessions: TrainingHistorySession[]; everTrained: boolean;
  recent: TrainingHistorySession[]; historyComplete: boolean;
};
// Only requested weeks are scanned. Never expose a partial total if this budget is exceeded.
export const TRAINING_WEEK_PAGE_BUDGET = 40;
const unavailable = { status: 'unavailable' as const, reason: 'invalid_response' as const,
  meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' as const } };

/** Newest first by endedAt: past a session that ended before the week, no older one belongs to it. */
const passed = (sessions: readonly TrainingHistorySession[], weekStart: string) => {
  const last = sessions.at(-1);
  return !!last && nutritionToday(new Date(last.endedAt)) < weekStart;
};
function weekOf(weekStart: string, recent: readonly TrainingHistorySession[], historyComplete: boolean): TrainingWeek {
  const end = addIsoDays(weekStart, 6), all = [...new Map(recent.map(session => [session.id, session])).values()];
  return { weekStart, everTrained: all.length > 0, recent: all, historyComplete,
    sessions: all.filter(session => session.logDate >= weekStart && session.logDate <= end).sort((a, b) => a.startedAt.localeCompare(b.startedAt)) };
}

/** Uses stored logDate for membership; endedAt only proves pagination has passed the week. */
export const loadTrainingWeek = (client: MobileApiClient, weekStart: string, signal?: AbortSignal) => rememberingSessions(client, () => readTrainingWeek(client, weekStart, signal));
async function readTrainingWeek(client: MobileApiClient, weekStart: string, signal?: AbortSignal): Promise<MobileApiReadResult<TrainingWeek>> {
  const recent: TrainingHistorySession[] = [];
  const cursors = new Set<string>();
  let cursor: string | null = null;
  for (let page = 0; page < TRAINING_WEEK_PAGE_BUDGET; page++) {
    const result = await fetchTrainingHistory(client, cursor, signal);
    if (result.status !== 'ok') return result;
    recent.push(...result.data.sessions);
    const next = result.data.nextCursor;
    if (!next || passed(result.data.sessions, weekStart)) return { status: 'ok', data: weekOf(weekStart, recent, !next), meta: result.meta };
    if (cursors.has(next) || signal?.aborted) return unavailable;
    cursors.add(next);
    cursor = next;
  }
  return unavailable;
}

/** Another week out of what a reading already went through; null when it did not reach past that week, never a partial one. */
export const weekWithin = (read: TrainingWeek, weekStart: string): TrainingWeek | null =>
  read.historyComplete || passed(read.recent, weekStart) ? weekOf(weekStart, read.recent, read.historyComplete) : null;

/** The one retained reading of the current week of this account and Córdoba day (`day`), shared by Inicio and Entrenar as `/home` is. */
export function sharedTrainingWeek(client: MobileApiClient, day: string) {
  const weekStart = mondayOf(day);
  return confirmedReads(client).get<TrainingWeek>('training', scopedReadKey(`week|${weekStart}`, day), signal => loadTrainingWeek(client, weekStart, signal));
}
export const useSharedTrainingWeek = (client: MobileApiClient | null, today: () => string, visible: () => boolean) =>
  useSharedDayRead(client, today, visible, sharedTrainingWeek);
