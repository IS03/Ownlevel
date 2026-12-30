import { useEffect, useRef, useState } from 'react';
import type { MobileApiClient } from '@/api/client';
import { HISTORY_QUERY_MIN, historyQuery, searchNutritionHistory, type HistorySearchDay, type HistorySearchResult } from '@/api/nutrition-history';

/** Typing pauses this long before anything is asked. */
export const HISTORY_SEARCH_PAUSE_MS = 350;
type Page = { key: string; days: HistorySearchDay[]; nextBefore: string | null; failed: boolean };

/**
 * One search at a time over the registered meals, page by page. An answer of an earlier text is dropped, and a failure is
 * never «no results».
 */
export function useHistorySearch(client: MobileApiClient | null, text: string) {
  const query = historyQuery(text), searchable = query.length >= HISTORY_QUERY_MIN;
  const [term, setTerm] = useState(''), [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState<Page | null>(null);
  const [more, setMore] = useState<{ key: string; status: 'loading' | 'failed' } | null>(null);
  const lifetime = useRef<AbortController | null>(null), asking = useRef(false);
  useEffect(() => { const timer = setTimeout(() => setTerm(query), HISTORY_SEARCH_PAUSE_MS); return () => clearTimeout(timer); }, [query]);
  const key = `${attempt}|${term}`;
  const ask = async (before: string | null, signal: AbortSignal): Promise<HistorySearchResult | null> => {
    if (!client) return null;
    try { const result = await searchNutritionHistory(client, { query: term, before }, signal); return result.status === 'ok' ? result.data : null; }
    catch { return null; }
  };
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller; asking.current = false;
    if (term.length >= HISTORY_QUERY_MIN) void ask(null, controller.signal).then(result => {
      if (!controller.signal.aborted) setPage({ key, days: result?.days ?? [], nextBefore: result?.nextBefore ?? null, failed: !result });
    });
    return () => controller.abort();
    // `ask` only reads the client and the term, both in the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, key]);
  const current = searchable && term === query && page?.key === key ? page : null;
  const loadMore = () => {
    const controller = lifetime.current;
    if (!current?.nextBefore || !controller || asking.current) return;
    asking.current = true; setMore({ key, status: 'loading' });
    void ask(current.nextBefore, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      asking.current = false;
      if (!result) { setMore({ key, status: 'failed' }); return; }
      setMore(null);
      setPage(previous => previous?.key === key ? { ...previous, days: [...previous.days, ...result.days], nextBefore: result.nextBefore } : previous);
    });
  };
  return {
    query,
    status: !searchable ? 'idle' as const : !current ? 'loading' as const : current.failed ? 'failed' as const : 'ready' as const,
    days: current?.days ?? [], hasMore: !!current?.nextBefore,
    more: more?.key === key ? more.status : 'idle' as const,
    loadMore, retry: () => setAttempt(value => value + 1),
  };
}
