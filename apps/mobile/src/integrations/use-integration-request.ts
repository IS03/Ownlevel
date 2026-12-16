import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { integrationStore, type DestinationRequest, type RequestAction } from './store';

/**
 * For a destination screen: runs `handle` while the screen is focused and a request for it is waiting. `handle` returns
 * `wait` until its own reads are ready (it is called again after each render) and `done` once it opened its form, or decided
 * not to (a draft or a pending attempt already there). A request is completed once and expires on its own.
 */
export function useIntegrationRequest<K extends RequestAction>(
  actions: readonly K[], handle: (request: Extract<DestinationRequest, { action: K }>) => 'wait' | 'done',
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
    if (waiting && handle(waiting.request) === 'done') integrationStore.complete(waiting.seq);
  });
}
