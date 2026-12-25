import { describe, expect, it } from '@jest/globals';
import type { PersonalFood } from '@/api/nutrition-food';
import type { QuickOption } from '@/api/nutrition-quick';
import { searchToAdd } from './add-search-model';
import { personalFood } from './food-fixture.test-helper';
import { quickOption } from './quick-fixture.test-helper';

const id = (group: number, n: number) => `949${group}0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const meal = (n: number, name: string, description: string | null = null): QuickOption => ({ ...quickOption(), source: { kind: 'saved', id: id(1, n), version: 'a'.repeat(64) }, name, description });
const food = (n: number, name: string, over: Partial<PersonalFood> = {}): PersonalFood => ({ ...personalFood, id: id(2, n), name, ...over });
const names = (r: ReturnType<typeof searchToAdd>) => r.results.map(x => x.option.name);

describe('«Agregar»: one search over saved meals and foods (#949)', () => {
  it('ignores case and accents, in both directions and in both lists', () => {
    const saved = [meal(1, 'Limón con soda')], foods = [food(1, 'LIMON')];
    for (const query of ['limon', 'LIMÓN', ' limón ']) expect(names(searchToAdd({ saved, foods, pinned: [], query }))).toEqual(['LIMON', 'Limón con soda']);
  });
  it('orders pinned, starts with, contains, and A–Z inside each group, mixing both types', () => {
    const saved = [meal(1, 'Bowl de yogur'), meal(2, 'Yogur con granola'), meal(3, 'Zapallo y yogur'), meal(4, 'Desayuno', 'con yogur')], foods = [food(1, 'Yogur'), food(2, 'Arroz'), food(3, 'Crema de yogur')];
    const result = searchToAdd({ saved, foods, pinned: [id(1, 3)], query: 'yog' });
    expect(names(result)).toEqual(['Zapallo y yogur', 'Yogur', 'Yogur con granola', 'Bowl de yogur', 'Crema de yogur', 'Desayuno']);
    expect(result.results.map(r => r.kind)).toEqual(['saved', 'food', 'saved', 'saved', 'food', 'saved']);
    expect(names(searchToAdd({ saved: [...saved].reverse(), foods: [...foods].reverse(), pinned: [id(1, 3)], query: 'yog' }))).toEqual(names(result));
  });
  it('caps each type on its own and says there is more', () => {
    const saved = Array.from({ length: 23 }, (_, i) => meal(i, `Pan ${String(i).padStart(2, '0')}`)), foods = [food(1, 'Pan lactal')];
    const first = searchToAdd({ saved, foods, pinned: [], query: 'pan' });
    expect(first.results.filter(r => r.kind === 'saved')).toHaveLength(20); expect(names(first)).toContain('Pan lactal'); expect(first.more).toBe(true);
    const next = searchToAdd({ saved, foods, pinned: [], query: 'pan', limit: 40 });
    expect(next.results).toHaveLength(24); expect(next.more).toBe(false);
  });
  it('leaves archived foods out and marks one without calories as not usable; zero is not a value to add', () => {
    const foods = [food(1, 'Pan viejo', { isActive: false }), food(2, 'Pan', { calories: null }), food(3, 'Pan cero', { calories: 0 }), food(4, 'Pan ok')];
    expect(searchToAdd({ saved: null, foods, pinned: [], query: 'pan' }).results.map(r => [r.option.name, r.usable])).toEqual([['Pan', false], ['Pan cero', false], ['Pan ok', true]]);
  });
  it('an empty text finds nothing', () => { expect(searchToAdd({ saved: [meal(1, 'A')], foods: null, pinned: [], query: '  ' })).toEqual({ results: [], more: false }); });
});
