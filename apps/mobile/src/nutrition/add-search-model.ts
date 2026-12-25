import { foodQuickOption, type PersonalFood } from '@/api/nutrition-food';
import type { QuickOption } from '@/api/nutrition-quick';
import { sortAZ } from './quick-library-model';
import { searchable } from './quick-model';

/** How many results of each type show at first, and how many more each «Ver más» brings. */
export const ADD_SEARCH_PAGE = 20;
export type AddResult = {
  key: string; kind: 'saved' | 'food';
  /** What the existing confirmation of that type receives. */
  option: QuickOption;
  /** A food without calories is found, but cannot be added until it has them (same rule as «Alimento por cantidad»). */
  usable: boolean;
};
export const savedResult = (option: QuickOption): AddResult => ({ key: `saved:${option.source.id}`, kind: 'saved', option, usable: true });
const foodResult = (food: PersonalFood): AddResult => ({ key: `food:${food.id}`, kind: 'food', option: foodQuickOption(food), usable: food.calories !== null && food.calories > 0 });

/**
 * One search over the two lists already read (null: not read). Each type keeps the rule of its own list: a saved meal also
 * matches by description, a food by name, archived foods stay out. Fixed order, the same for everyone: pinned, starts with
 * the text, contains it, and A–Z inside each group. The cap is per type, so neither one can hide the other.
 */
export function searchToAdd({ saved, foods, pinned, query, limit = ADD_SEARCH_PAGE }: {
  saved: readonly QuickOption[] | null; foods: readonly PersonalFood[] | null; pinned: readonly string[]; query: string; limit?: number;
}): { results: AddResult[]; more: boolean } {
  const term = searchable(query.trim());
  if (!term) return { results: [], more: false };
  const byOption = new Map<QuickOption, AddResult>();
  const add = (result: AddResult) => { byOption.set(result.option, result); };
  for (const option of saved ?? []) if (searchable(`${option.name} ${option.description ?? ''}`).includes(term)) add(savedResult(option));
  for (const food of foods ?? []) if (food.isActive && searchable(food.name).includes(term)) add(foodResult(food));
  const rank = (result: AddResult) => result.kind === 'saved' && pinned.includes(result.option.source.id) ? 0
    : searchable(result.option.name.trim()).startsWith(term) ? 1 : 2;
  // sortAZ gives the alphabetical order; the sort by rank is stable and keeps it inside each group.
  const ordered = sortAZ([...byOption.keys()]).map(option => byOption.get(option)!)
    .map(result => ({ result, rank: rank(result) })).sort((a, b) => a.rank - b.rank).map(entry => entry.result);
  const shown = { saved: 0, food: 0 };
  const results = ordered.filter(result => ++shown[result.kind] <= limit);
  return { results, more: results.length < ordered.length };
}
