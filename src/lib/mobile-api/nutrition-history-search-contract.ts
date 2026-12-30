/** Portable wire contract (#1004 · N4): search the meals already registered, on any day. Read only. */
import { isNutritionDate, parseNutritionDayMeal, type NutritionDayMeal } from './nutrition-day-contract';

export const HISTORY_QUERY_MIN = 2, HISTORY_QUERY_MAX = 80;
/** A page is days with matches, newest first: a day is never cut in two. */
export const HISTORY_PAGE_DAYS = 20;
export type HistorySearchRequest = { query: string; before: string | null };
export type HistorySearchDay = { date: string; meals: NutritionDayMeal[] };
/** `nextBefore`: ask again with it for older days; null when there are none. */
export type HistorySearchResult = { days: HistorySearchDay[]; nextBefore: string | null };

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const historyQuery = (value: string) => value.trim().replace(/\s+/g, ' ');
export function parseHistorySearchRequest(v: unknown): HistorySearchRequest | undefined {
  if (!record(v) || Object.keys(v).some(key => key !== 'query' && key !== 'before') || typeof v.query !== 'string') return;
  const query = historyQuery(v.query), before = v.before ?? null;
  if (query.length < HISTORY_QUERY_MIN || query.length > HISTORY_QUERY_MAX || (before !== null && !isNutritionDate(before))) return;
  return { query, before };
}
export function parseHistorySearchResult(v: unknown): HistorySearchResult | undefined {
  if (!record(v) || !Array.isArray(v.days) || !(v.nextBefore === null || isNutritionDate(v.nextBefore))) return;
  const days: HistorySearchDay[] = [];
  for (const day of v.days) {
    if (!record(day) || !isNutritionDate(day.date) || !Array.isArray(day.meals) || !day.meals.length) return;
    // Newest first and no day twice.
    if (days.length && day.date >= days[days.length - 1]!.date) return;
    const meals = day.meals.map(parseNutritionDayMeal);
    if (meals.some(meal => !meal)) return;
    days.push({ date: day.date, meals: meals as NutritionDayMeal[] });
  }
  return { days, nextBefore: v.nextBefore };
}
