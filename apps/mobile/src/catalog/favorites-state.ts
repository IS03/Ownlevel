/**
 * F4.2b · Favoritos, puro (sin React ni red). `unknown`: nunca se leyeron o se descartaron por 401/403; no se dibuja
 * ninguna estrella (una vacía diría «no es favorito»). `stale`: la última lectura no los trajo y se conserva lo
 * confirmado. Personal y catálogo son espacios separados: un vínculo no copia ni borra favoritos.
 */
import type { MobileFavorites, MobileFavoriteTarget } from '@/api/exercise-favorites';
import type { CatalogEntry } from './catalog-types';

export type FavoritesState =
  | { status: 'unknown' }
  | { status: 'ready' | 'stale'; personal: ReadonlySet<string>; catalog: ReadonlySet<string> };

export const UNKNOWN_FAVORITES: FavoritesState = { status: 'unknown' };

export type FavoriteOverlay = { favorite: boolean; pending: boolean };
export type FavoriteOverlays = Readonly<Record<string, FavoriteOverlay>>;

export function favoriteKey(target: MobileFavoriteTarget): string {
  return `${target.kind}:${target.id}`;
}

/** Lo confirmado más los cambios de esta visita que la lectura todavía no trae. */
export function favoritesFrom(confirmed: MobileFavorites | null, stale: boolean, overlays: FavoriteOverlays): FavoritesState {
  if (!confirmed) return UNKNOWN_FAVORITES;
  const sets = { personal: new Set(confirmed.personal), catalog: new Set(confirmed.catalog) };
  for (const [key, overlay] of Object.entries(overlays)) {
    const split = key.indexOf(':'), set = sets[key.slice(0, split) as MobileFavoriteTarget['kind']], id = key.slice(split + 1);
    if (overlay.favorite) set.add(id); else set.delete(id);
  }
  return { status: stale ? 'stale' : 'ready', ...sets };
}

/** `undefined` = no se sabe. */
export function isFavorite(state: FavoritesState, target: MobileFavoriteTarget): boolean | undefined {
  return state.status === 'unknown' ? undefined : state[target.kind].has(target.id);
}

/** Favoritos de referencias retiradas o que esta versión ya no trae: siguen a la vista para poder sacarlos. */
export function retiredFavorites(state: FavoritesState, entries: readonly CatalogEntry[]): CatalogEntry[] {
  if (state.status === 'unknown') return [];
  const byRef = new Map(entries.map((entry) => [entry.ref, entry]));
  return [...state.catalog].flatMap((ref) => {
    const entry = byRef.get(ref);
    if (entry?.status === 'active') return [];
    return [entry ?? { ref, nameEs: 'Ejercicio del catálogo', status: 'retired' as const, aliases: [], implement: null, muscleGroup: null,
      primary: [], secondary: [], pattern: null, images: { start: null, end: null, single: null } }];
  }).sort((left, right) => left.nameEs.localeCompare(right.nameEs, 'es-AR'));
}
