import { describe, expect, it } from '@jest/globals';
import { favoritesFrom, isFavorite, retiredFavorites, UNKNOWN_FAVORITES } from './favorites-state';
import type { CatalogEntry } from './catalog-types';

const id = '22222222-2222-4222-8222-222222222222';
const entry = (ref: string, nameEs: string, status: CatalogEntry['status']): CatalogEntry => ({ ref, nameEs, status, aliases: [], implement: null, muscleGroup: null, primary: [], secondary: [], pattern: null, images: { start: null, end: null, single: null } });

describe('estado de favoritos', () => {
  it('nunca leído no es «sin favoritos»', () => {
    expect(favoritesFrom(null, false, { [`personal:${id}`]: { favorite: true, pending: true } })).toEqual(UNKNOWN_FAVORITES);
    expect(isFavorite(UNKNOWN_FAVORITES, { kind: 'personal', id })).toBeUndefined();
    expect(isFavorite(favoritesFrom({ personal: [], catalog: [] }, false, {}), { kind: 'personal', id })).toBe(false);
  });

  it('suma los cambios de la visita en su espacio, sin tocar el otro', () => {
    const state = favoritesFrom({ personal: [id], catalog: ['ol:a'] }, true, { 'catalog:ol:b': { favorite: true, pending: true }, 'catalog:ol:a': { favorite: false, pending: false } });
    expect(state).toEqual({ status: 'stale', personal: new Set([id]), catalog: new Set(['ol:b']) });
  });

  it('las retiradas y las que esta versión no trae siguen a la vista, sin código interno', () => {
    const state = favoritesFrom({ personal: [], catalog: ['ol:viva', 'ol:vieja', 'ol:ausente'] }, false, {});
    expect(retiredFavorites(state, [entry('ol:viva', 'Viva', 'active'), entry('ol:vieja', 'Vieja', 'retired'), entry('ol:otra', 'Otra', 'retired')]).map((item) => [item.ref, item.nameEs]))
      .toEqual([['ol:ausente', 'Ejercicio del catálogo'], ['ol:vieja', 'Vieja']]);
    expect(retiredFavorites(UNKNOWN_FAVORITES, [])).toEqual([]);
  });
});
