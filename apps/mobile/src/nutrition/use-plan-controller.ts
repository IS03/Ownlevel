import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import type { MobileApiClient } from '@/api/client';
import { changePlanned, createPlan, eatPlanned, fetchPlannedMeals, undoPlan } from '@/api/nutrition-plan';
import { useCachedRead } from '@/api/use-cached-read';
import { PlanController, type PlanState } from './plan-controller';
import { PlanRepository } from './plan-storage';
export function usePlanController(client: MobileApiClient | null, userId: string, invalidate: () => void) {
  const [current, setCurrent] = useState<{ client: MobileApiClient; userId: string; controller: PlanController; state: PlanState } | null>(null);
  useEffect(() => {
    if (!client) return;
    const lifetime = new AbortController(), { signal } = lifetime;
    const controller = new PlanController({ create: intent => createPlan(client, intent, signal), change: intent => changePlanned(client, intent, signal),
      eat: intent => eatPlanned(client, intent, signal), undo: intent => undoPlan(client, intent, signal) }, new PlanRepository(AsyncStorage, userId), invalidate);
    const unsubscribe = controller.subscribe(() => setCurrent({ client, userId, controller, state: controller.getSnapshot() }));
    void controller.initialize();
    return () => { unsubscribe(); controller.dispose(); lifetime.abort(); };
  }, [client, userId, invalidate]);
  return current?.client === client && current.userId === userId ? current : null;
}
/** What is planned for a day: its own reading, never mixed into the day's meals. */
export function usePlannedMeals(client: MobileApiClient | null, date: string) {
  const load = useCallback((c: MobileApiClient, signal: AbortSignal, background?: boolean) => fetchPlannedMeals(c, date, signal, background), [date]);
  const { state, refresh, reload } = useCachedRead(client, 'nutrition-plan', date, load);
  const meals = state.status === 'ready' ? state.current.data.meals : state.status === 'unavailable' ? state.previous?.data.meals : undefined;
  return { meals, fresh: state.status === 'ready', failed: state.status !== 'ready' && state.status !== 'loading', refresh, reload };
}
