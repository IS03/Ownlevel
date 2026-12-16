// Mobile client of the supplement history (F1.3b, #791). Contract: docs/mobile/supplements-api.md; the parser is the one the API itself
// validates its answer with. Presentation read only: it goes through the shared confirmed-read cache and never feeds a write.
import { HISTORY_MAX_DAYS, parseSupplementHistory, type SupplementHistory } from '../../../../src/lib/supplements/history-contract';
import type { MobileApiClient } from './client';
import { isDate, isUuid, SUPPLEMENTS_API_PATH } from './supplements';

export type {
  HistoryAmount, HistoryDay, HistoryUnit, HistoryUnitTotal, HistoryVersion, SupplementHistory, SupplementMetrics,
} from '../../../../src/lib/supplements/history-contract';

export type HistoryRange = { from: string; to: string };

/** Civil dates, inclusive, within the contract's cap. A range that fails this is never sent. */
export function isHistoryRange({ from, to }: HistoryRange): boolean {
  if (!isDate(from) || !isDate(to) || from > to) return false;
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1 <= HISTORY_MAX_DAYS;
}

/** An answer about another supplement or another range is not this read, however well formed it is. */
export function parseHistoryAnswer(raw: unknown, id: string, range: HistoryRange): SupplementHistory | undefined {
  const data = parseSupplementHistory(raw);
  return data && data.supplement.id === id && data.from === range.from && data.to === range.to ? data : undefined;
}

export const historyReadKey = (id: string, { from, to }: HistoryRange) => `history|${id}|${from}|${to}`;

export function fetchSupplementHistory(client: MobileApiClient, id: string, range: HistoryRange, signal?: AbortSignal) {
  if (!isUuid(id) || !isHistoryRange(range)) {
    return Promise.resolve({ status: 'unavailable', reason: 'invalid_response', meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' } } as const);
  }
  return client.read({ path: `${SUPPLEMENTS_API_PATH}/${id}/history?from=${range.from}&to=${range.to}`, signal, parse: raw => parseHistoryAnswer(raw, id, range) });
}
