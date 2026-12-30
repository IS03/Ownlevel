import { foodQuickOption, type PersonalFood } from '@/api/nutrition-food';
import type { QuickOption } from '@/api/nutrition-quick';
import { INITIALS, initialOf, sortAZ } from './quick-library-model';
import { searchable } from './quick-model';

/** How many recent meals show before «Ver más recientes». */
export const RECENTS_SHOWN = 4;
export type AddFilter = 'all' | 'meals' | 'recipes' | 'foods';
export type AddType = 'Comida' | 'Receta' | 'Alimento' | 'Reciente';
export type AddResult = {
  key: string; type: AddType;
  /** What the existing confirmation of that type receives. */
  option: QuickOption;
  /** A food without calories is found, but cannot be added until it has them (same rule as «Alimento por cantidad»). */
  usable: boolean;
  /** Without accents or case: the name, and everything its own list searches by. */
  name: string; text: string;
};
export type AddSection = { key: string; data: AddResult[] };
/** The three lists as read; null when one was not read. */
export type AddLists = { saved: readonly QuickOption[] | null; foods: readonly PersonalFood[] | null; recents: readonly QuickOption[] | null };

const result = (key: string, type: AddType, option: QuickOption, usable = true): AddResult => {
  const name = searchable(option.name.trim());
  // A saved meal also matches by description; the others, by name.
  return { key, type, option, usable, name, text: type === 'Comida' || type === 'Receta' ? searchable(`${option.name} ${option.description ?? ''}`) : name };
};
/** Same name and same values: for the person it is the same thing. */
const identity = (option: QuickOption) => [searchable(option.name.trim()), option.calories, option.proteinG, option.carbsG, option.fatG].join('|');

/**
 * Everything «Agregar» can offer, each thing once. `library`: saved meals, recipes and active foods, A–Z. `recents`: meals
 * registered by hand, the latest first, without the ones already in the library under the same name and values.
 */
export function addSources({ saved, foods, recents }: AddLists): { library: AddResult[]; recents: AddResult[] } {
  const byOption = new Map<QuickOption, AddResult>(), ids = new Set<string>();
  const add = (entry: AddResult) => { if (!ids.has(entry.key)) { ids.add(entry.key); byOption.set(entry.option, entry); } };
  for (const option of saved ?? []) add(result(`saved:${option.source.id}`, option.templateType === 'composite' ? 'Receta' : 'Comida', option));
  for (const food of foods ?? []) if (food.isActive) add(result(`food:${food.id}`, 'Alimento', foodQuickOption(food), food.calories !== null && food.calories > 0));
  const library = sortAZ([...byOption.keys()]).map(option => byOption.get(option)!);
  const known = new Set(library.map(entry => identity(entry.option)));
  const latest = [...recents ?? []].sort((a, b) => (b.lastUsedDate ?? '').localeCompare(a.lastUsedDate ?? '')).filter(option => {
    const id = identity(option);
    return known.has(id) ? false : !!known.add(id);
  });
  return { library, recents: latest.map(option => result(`suggestion:${option.source.id}`, 'Reciente', option)) };
}
type Sources = ReturnType<typeof addSources>;

const TYPES: Record<Exclude<AddFilter, 'all'>, readonly AddType[]> = { meals: ['Comida', 'Reciente'], recipes: ['Receta'], foods: ['Alimento'] };
const kept = (entries: readonly AddResult[], filter: AddFilter) => filter === 'all' ? [...entries] : entries.filter(entry => TYPES[filter].includes(entry.type));

/** Nothing typed: what is pinned (in the person's order), the latest, and the whole library by letter. */
export function browseSections({ library, recents }: Sources, pinned: readonly string[], filter: AddFilter): { pinned: AddResult[]; recents: AddResult[]; letters: AddSection[]; count: number } {
  const shown = kept(library, filter), byKey = new Map(shown.map(entry => [entry.key, entry])), letters = new Map<string, AddResult[]>();
  for (const entry of shown) {
    const letter = initialOf(entry.option.name), group = letters.get(letter);
    if (group) group.push(entry); else letters.set(letter, [entry]);
  }
  return {
    pinned: pinned.flatMap(id => byKey.get(`saved:${id}`) ?? []), recents: kept(recents, filter), count: shown.length,
    letters: INITIALS.split('').flatMap(key => letters.has(key) ? [{ key, data: letters.get(key)! }] : []),
  };
}

/**
 * One search over all of it, on the device. Fixed order, the same for everyone: pinned, starts with the text, contains it,
 * and A–Z inside each group.
 */
export function searchToAdd({ library, recents }: Sources, pinned: readonly string[], query: string, filter: AddFilter = 'all'): AddResult[] {
  const term = searchable(query.trim());
  if (!term) return [];
  const found = new Map(kept([...library, ...recents], filter).filter(entry => entry.text.includes(term)).map(entry => [entry.option, entry]));
  const pins = new Set(pinned.map(id => `saved:${id}`));
  const rank = (entry: AddResult) => pins.has(entry.key) ? 0 : entry.name.startsWith(term) ? 1 : 2;
  // sortAZ gives the alphabetical order; the sort by rank is stable and keeps it inside each group.
  return sortAZ([...found.keys()]).map(option => found.get(option)!).map(entry => ({ entry, rank: rank(entry) })).sort((a, b) => a.rank - b.rank).map(({ entry }) => entry);
}
