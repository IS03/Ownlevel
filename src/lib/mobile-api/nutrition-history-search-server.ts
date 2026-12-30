import 'server-only';
import { NextResponse } from 'next/server';
import { MEAL_TIME_COLUMNS } from '@/lib/nutrition/meal-time';
import { handleMobileAuthenticatedRequest, MobileApiValidationError } from './auth';
import { mobileApiResponseHeaders, readMobileJson } from './http';
import { nutritionMealFromRow } from './nutrition-day';
import { HISTORY_PAGE_DAYS, parseHistorySearchRequest, parseHistorySearchResult, type HistorySearchRequest } from './nutrition-history-search-contract';
import { authenticateMobileAccessToken, type MobileSupabaseAuthenticatedContext } from './supabase';

const variants: Record<string, string> = { a: 'aáàäâ', e: 'eéèëê', i: 'iíìïî', o: 'oóòöô', u: 'uúùüû', n: 'nñ', c: 'cç' };
/**
 * The text as a case- and accent-insensitive regular expression («limon» finds «LIMÓN»), like the search on the device.
 * It never carries a quote or a backslash, so it travels quoted inside the filter as it is.
 */
export function historyPattern(query: string) {
  // Only the combining marks: «\p{Diacritic}» also takes away the «·» that separates the foods of a plate.
  const plain = query.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return [...plain].map(char => variants[char] ? `[${variants[char]}]` : /[.*+?(){}|$]/.test(char) ? `[${char}]` : /["\\[\]^]/.test(char) ? '.' : char).join('');
}

/** One bounded read with the person's own token (RLS): the days with a matching meal, never the whole history. */
export async function readNutritionHistorySearch({ query, before }: HistorySearchRequest, { supabase, userId }: MobileSupabaseAuthenticatedContext) {
  const pattern = historyPattern(query);
  let read = supabase.from('day_logs')
    .select(`log_date,meal_entries!inner(id,title,description,final_calories,final_protein_g,final_carbs_g,final_fat_g,updated_at,meal_label,precision_level,${MEAL_TIME_COLUMNS})`)
    .eq('user_id', userId).eq('meal_entries.entry_kind', 'meal').is('meal_entries.deleted_at', null)
    .or(`title.imatch."${pattern}",description.imatch."${pattern}"`, { referencedTable: 'meal_entries' })
    .order('log_date', { ascending: false }).limit(HISTORY_PAGE_DAYS + 1);
  if (before) read = read.lt('log_date', before);
  const { data, error } = await read;
  if (error || !Array.isArray(data)) throw new Error('History search unavailable');
  const rows = data as unknown as { log_date: string; meal_entries: Record<string, unknown>[] }[];
  const days = rows.slice(0, HISTORY_PAGE_DAYS).map(day => ({
    date: day.log_date,
    meals: [...day.meal_entries].sort((a, b) => String(a.consumed_at).localeCompare(String(b.consumed_at)) || String(a.id).localeCompare(String(b.id)))
      .map(meal => nutritionMealFromRow(meal, day.log_date)),
  }));
  const result = parseHistorySearchResult({ days, nextBefore: rows.length > HISTORY_PAGE_DAYS ? days[days.length - 1]!.date : null });
  if (!result) throw new Error('History search unavailable');
  return result;
}

/** A POST so the searched text never travels in an address or a server log. It only reads. */
export async function nutritionHistorySearchResponse(request: Request) {
  const result = await handleMobileAuthenticatedRequest(request.headers.get('authorization'), {
    authenticate: authenticateMobileAccessToken,
    read: async context => {
      const search = parseHistorySearchRequest(await readMobileJson(request));
      if (!search) throw new MobileApiValidationError('Escribí al menos dos letras para buscar.');
      return readNutritionHistorySearch(search, context);
    },
  });
  if (result.status === 503) console.warn('[mobile.nutrition.history-search] unavailable');
  return NextResponse.json(result.body, { status: result.status, headers: mobileApiResponseHeaders(request) });
}
