import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { MobileApiClient } from '@/api/client';
import { ApiResourceController, shouldRefreshOnForeground, type ApiResourceState } from '@/api/resource';
import { fetchMobileTraining, type MobileTrainingResponse } from '@/api/training';
import type { TrainingHistorySession } from '@/api/training-history';
import type { WriteDomain } from '@/api/confirmed-read-cache';
import { HOME_READ_DOMAINS } from '@/home/home-data';
import { homeResource } from '@/home/home-resource';
import type { TrainingWeek } from './training-week';

export const HUB_CACHE_TTL = 30_000;
const unavailable = { status: 'unavailable' as const, reason: 'invalid_response' as const,
  meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' as const } };

export function shiftHubMonth(month: string, delta: number): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + delta, 1)).toISOString().slice(0, 7);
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
 * `/home` and the week are not here: they are the retained readings shared with Inicio (useSharedHomeRead, useSharedTrainingWeek).
 */
export class TrainingHubCache {
  readonly months = new Map<string, ApiResourceController<MobileTrainingResponse>>();

  constructor(private readonly client: MobileApiClient | null) {}

  month(key: string) {
    let resource = this.months.get(key);
    if (!resource) {
      resource = new ApiResourceController(signal => this.client ? fetchMobileTraining(this.client, key, signal) : Promise.resolve(unavailable));
      this.months.set(key, resource);
    }
    return resource;
  }

  dispose() {
    this.months.forEach(resource => resource.dispose());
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

/**
 * Sessions of the current/previous month already read with the week (`recent`: an unbroken run of the history from the newest, so
 * a routine found there has its latest one); no recency history request.
 */
export function observedSessions(week: TrainingWeek | undefined, today: string): TrainingHistorySession[] {
  const first = `${shiftHubMonth(today.slice(0, 7), -1)}-01`;
  return (week?.recent ?? []).filter(session => session.logDate >= first && session.logDate <= today);
}

export function hubWeekTotals(week: TrainingWeek): { sessions: number; sets: number } {
  return { sessions: week.sessions.length, sets: week.sessions.reduce((sum, session) => sum + session.completedSets, 0) };
}
