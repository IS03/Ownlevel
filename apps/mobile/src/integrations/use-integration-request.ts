import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { hasOpenSurface } from './open-surfaces';
import { integrationStore, type DestinationRequest, type RequestAction } from './store';

/**
 * For a destination screen: runs `handle` while the screen is focused and a request for it is waiting. `handle` returns
 * `wait` until its own reads are ready (it is called again after each render) and `done` once it opened its form, or decided
 * not to (a draft or a pending attempt already there). A request is completed once and expires on its own; it is also dropped,
 * without calling `handle`, when a sheet opens or the person leaves (`IntegrationStore.locate`).
 *
 * A handler that changes the day on screen asks `stillOn(shown, today)` first: it is false once the person picked another day.
 */
export function useIntegrationRequest<K extends RequestAction>(
  actions: readonly K[],
  handle: (request: Extract<DestinationRequest, { action: K }>, stillOn: (shown: string, today: string) => boolean) => 'wait' | 'done',
) {
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  useSyncExternalStore(integrationStore.subscribe, integrationStore.getRevision, integrationStore.getRevision);
  useEffect(() => {
    if (!focused) return;
    const waiting = integrationStore.peek(actions);
    if (!waiting) return;
    if (hasOpenSurface()) { integrationStore.complete(waiting.seq); return; }
    // "Today" is compared as such, so the server correcting the date of today is not mistaken for the person picking a day.
    const stillOn = (shown: string, today: string) => {
      const key = (day: string | null) => (day === today ? 'today' : day ?? '');
      return integrationStore.onDay(waiting.seq, key(shown), key(waiting.request.date));
    };
    if (handle(waiting.request, stillOn) === 'done') integrationStore.complete(waiting.seq);
  });
}
