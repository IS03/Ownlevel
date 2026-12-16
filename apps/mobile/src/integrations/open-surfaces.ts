import { useEffect } from 'react';

import { integrationStore } from './store';

/**
 * Sheets and modal forms that are on screen right now. While there is one, a request from outside the app does not navigate:
 * it must not cover or replace something the person is filling in, and iOS cannot present a second modal over it.
 */
let open = 0;
let opened = 0;

export function useBlocksExternalEntry(active = true) {
  useEffect(() => {
    if (!active) return;
    open += 1;
    opened += 1;
    // Opening a form is the person moving on: a destination still waiting for its data must not open anything later.
    integrationStore.dropOffer();
    return () => { open -= 1; };
  }, [active]);
}

export function hasOpenSurface() { return open > 0; }
/** Grows with every surface that opens, so a read can tell that one came and went while it was waiting. */
export function surfaceGeneration() { return opened; }
