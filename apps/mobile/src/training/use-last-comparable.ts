import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { fetchSessionDetail, type SessionDetailDto } from '@/api/active-session';
import type { MobileApiClient } from '@/api/client';
import type { ExerciseConfigurationJournal } from '@/api/training-exercise-configuration';
import { lastComparable, type ExerciseContext, type LastTime } from './session-today-model';

const noSubscription = () => () => undefined, noSnapshot = () => null;
type Contexts = ReadonlyMap<string, ReadonlyMap<string, ExerciseContext>>;

/**
 * «Última vez» of every exercise of the active session, by session exercise id. The quick history does not say with which implement
 * and mode each session was done, so the detail of the earlier session is read (the existing read, one per distinct session: usually
 * one for the whole routine). A failed read is asked again with the next refresh of the session. Optional: it never blocks training.
 */
export function useLastComparable(client: MobileApiClient, detail: SessionDetailDto | null, configurations?: ExerciseConfigurationJournal): ReadonlyMap<string, LastTime> {
  const variants = useSyncExternalStore(configurations?.subscribe ?? noSubscription, configurations?.getSnapshot ?? noSnapshot, configurations?.getSnapshot ?? noSnapshot);
  const [read, setRead] = useState<Contexts>(() => new Map());
  const [failed, setFailed] = useState<{ detail: SessionDetailDto | null; ids: ReadonlySet<string> }>(() => ({ detail: null, ids: new Set() }));
  const flights = useRef(new Set<string>()), abort = useRef<AbortController | null>(null);
  const active = detail?.session.status === 'in_progress' ? detail : null;
  const last = useMemo(() => {
    const contexts = new Map<string, ReadonlyMap<string, ExerciseContext> | 'failed'>(read);
    if (failed.detail === active) failed.ids.forEach(id => contexts.set(id, 'failed'));
    // Without a journal the variant cannot be told; with one, only a read that ended without an answer is a failure.
    const variantFailed = !configurations || !!variants && variants.ready && !variants.busy && !!variants.error;
    return new Map(active?.exercises.map(exercise => [exercise.id, lastComparable(exercise, active.quickHistory,
      { view: configurations?.view(exercise.id) ?? null, failed: variantFailed }, contexts)] as const));
  }, [active, configurations, failed, read, variants]);
  useEffect(() => {
    const controller = new AbortController(), pending = flights.current;
    abort.current = controller;
    return () => { controller.abort(); pending.clear(); };
  }, []);
  useEffect(() => {
    const signal = abort.current?.signal;
    for (const item of last.values()) {
      const id = item.status === 'pending' ? item.sessionId : null;
      if (!id || flights.current.has(id)) continue;
      flights.current.add(id);
      void (async () => fetchSessionDetail(client, id, signal))().catch(() => null).then(result => {
        if (signal?.aborted) return;
        flights.current.delete(id);
        if (result?.status === 'ok') setRead(current => new Map(current).set(id,
          new Map(result.data.exercises.map(exercise => [exercise.exerciseId, { implement: exercise.implementSnapshot, weightMode: exercise.weightModeSnapshot }]))));
        else setFailed(current => ({ detail: active, ids: new Set(current.detail === active ? current.ids : []).add(id) }));
      });
    }
  }, [active, client, last]);
  return last;
}
