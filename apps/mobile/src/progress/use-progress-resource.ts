import type { MobileApiClient } from '@/api/client';
import type { MobileApiReadResult } from '@/api/results';
import { useCachedRead, type CachedReadOptions } from '@/api/use-cached-read';

/**
 * Progress readings outside the four main screens (views, connections, insight, Explorar, meal times, stages,
 * influence, exercise detail). One retained reading per account, Córdoba day and key: keys are unique per kind of
 * read (prefixed by it). A new key never shows another scope unless the caller keeps the previous period (`keepPrevious`, whose
 * `previousScope` must name the kind of read, as this family is shared); settled writes invalidate them (`progress-extra`).
 */
export function useProgressResource<T>(client: MobileApiClient | null, key: string,
  load: (client: MobileApiClient, signal: AbortSignal) => Promise<MobileApiReadResult<T>>, options?: Pick<CachedReadOptions, 'keepPrevious' | 'previousScope'>) {
  const { state, data, isPrevious, refresh, revoke } = useCachedRead(client, 'progress-extra', key, load, options);
  return { state, data, isPrevious, refresh, revoke };
}
