import { describe, expect, it } from '@jest/globals';
import type { PersonalFood } from '@/api/nutrition-food';
import type { QuickOption } from '@/api/nutrition-quick';
import { addSources, browseSections, searchToAdd, type AddFilter, type AddLists } from './add-search-model';
import { personalFood } from './food-fixture.test-helper';
import { quickOption } from './quick-fixture.test-helper';

const id = (group: number, n: number) => `949${group}0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const meal = (n: number, name: string, description: string | null = null): QuickOption => ({ ...quickOption(), source: { kind: 'saved', id: id(1, n), version: 'a'.repeat(64) }, name, description });
const food = (n: number, name: string, over: Partial<PersonalFood> = {}): PersonalFood => ({ ...personalFood, id: id(2, n), name, ...over });
const recent = (n: number, name: string, lastUsedDate: string, over: Partial<QuickOption> = {}): QuickOption => ({ ...quickOption(false, true), source: { kind: 'suggestion', id: id(3, n), version: 'a'.repeat(64) }, name, lastUsedDate, ...over });
const recipe = (n: number, name: string): QuickOption => ({ ...quickOption(true), source: { kind: 'saved', id: id(4, n), version: 'a'.repeat(64) }, name });
const find = ({ pinned = [], query, filter, ...lists }: Partial<AddLists> & { pinned?: string[]; query: string; filter?: AddFilter }) => searchToAdd(addSources({ saved: null, foods: null, recents: null, ...lists }), pinned, query, filter);
const names = (entries: ReturnType<typeof find>) => entries.map(entry => entry.option.name);

describe('«Agregar»: one search over everything that can be added (#949, #1016)', () => {
  it('ignores case and accents, in both directions and in every list', () => {
    const saved = [meal(1, 'Limón con soda')], foods = [food(1, 'LIMON')], recents = [recent(1, 'Tarta de limón', '2026-10-01')];
    for (const query of ['limon', 'LIMÓN', ' limón ']) expect(names(find({ saved, foods, recents, query }))).toEqual(['LIMON', 'Limón con soda', 'Tarta de limón']);
  });
  it('orders pinned, starts with, contains, and A–Z inside each group, mixing the types', () => {
    const saved = [meal(1, 'Bowl de yogur'), meal(2, 'Yogur con granola'), meal(3, 'Zapallo y yogur'), meal(4, 'Desayuno', 'con yogur')], foods = [food(1, 'Yogur'), food(2, 'Arroz'), food(3, 'Crema de yogur')];
    const result = find({ saved, foods, pinned: [id(1, 3)], query: 'yog' });
    expect(names(result)).toEqual(['Zapallo y yogur', 'Yogur', 'Yogur con granola', 'Bowl de yogur', 'Crema de yogur', 'Desayuno']);
    expect(result.map(r => r.type)).toEqual(['Comida', 'Alimento', 'Comida', 'Comida', 'Alimento', 'Comida']);
    expect(names(find({ saved: [...saved].reverse(), foods: [...foods].reverse(), pinned: [id(1, 3)], query: 'yog' }))).toEqual(names(result));
  });
  it('shows every match, however many, and each one once', () => {
    const saved = Array.from({ length: 60 }, (_, i) => meal(i, `Pan ${String(i).padStart(2, '0')}`));
    const result = find({ saved: [...saved, saved[0]!], foods: [food(1, 'Pan lactal')], query: 'pan' });
    expect(result).toHaveLength(61); expect(new Set(result.map(r => r.key)).size).toBe(61);
  });
  it('leaves archived foods out and marks one without calories as not usable; zero is not a value to add', () => {
    const foods = [food(1, 'Pan viejo', { isActive: false }), food(2, 'Pan', { calories: null }), food(3, 'Pan cero', { calories: 0 }), food(4, 'Pan ok')];
    expect(find({ foods, query: 'pan' }).map(r => [r.option.name, r.usable])).toEqual([['Pan', false], ['Pan cero', false], ['Pan ok', true]]);
  });
  it('an empty text finds nothing', () => { expect(find({ saved: [meal(1, 'A')], query: '  ' })).toEqual([]); });
  it('a filter keeps its own types: recent meals are meals, recipes are not', () => {
    const lists = { saved: [meal(1, 'Pan con queso'), recipe(1, 'Pan casero')], foods: [food(1, 'Pan')], recents: [recent(1, 'Pan de ayer', '2026-10-01')], query: 'pan' };
    expect(names(find({ ...lists, filter: 'meals' }))).toEqual(['Pan con queso', 'Pan de ayer']);
    expect(names(find({ ...lists, filter: 'recipes' }))).toEqual(['Pan casero']);
    expect(names(find({ ...lists, filter: 'foods' }))).toEqual(['Pan']);
  });
});

describe('«Agregar» with nothing typed (#1016)', () => {
  it('recent meals go latest first, without what is already saved exactly the same', () => {
    const recents = [recent(1, 'Empanadas', '2026-09-20'), recent(2, 'PÁSTA', '2026-10-02'), recent(3, 'Asado', '2026-10-01'), recent(4, 'Pasta', '2026-10-02', { calories: 450 })];
    // «PÁSTA» is the saved «Pasta» again; the one with other calories is another meal and stays.
    expect(names(addSources({ saved: [meal(1, 'Pasta')], foods: null, recents }).recents)).toEqual(['Pasta', 'Asado', 'Empanadas']);
  });
  it('a recent meal is hidden only by a saved whole meal that registers exactly the same', () => {
    const same = recent(1, 'Pasta', '2026-10-02'), shown = (lists: Partial<AddLists>) => addSources({ saved: null, foods: null, recents: [same], ...lists }).recents.length;
    expect(shown({ saved: [meal(1, ' pásta ')] })).toBe(0);
    // Origin and composition: a recipe is registered by its ingredients.
    expect(shown({ saved: [recipe(1, 'Pasta')] })).toBe(1);
    // Portion: a food carries its values for an amount.
    expect(shown({ foods: [food(1, 'Pasta', { calories: 300, proteinG: null, carbsG: 20, fatG: 0 })] })).toBe(1);
    // Another description is another meal, and so is a value that is missing instead of zero.
    expect(shown({ saved: [meal(1, 'Pasta', 'con tuco')] })).toBe(1);
    expect(shown({ saved: [{ ...meal(1, 'Pasta'), proteinG: 0 }] })).toBe(1);
    // An archived or unread library hides nothing.
    expect(shown({})).toBe(1);
  });
  it('two recent meals told apart by the server both stay; the same one twice does not', () => {
    const a = recent(1, 'Pasta', '2026-10-02', { description: 'con tuco' }), b = recent(2, 'Pasta', '2026-10-01', { description: 'con crema' }), c = recent(3, 'Pasta', '2026-09-30', { description: 'con crema' });
    const { recents } = addSources({ saved: null, foods: null, recents: [a, b, c, a, recent(4, 'Asado', '2026-09-29', { description: 'con ensalada' })] });
    expect(recents.map(r => r.option.source.id)).toEqual([id(3, 1), id(3, 2), id(3, 3), id(3, 4)]);
    // Same name: the description tells them apart. A name of its own does not need it.
    expect(recents.map(r => r.note)).toEqual(['con tuco', 'con crema', 'con crema', null]);
  });
  it('groups the library by letter, in the alphabet of the index, and keeps the pinned order', () => {
    const sources = addSources({ saved: [meal(1, 'Ñoquis'), meal(2, 'Nueces'), recipe(1, 'Ómelette'), meal(3, '3 huevos')], foods: [food(1, 'Naranja')], recents: null });
    const browse = browseSections(sources, [id(4, 1), id(1, 2), id(1, 99)], 'all');
    expect(names(browse.pinned)).toEqual(['Ómelette', 'Nueces']);
    expect(browse.letters.map(l => [l.key, names(l.data)])).toEqual([['#', ['3 huevos']], ['N', ['Naranja', 'Nueces']], ['Ñ', ['Ñoquis']], ['O', ['Ómelette']]]);
    expect(browse.count).toBe(5);
    const recipes = browseSections(sources, [id(4, 1), id(1, 2)], 'recipes');
    expect([names(recipes.pinned), recipes.letters.map(l => l.key), recipes.count]).toEqual([['Ómelette'], ['O'], 1]);
  });
  it('a list that was not read is not an empty one: the others still show', () => {
    const sources = addSources({ saved: null, foods: [food(1, 'Avena')], recents: null });
    expect(browseSections(sources, [id(1, 1)], 'all')).toMatchObject({ pinned: [], recents: [], count: 1 });
  });
});
