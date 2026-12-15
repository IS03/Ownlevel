import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import type { DayEntry, SupplementController, SupplementState } from './controller';
import { useOptionalSupplements } from './provider';

/**
 * The day a surface shows, from the single controller: it is watched (so the app coming back refreshes it) and revalidated
 * when the surface gains focus. Two surfaces on the same day share one read: the controller reuses a recent confirmed one.
 */
export function useSupplementDay(date: string): { controller: SupplementController | null; state: SupplementState; entry: DayEntry | undefined } {
  const { controller, state } = useOptionalSupplements();
  useEffect(() => controller?.watchDay(date), [controller, date]);
  useFocusEffect(useCallback(() => { void controller?.refreshDay(date); }, [controller, date]));
  return { controller, state, entry: state.days[date] };
}

/**
 * Runs `onInvalidate` once for each confirmed write that created, linked, corrected or removed a meal, so Nutrición and Inicio
 * (which keep their own reads) load it again. The provider already invalidated the shared read cache by then.
 */
export function useSupplementNutritionSync(onInvalidate: () => void) {
  const { state } = useOptionalSupplements();
  const seen = useRef(state.completed?.seq ?? 0);
  const callback = useRef(onInvalidate);
  useEffect(() => { callback.current = onInvalidate; });
  const completed = state.completed;
  useEffect(() => {
    if (!completed || completed.seq <= seen.current) return;
    seen.current = completed.seq;
    if (completed.nutritionTouched) callback.current();
  }, [completed]);
}

/** What a surface (Inicio, Nutrición) needs to show the day: the shared controller, its state and that day's reading. */
export type SupplementSurface = { controller: SupplementController | null; state: SupplementState; entry: DayEntry | undefined; date: string };
export function useSupplementSurface(date: string): SupplementSurface {
  const { controller, state, entry } = useSupplementDay(date);
  return { controller, state, entry, date };
}
