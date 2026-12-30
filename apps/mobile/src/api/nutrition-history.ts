import type { MobileApiClient } from './client';
import { parseHistorySearchResult, type HistorySearchRequest } from '../../../../src/lib/mobile-api/nutrition-history-search-contract';
export * from '../../../../src/lib/mobile-api/nutrition-history-search-contract';
/** #1004 · N4: a read sent as POST, so the searched text never travels in an address. It changes nothing. */
export function searchNutritionHistory(client: MobileApiClient, body: HistorySearchRequest, signal?: AbortSignal) {
  return client.request({ method: 'POST', path: '/api/mobile/v1/nutrition/history-search', body, signal, parse: parseHistorySearchResult });
}
