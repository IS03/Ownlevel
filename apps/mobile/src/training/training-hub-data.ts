import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { MobileApiClient } from '@/api/client';
import { ApiResourceController, shouldRefreshOnForeground, type ApiResourceState } from '@/api/resource';
import type { MobileApiReadResult } from '@/api/results';
import { fetchMobileTraining, type MobileTrainingResponse } from '@/api/training';
import { fetchTrainingHistory, type TrainingHistorySession } from '@/api/training-history';
import type { WriteDomain } from '@/api/confirmed-read-cache';
import { HOME_READ_DOMAINS } from '@/home/home-data';
import { homeResource } from '@/home/home-resource';
import { addIsoDays } from '@/home/format';
import { mondayOf } from '@/home/home-day';
import { nutritionToday } from '@/nutrition/day-format';
import { rememberingSessions } from './recent-sessions';

/** `recent`: every session read on the way, newest first, also those of other weeks (as HomeTrainingWeek). */
export type HubWeek = { start: string; end: string; sessions: TrainingHistorySession[]; recent: TrainingHistorySession[] };
export const HUB_CACHE_TTL = 30_000;
// Only requested weeks are scanned. Never expose a partial total if this budget is exceeded.
export const HUB_WEEK_PAGE_BUDGET = 40;
const unavailable = { status: 'unavailable' as const, reason: 'invalid_response' as const,
  meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' as const } };

export function shiftHubMonth(month: string, delta: number): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + delta, 1)).toISOString().slice(0, 7);
}

/** Uses stored logDate for membership; endedAt only proves pagination has passed the week. */
export const loadHubWeek = (client: MobileApiClient, start: string, signal?: AbortSignal) => rememberingSessions(client, () => readHubWeek(client, start, signal));
async function readHubWeek(client: MobileApiClient, start: string, signal?: AbortSignal): Promise<MobileApiReadResult<HubWeek>> {
  const end = addIsoDays(start, 6);
  const sessions = new Map<string, TrainingHistorySession>();
  const recent: TrainingHistorySession[] = [];
  const cursors = new Set<string>();
  let cursor: string | null = null;
  for (let page = 0; page < HUB_WEEK_PAGE_BUDGET; page++) {
    const result = await fetchTrainingHistory(client, cursor, signal);
    if (result.status !== 'ok') return result;
    recent.push(...result.data.sessions);
    for (const session of result.data.sessions) {
      if (session.logDate >= start && session.logDate <= end) sessions.set(session.id, session);
    }
    const last = result.data.sessions.at(-1);
    const next = result.data.nextCursor;
    if (!next || (last && nutritionToday(new Date(last.endedAt)) < start)) {
      return { status: 'ok', data: { start, end, recent, sessions: [...sessions.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt)) }, meta: result.meta };
    }
    if (cursors.has(next) || signal?.aborted) return unavailable;
    cursors.add(next);
    cursor = next;
  }
  return unavailable;
}

/**
 * The write domains each hub read depends on: `/home` as on Home; the month (`/training`: training days, routines,
 * exercises, initial plan, active session) and the weeks (training history) only on training writes.
 */
export const HUB_READ_DOMAINS = {
  home: HOME_READ_DOMAINS.home,
  month: ['training'],
  week: ['training'],
} as const satisfies Record<string, readonly WriteDomain[]>;

/**
 * Screen-scoped cache of the training-only reads: never shared between users, and disposed when its client changes.
 * `/home` is not here: it is the retained reading shared with Inicio (useSharedHomeRead, #303 C2).
 */
export class TrainingHubCache {
  readonly months = new Map<string, ApiResourceController<MobileTrainingResponse>>();
  readonly weeks = new Map<string, ApiResourceController<HubWeek>>();

  constructor(private readonly client: MobileApiClient | null) {}

  month(key: string) {
    let resource = this.months.get(key);
    if (!resource) {
      resource = new ApiResourceController(signal => this.client ? fetchMobileTraining(this.client, key, signal) : Promise.resolve(unavailable));
      this.months.set(key, resource);
    }
    return resource;
  }

  week(date: string) {
    const key = mondayOf(date);
    let resource = this.weeks.get(key);
    if (!resource) {
      resource = new ApiResourceController(signal => this.client ? loadHubWeek(this.client, key, signal) : Promise.resolve(unavailable));
      this.weeks.set(key, resource);
    }
    return resource;
  }

  /** Only observed calendar weeks of the current/previous month; no recency history request. */
  observedSessions(today: string): TrainingHistorySession[] {
    const first = `${shiftHubMonth(today.slice(0, 7), -1)}-01`;
    const sessions = new Map<string, TrainingHistorySession>();
    for (const resource of this.weeks.values()) {
      const data = homeResource(resource.getSnapshot()).data;
      for (const session of data?.sessions ?? []) {
        if (session.logDate >= first && session.logDate <= today) sessions.set(session.id, session);
      }
    }
    return [...sessions.values()];
  }

  dispose() {
    this.months.forEach(resource => resource.dispose());
    this.weeks.forEach(resource => resource.dispose());
  }
}

/** Not confirmed yet, failed, or confirmed longer than the hub window ago. */
export function hubReadExpired(resource: { getSnapshot(): ApiResourceState<unknown> }, now = Date.now()) {
  const snapshot = resource.getSnapshot();
  return snapshot.status !== 'ready' || now - snapshot.current.confirmedAt >= HUB_CACHE_TTL;
}

/** `visible`: the hub stays mounted as a tab; hidden, it skips the foreground read and its next focus catches up. */
export function useHubRead<T>(resource: ApiResourceController<T>, visible: () => boolean = () => true) {
  const state = useSyncExternalStore(resource.subscribe.bind(resource), resource.getSnapshot.bind(resource), resource.getSnapshot.bind(resource));
  const visibleRef = useRef(visible);
  useEffect(() => { visibleRef.current = visible; });
  useEffect(() => {
    if (hubReadExpired(resource)) void resource.refresh('initial');
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', next => {
      if (shouldRefreshOnForeground(previous, next) && visibleRef.current()) void resource.refresh('foreground');
      previous = next;
    });
    return () => subscription.remove();
  }, [resource]);
  return homeResource(state);
}

export function hubRoutineMetadata(exerciseCount: number, routineId: string, sessions: TrainingHistorySession[], today: string): string {
  const base = `${exerciseCount} ${exerciseCount === 1 ? 'ejercicio' : 'ejercicios'}`;
  const latest = sessions.filter(session => session.routineId === routineId).sort((a, b) => b.logDate.localeCompare(a.logDate))[0];
  if (!latest) return base;
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${latest.logDate}T12:00:00Z`)) / 86_400_000);
  return `${base} · ${days === 0 ? 'hoy' : days === 1 ? 'última ayer' : `última hace ${days} días`}`;
}

export function hubWeekTotals(week: HubWeek): { sessions: number; sets: number } {
  return { sessions: week.sessions.length, sets: week.sessions.reduce((sum, session) => sum + session.completedSets, 0) };
}
