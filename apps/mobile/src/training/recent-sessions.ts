import { settledWritesFor } from '@/api/confirmed-read-cache';
import type { MobileApiClient } from '@/api/client';
import { isDeniedResult, type MobileApiReadResult } from '@/api/results';
import type { TrainingHistorySession } from '@/api/training-history';

/**
 * The newest finished sessions Entrenar or Inicio already read, in memory and per account (a client belongs to one). It never reads:
 * whoever needs them and finds none says nothing.
 */
const known = new WeakMap<MobileApiClient, { sessions: readonly TrainingHistorySession[]; writes: number }>();
const writesOf = (client: MobileApiClient) => settledWritesFor(client, ['training']);

/** Wraps a history read that starts at the newest page. What a write may have moved meanwhile, or a denied read, is not kept. */
export async function rememberingSessions<T extends { recent: TrainingHistorySession[] }>(client: MobileApiClient, read: () => Promise<MobileApiReadResult<T>>): Promise<MobileApiReadResult<T>> {
  const writes = writesOf(client);
  const result = await read();
  if (result.status === 'ok') known.set(client, { sessions: result.data.recent, writes });
  else if (isDeniedResult(result)) known.delete(client);
  return result;
}

/** Newest first; null when none were read or a training write settled since: they may no longer be the latest ones. */
export function recentSessions(client: MobileApiClient | null): readonly TrainingHistorySession[] | null {
  const entry = client ? known.get(client) : undefined;
  return entry && entry.writes === writesOf(client!) ? entry.sessions : null;
}
