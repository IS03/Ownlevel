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
  /** The description of a recent meal, only when something else here has its name: what tells them apart. */
  note: string | null;
};
export type AddSection = { key: string; data: AddResult[] };
/** The three lists as read; null when one was not read. */
export type AddLists = { saved: readonly QuickOption[] | null; foods: readonly PersonalFood[] | null; recents: readonly QuickOption[] | null };

const result = (key: string, type: AddType, option: QuickOption, usable = true): AddResult => {
  const name = searchable(option.name.trim());
  // A saved meal also matches by description; the others, by name.
  return { key, type, option, usable, name, note: null, text: type === 'Comida' || type === 'Receta' ? searchable(`${option.name} ${option.description ?? ''}`) : name };
};
/**
 * What registering a whole meal writes: its name, description and values. Two options that share it are interchangeable.
 * An option with a composition (a recipe) or a portion (a food) is chosen by amount: it is never the same as a whole meal.
 */
const wholeMeal = (option: QuickOption) => JSON.stringify([searchable(option.name.trim()), searchable(option.description?.trim() ?? ''), option.calories, option.proteinG, option.carbsG, option.fatG]);

/**
 * Everything «Agregar» can offer, each thing once. `library`: saved meals, recipes and active foods, A–Z. `recents`: meals
 * registered by hand, the latest first. One is left out only when a saved whole meal registers exactly the same; the server
 * already groups repeated ones, so two recents are two meals.
 */
export function addSources({ saved, foods, recents }: AddLists): { library: AddResult[]; recents: AddResult[] } {
  const byOption = new Map<QuickOption, AddResult>(), ids = new Set<string>();
  const add = (entry: AddResult) => { if (!ids.has(entry.key)) { ids.add(entry.key); byOption.set(entry.option, entry); } };
  for (const option of saved ?? []) add(result(`saved:${option.source.id}`, option.templateType === 'composite' ? 'Receta' : 'Comida', option));
  for (const food of foods ?? []) if (food.isActive) add(result(`food:${food.id}`, 'Alimento', foodQuickOption(food), food.calories !== null && food.calories > 0));
  const library = sortAZ([...byOption.keys()]).map(option => byOption.get(option)!);
  const known = new Set(library.filter(entry => entry.type === 'Comida' && entry.option.items.length === 0).map(entry => wholeMeal(entry.option)));
  const latest = [...recents ?? []].sort((a, b) => (b.lastUsedDate ?? '').localeCompare(a.lastUsedDate ?? '')).filter(option => {
    if (ids.has(option.source.id) || known.has(wholeMeal(option))) return false;
    ids.add(option.source.id);
    return true;
  });
  const recent = latest.map(option => result(`suggestion:${option.source.id}`, 'Reciente', option)), names = new Map<string, number>();
  for (const { name } of [...library, ...recent]) names.set(name, (names.get(name) ?? 0) + 1);
  return { library, recents: recent.map(entry => {
    const description = entry.option.description?.trim();
    return description && searchable(description) !== entry.name && names.get(entry.name)! > 1 ? { ...entry, note: description } : entry;
  }) };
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
