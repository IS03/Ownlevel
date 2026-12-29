import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { MobileApiClient } from '@/api/client';
import type { MobileApiDeniedResult, MobileApiReadResult } from '@/api/results';
import { ApiResourceController, isDeniedRead, shouldRefreshOnForeground, type ConfirmedResourceData } from '@/api/resource';
import { confirmedReads, scopedReadKey, type ConfirmedReadCache, type ReadFamily, type RetainedRead } from '@/api/confirmed-read-cache';
import { nutritionToday } from '@/nutrition/day-format';

export type CachedReadOptions = {
  revalidateWhileOpen?: boolean;
  /**
   * While another key of the same thing loads (a period or month change), `data` keeps the last confirmed reading, marked with
   * `isPrevious`; `state` still says `loading`. Presentation only: never for operational reads nor to enable a write. It is dropped
   * on a denial (401/403), another account or sign-out (another cache), another family or `previousScope`, and any failure of the new key.
   */
  keepPrevious?: boolean;
  /** What the reading is about within its family (an exercise, a metric): a reading of something else is never kept. */
  previousScope?: string;
};
type KeptReading<T> = { cache: ConfirmedReadCache; family: ReadFamily; scope: string; entry: RetainedRead<T>; current: ConfirmedResourceData<T> };

/** Opt-in presentation reads only. Operational/CAS reads never pass through this hook. */
export function useCachedRead<T>(client: MobileApiClient | null, family: ReadFamily, key: string,
  load: (client: MobileApiClient, signal: AbortSignal, background?: boolean) => Promise<MobileApiReadResult<T>>,
  { revalidateWhileOpen = true, keepPrevious = false, previousScope = '' }: CachedReadOptions = {}) {
  const day = nutritionToday();
  const [, updateDay] = useState(day);
  const cache = client ? confirmedReads(client) : null;
  const entry = useMemo(() => cache && client ? cache.get(family, scopedReadKey(key, day), (signal, background) => load(client, signal, background)) : null, [cache, client, family, day, key, load]);
  const unavailable = useMemo(() => new ApiResourceController<T>(() => Promise.resolve({ status: 'auth_required',
    meta: { durationMs: 0, httpStatus: null, outcome: 'auth_required' } })), []);
  const resource = entry?.resource ?? unavailable;
  const subscribe = useCallback((listener: () => void) => resource.subscribe(listener), [resource]);
  const getSnapshot = useCallback(() => resource.getSnapshot(), [resource]);
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const visible = useRef(false);
  useEffect(() => {
    const detach = cache && entry ? cache.mount(entry) : () => {};
    if (cache && entry) void cache.ensure(entry, 'initial'); else void resource.refresh('initial');
    if (!revalidateWhileOpen) return detach;
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', next => {
      if (visible.current && shouldRefreshOnForeground(previous, next)) {
        const today = nutritionToday();
        if (today !== day) updateDay(today);
        else if (cache && entry) void cache.ensure(entry, 'foreground');
        else void resource.refresh('foreground');
      }
      previous = next;
    });
    return () => { subscription.remove(); detach(); };
  }, [cache, entry, resource, day, revalidateWhileOpen]);
  useFocusEffect(useCallback(() => {
    if (!revalidateWhileOpen) return;
    visible.current = true;
    const blur = cache && entry ? cache.focus(entry) : () => {};
    if (cache && entry) {
      const today = nutritionToday();
      if (today !== day) updateDay(today); else void cache.ensure(entry, 'initial');
    }
    return () => { visible.current = false; blur(); };
  }, [cache, entry, day, revalidateWhileOpen]));
  const refresh = useCallback(() => cache && entry ? cache.ensure(entry, 'manual') : resource.refresh('manual'), [cache, entry, resource]);
  /** After a confirmed write: never settle on a read that started before it. */
  const reload = useCallback(() => cache && entry ? cache.reload(entry) : resource.reload('manual'), [cache, entry, resource]);
  /** Catching up with a settled write: joins or reuses a read that started after it (see ConfirmedReadCache.revalidate). */
  const revalidate = useCallback(() => cache && entry ? cache.revalidate(entry) : resource.reload('manual'), [cache, entry, resource]);
  /** A read of the same protected data was denied elsewhere on the screen: nothing confirmed here stays. */
  const revoke = useCallback((result: MobileApiDeniedResult) => {
    if (cache && entry) cache.deny(entry, result); else resource.revoke(result);
  }, [cache, entry, resource]);
  const current = state.status === 'ready' ? state.current : state.status === 'unavailable' ? state.previous : undefined;
  const [kept, setKept] = useState<KeptReading<T> | null>(null);
  let held: KeptReading<T> | null = null;
  if (keepPrevious && cache && entry) {
    if (state.status === 'ready') {
      held = kept?.entry === entry && kept.current === state.current && kept.scope === previousScope ? kept
        : { cache, family, scope: previousScope, entry, current: state.current };
    } else if (state.status === 'loading' && kept && kept.cache === cache && kept.family === family && kept.scope === previousScope
      && !isDeniedRead(kept.entry.resource.getSnapshot())) held = kept;
  }
  if (held !== kept) setKept(held);
  // The kept reading's own denial (its refresh, or a sibling read of the same data) also retires it while the new key loads.
  const keptResource = held?.entry.resource;
  useEffect(() => keptResource?.subscribe(next => { if (isDeniedRead(next)) setKept(null); }), [keptResource]);
  const previous = state.status === 'loading' ? held?.current : undefined;
  /** The reading as it is now (after an await, the rendered `state` may be one render behind). */
  const snapshot = useCallback(() => resource.getSnapshot(), [resource]);
  return { state, data: (current ?? previous)?.data, isPrevious: !!previous, refresh, reload, revalidate, revoke, snapshot };
}
