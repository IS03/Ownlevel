import { useEffect } from 'react';

/**
 * Sheets and modal forms that are on screen right now. While there is one, a request from outside the app does not navigate:
 * it must not cover or replace something the person is filling in, and iOS cannot present a second modal over it.
 */
let open = 0;

export function useBlocksExternalEntry(active = true) {
  useEffect(() => {
    if (!active) return;
    open += 1;
    return () => { open -= 1; };
  }, [active]);
}

export function hasOpenSurface() { return open > 0; }
