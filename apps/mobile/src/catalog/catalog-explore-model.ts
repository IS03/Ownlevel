/**
 * F4.2 · Explorar, puro (sin React ni red). La búsqueda es la de #825 (`searchCatalog`); acá se suman los filtros, el
 * contador, la señal «En tu biblioteca» y el texto de cada fila.
 *
 * Filtros: AND entre facetas (grupo y implemento), OR dentro de cada faceta. El contador es siempre el largo de la
 * lista que se muestra. Los favoritos (F4.2b) se filtran en la pantalla; no hay filtros de rutina: el catálogo no es
 * personal.
 */
import type { MobileTrainingExercise, MobileTrainingMuscleGroup } from '@/api/exercises';
import { EXERCISE_IMPLEMENT_OPTIONS, MUSCLE_GROUP_OPTIONS, muscleGroupLabel } from '@/training/exercise-library-model';
import { linkFor, type CatalogLinksState } from './catalog-link-state';
import { REGION_LABELS, searchCatalog, type CatalogIndex } from './catalog-search';
import type { CatalogEntry, MuscleRegion } from './catalog-types';

export type CatalogExploreFilters = { groups: readonly MobileTrainingMuscleGroup[]; implements: readonly string[] };

export const DEFAULT_CATALOG_FILTERS: CatalogExploreFilters = { groups: [], implements: [] };

export function catalogFilterCount(filters: CatalogExploreFilters): number {
  return filters.groups.length + filters.implements.length;
}

export function matchesCatalogFilters(entry: CatalogEntry, filters: CatalogExploreFilters): boolean {
  const group = !filters.groups.length || (entry.muscleGroup !== null && filters.groups.includes(entry.muscleGroup));
  const implement = !filters.implements.length || (entry.implement !== null && filters.implements.includes(entry.implement));
  return group && implement;
}

/** Resultados en el orden de la búsqueda (relevancia; sin consulta, alfabético), filtrados. */
export function exploreCatalog(index: CatalogIndex, query: string, filters: CatalogExploreFilters): CatalogEntry[] {
  return searchCatalog(index, query).filter((entry) => matchesCatalogFilters(entry, filters));
}

/** Opciones de grupo que usan las referencias activas, en el orden de la biblioteca personal (nunca una que dé 0). */
export function catalogGroupOptions(entries: readonly CatalogEntry[]): { value: MobileTrainingMuscleGroup; label: string }[] {
  const used = new Set(entries.filter((entry) => entry.status === 'active').map((entry) => entry.muscleGroup));
  return MUSCLE_GROUP_OPTIONS.filter((option) => used.has(option.value));
}

/** Implementos que usan las referencias activas, en el orden del vocabulario de la biblioteca personal. */
export function catalogImplementOptions(entries: readonly CatalogEntry[]): string[] {
  const used = new Set(entries.filter((entry) => entry.status === 'active').map((entry) => entry.implement));
  return EXERCISE_IMPLEMENT_OPTIONS.filter((option) => used.has(option));
}

export function toggleFilter<T>(values: readonly T[], value: T): T[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

/** «Pecho · Barra». Nombre completo con implemento va aparte, como título de la fila. */
export function catalogSummary(entry: Pick<CatalogEntry, 'muscleGroup' | 'implement'>): string {
  return [entry.muscleGroup ? muscleGroupLabel(entry.muscleGroup) : null, entry.implement].filter(Boolean).join(' · ');
}

export function regionList(regions: readonly MuscleRegion[]): string {
  return regions.map((region) => REGION_LABELS[region]).join(', ');
}

/**
 * Referencias con al menos un ejercicio propio activo vinculado en una lectura confirmada (`ready`, o `stale` que
 * conserva lo último confirmado). Con `unknown` (nunca leído o descartado por 401/403) no se marca nada: nunca se
 * infiere un vínculo.
 */
export function linkedCatalogRefs(state: CatalogLinksState, personals: readonly MobileTrainingExercise[]): ReadonlySet<string> {
  const refs = new Set<string>();
  if (state.status === 'unknown') return refs;
  for (const personal of personals) {
    if (!personal.isActive) continue;
    const ref = linkFor(state, personal.id)?.catalogRef;
    if (ref) refs.add(ref);
  }
  return refs;
}

/** Ejercicios propios (activos y archivados) vinculados a una referencia, por nombre. Nada se infiere. */
export function personalsLinkedTo(
  state: CatalogLinksState,
  personals: readonly MobileTrainingExercise[],
  catalogRef: string,
): MobileTrainingExercise[] {
  if (state.status === 'unknown') return [];
  return personals
    .filter((personal) => linkFor(state, personal.id)?.catalogRef === catalogRef)
    .sort((left, right) => left.name.localeCompare(right.name, 'es-AR'));
}

/** Slug de ruta (`press-banca-barra`) ↔ referencia (`ol:press-banca-barra`): sin «:» en la URL. */
export function catalogRefFromSlug(slug: string | undefined): string | null {
  return slug && /^[a-z0-9][a-z0-9-]{0,79}$/.test(slug) ? `ol:${slug}` : null;
}

export function catalogSlug(ref: string): string {
  return ref.startsWith('ol:') ? ref.slice(3) : ref;
}
