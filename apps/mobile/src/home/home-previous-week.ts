import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';

import { useMobileApi } from '@/api';
import type { MobileApiClient } from '@/api/client';
import type { NutritionReport } from '@/api/nutrition-report';
import { fetchProgressPreviousHabitWeek, type ProgressHabitWeek } from '@/api/progress';
import { useCachedRead } from '@/api/use-cached-read';
import { useNutritionReportResource } from '@/nutrition/report-resource';
import { loadTrainingWeek, weekWithin, type TrainingWeek } from '@/training/training-week';

import { addIsoDays } from './format';
import { homeResource, type HomeResource } from './home-resource';

/**
 * The week before, looked at from «Esta semana» (Inicio 2.0, oportunidad 15). Nothing here is read until the user chooses it: each
 * hook mounts with its page. They are retained readings: back within 30 s they answer at once, and a write that moves them reads again.
 */
type Read<T> = { resource: HomeResource<T>; retry: () => void };
const LOADING = { data: undefined, status: 'loading', confirmedAt: null } as const;

/** The readings on screen that pull-to-refresh asks for again, besides Inicio's own. */
export type PullReads = Set<() => Promise<unknown>>;
const PullContext = createContext<PullReads | null>(null);
export const HomePullProvider = PullContext.Provider;
function useReadOnPull(refresh: (() => Promise<unknown>) | null) {
  const reads = useContext(PullContext);
  useEffect(() => {
    if (!reads || !refresh) return;
    reads.add(refresh);
    return () => { reads.delete(refresh); };
  }, [reads, refresh]);
}

/** Out of the history Inicio already read when it goes past that week; only otherwise, a reading of its own. */
export function usePreviousTraining(current: HomeResource<TrainingWeek>, weekStart: string, onRetry: () => void): Read<TrainingWeek> {
  const { client } = useMobileApi();
  const start = addIsoDays(weekStart, -7), { data } = current;
  const within = useMemo(() => data?.weekStart === weekStart ? weekWithin(data, start) : null, [data, start, weekStart]);
  const ask = !within && current.status !== 'loading';
  const load = useCallback((c: MobileApiClient, signal: AbortSignal) => loadTrainingWeek(c, start, signal), [start]);
  const { state, refresh } = useCachedRead(ask ? client : null, 'training', `week|${start}`, load);
  useReadOnPull(ask ? refresh : null);
  return within ? { resource: { ...current, data: within }, retry: onRetry }
    : { resource: ask ? homeResource(state) : LOADING, retry: () => { void refresh(); } };
}

export function usePreviousNutrition(weekStart: string): Read<NutritionReport> {
  const { client } = useMobileApi();
  const { state, refresh } = useNutritionReportResource(client, { period: 'custom', from: addIsoDays(weekStart, -7), to: addIsoDays(weekStart, -1) });
  useReadOnPull(refresh);
  return { resource: homeResource(state), retry: () => { void refresh(); } };
}

export function usePreviousHabits(weekStart: string): Read<ProgressHabitWeek> {
  const { client } = useMobileApi();
  const start = addIsoDays(weekStart, -7);
  const load = useCallback((c: MobileApiClient, signal: AbortSignal) => fetchProgressPreviousHabitWeek(c, start, signal), [start]);
  const { state, refresh } = useCachedRead(client, 'metrics', `habit-week|${start}`, load);
  useReadOnPull(refresh);
  return { resource: homeResource(state), retry: () => { void refresh(); } };
}
