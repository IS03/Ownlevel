import { useEffect, useRef } from 'react';

import { isDeniedRead, type ApiResourceState } from './resource';
import type { MobileApiDeniedResult } from './results';

type Read = { state: ApiResourceState<never> | ApiResourceState<unknown>; revoke: (result: MobileApiDeniedResult) => void };

/**
 * Several reads of one screen over the same account. When any of them is denied (401/403), the others drop what they had
 * confirmed, so the screen can close with nothing protected behind it. Each denial is passed on once, so a retry starts clean.
 */
export function useDeniedReads(reads: readonly Read[]): boolean {
  const handled = useRef(new WeakSet<object>());
  useEffect(() => {
    for (const read of reads) {
      if (!isDeniedRead(read.state)) continue;
      const result = (read.state as { result: MobileApiDeniedResult }).result;
      if (handled.current.has(result)) continue;
      handled.current.add(result);
      for (const other of reads) if (other !== read && !isDeniedRead(other.state)) other.revoke(result);
    }
  });
  return reads.some(read => isDeniedRead(read.state));
}
