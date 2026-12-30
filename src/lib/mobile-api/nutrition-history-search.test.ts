import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const calls: unknown[][] = [];
let answer: { data: unknown; error: unknown };
const query: Record<string, unknown> = {};
for (const method of ['from', 'select', 'eq', 'is', 'or', 'order', 'limit', 'lt']) query[method] = (...args: unknown[]) => { calls.push([method, ...args]); return query; };
query.then = (resolve: (value: unknown) => void) => resolve(answer);
vi.mock('./supabase', () => ({ authenticateMobileAccessToken: vi.fn(async (token: string) => { if (token !== 'ok') throw new (await import('./auth')).MobileApiUnauthorizedError(); return { userId: 'me', supabase: query }; }) }));
import { historyPattern, nutritionHistorySearchResponse } from './nutrition-history-search-server';
import { HISTORY_PAGE_DAYS, parseHistorySearchRequest, parseHistorySearchResult } from './nutrition-history-search-contract';

const request = (body: unknown, token = 'ok') => new Request('https://x.test', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const row = (date: string, n: number) => ({ log_date: date, meal_entries: [{ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, title: 'TOSTADAS', description: null, final_calories: 100,
  final_protein_g: null, final_carbs_g: 0, final_fat_g: 1, consumed_at: `${date}T12:00:00+00:00`, updated_at: `${date}T12:00:00.123456+00:00`, meal_label: null, precision_level: null,
  consumed_at_source: 'user_declared', raw_input: null, entry_kind: 'meal', source_type: 'manual', import_run_id: null }] });
const day = (n: number) => new Date(Date.UTC(2026, 11, 25 - n)).toISOString().slice(0, 10);

describe('N4 · history search API', () => {
  beforeEach(() => { calls.length = 0; answer = { data: [], error: null }; vi.spyOn(console, 'warn').mockImplementation(() => {}); });
  it('reads only the person\'s own live meals, one bounded page', async () => {
    const response = await nutritionHistorySearchResponse(request({ query: '  Limón  ' }));
    expect(response.status).toBe(200); expect(await response.json()).toEqual({ days: [], nextBefore: null });
    expect(calls).toContainEqual(['from', 'day_logs']);
    expect(calls).toContainEqual(['eq', 'user_id', 'me']);
    expect(calls).toContainEqual(['eq', 'meal_entries.entry_kind', 'meal']);
    expect(calls).toContainEqual(['is', 'meal_entries.deleted_at', null]);
    expect(calls).toContainEqual(['limit', HISTORY_PAGE_DAYS + 1]);
    expect(calls).toContainEqual(['or', `title.imatch."${historyPattern('Limón')}",description.imatch."${historyPattern('Limón')}"`, { referencedTable: 'meal_entries' }]);
    expect(calls.some(call => call[0] === 'lt')).toBe(false);
  });
  it('ignores accents and case, and nothing typed can break out of the filter', () => {
    const pattern = new RegExp(historyPattern('limon'), 'iu');
    for (const text of ['LIMÓN', 'limón', 'Limon']) expect(pattern.test(text)).toBe(true);
    expect(new RegExp(historyPattern('50 · a(1)'), 'iu').test('50 · A(1)')).toBe(true);
    for (const text of ['a"b', 'a\\b', '[x]', '^$', '.*', 'a,b)', '%_']) expect(historyPattern(text)).not.toMatch(/["\\]/);
    expect(new RegExp(historyPattern('.*'), 'iu').test('cualquier cosa')).toBe(false);
  });
  it('a full page says where to go on, by day, and unknown macros stay unknown', async () => {
    answer = { data: Array.from({ length: HISTORY_PAGE_DAYS + 1 }, (_, i) => row(day(i), i + 1)), error: null };
    const response = await nutritionHistorySearchResponse(request({ query: 'tos', before: '2026-12-26' }));
    const body = parseHistorySearchResult(await response.json())!;
    expect(body.days).toHaveLength(HISTORY_PAGE_DAYS); expect(body.nextBefore).toBe(day(HISTORY_PAGE_DAYS - 1));
    expect(body.days[0]!.meals[0]).toMatchObject({ proteinG: null, carbsG: 0, updatedAt: `${day(0)}T12:00:00.123456+00:00`, timeKnown: true });
    expect(calls).toContainEqual(['lt', 'log_date', '2026-12-26']);
  });
  it('rejects what is not a search before reading, and a failed read is never «no results»', async () => {
    for (const bad of [{ query: 'a' }, { query: '   ' }, { query: 'x'.repeat(81) }, { query: 'ok', before: 'ayer' }, { query: 'ok', userId: 'otro' }]) {
      expect(parseHistorySearchRequest(bad)).toBeUndefined();
      expect((await nutritionHistorySearchResponse(request(bad))).status).toBe(400);
    }
    expect((await nutritionHistorySearchResponse(request({ query: 'ok' }, 'no'))).status).toBe(401);
    expect(calls).toEqual([]);
    for (const failed of [{ data: null, error: { message: 'x' } }, { data: [{ log_date: day(0), meal_entries: [{ id: 'no' }] }], error: null }]) {
      answer = failed; expect((await nutritionHistorySearchResponse(request({ query: 'ok' }))).status).toBe(503);
    }
  });
});
