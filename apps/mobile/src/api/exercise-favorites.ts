/**
 * F4.2b · Cliente de favoritos (contrato: docs/product/specs/f4-2b-favorites-contract.md).
 *
 * - Dos espacios que no se mezclan: `personal` (id de un ejercicio propio) y `catalog` (referencia `ol:<slug>`).
 * - La lectura es opt-in (`?favorites=1`) y viaja con la biblioteca. La clave `favorites` tiene su propio estado: si
 *   falta (servidor viejo) o llega mal formada, queda `unavailable` y lo demás se lee igual. Vacío ≠ no disponible.
 * - PUT marca y DELETE desmarca; idempotentes por estado, sin versión.
 */
import type { MobileApiClient } from './client';
import { CATALOG_REF_PATTERN, parseMobileTrainingExercisesWithLinksResponse, type MobileTrainingExercisesWithLinksResponse } from './exercise-catalog-links';
import { MOBILE_TRAINING_EXERCISES_API_PATH } from './exercises';
import type { MobileReadResult } from './home';
import type { MobileApiMutationResult, MobileApiReadResult } from './results';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type MobileFavoriteTarget = { kind: 'personal' | 'catalog'; id: string };
export type MobileFavoriteState = MobileFavoriteTarget & { favorite: boolean };
export type MobileFavorites = { personal: string[]; catalog: string[] };
export type MobileTrainingExercisesWithCatalogResponse = MobileTrainingExercisesWithLinksResponse & {
  favorites: MobileReadResult<MobileFavorites>;
};

export const MOBILE_EXERCISE_FAVORITES_API_PATH = '/api/mobile/v1/training/exercise-favorites' as const;
export const MOBILE_TRAINING_EXERCISES_WITH_CATALOG_API_PATH = `${MOBILE_TRAINING_EXERCISES_API_PATH}?catalogLinks=1&favorites=1` as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function ids(value: unknown, pattern: RegExp): string[] | undefined {
  return Array.isArray(value) && value.every((id) => typeof id === 'string' && pattern.test(id)) && new Set(value).size === value.length
    ? value as string[] : undefined;
}

function parseFavorites(value: unknown): MobileTrainingExercisesWithCatalogResponse['favorites'] {
  if (!isRecord(value) || value.status !== 'ok' || !isRecord(value.data)) return { status: 'unavailable' };
  const personal = ids(value.data.personal, UUID_PATTERN), catalog = ids(value.data.catalog, CATALOG_REF_PATTERN);
  return personal && catalog ? { status: 'ok', data: { personal, catalog } } : { status: 'unavailable' };
}

/** La biblioteca y los vínculos se validan igual que siempre; `favorites` nunca los hace fallar. */
export function parseMobileTrainingExercisesWithCatalogResponse(value: unknown): MobileTrainingExercisesWithCatalogResponse | undefined {
  const base = parseMobileTrainingExercisesWithLinksResponse(value);
  return base && { ...base, favorites: parseFavorites(isRecord(value) ? value.favorites : undefined) };
}

export function fetchMobileTrainingExercisesWithCatalog(
  client: MobileApiClient,
  signal?: AbortSignal,
): Promise<MobileApiReadResult<MobileTrainingExercisesWithCatalogResponse>> {
  return client.read({ parse: parseMobileTrainingExercisesWithCatalogResponse, path: MOBILE_TRAINING_EXERCISES_WITH_CATALOG_API_PATH, signal });
}

export function writeMobileExerciseFavorite(
  client: MobileApiClient,
  target: MobileFavoriteTarget,
  favorite: boolean,
): Promise<MobileApiMutationResult<MobileFavoriteState>> {
  return client.request({
    body: { kind: target.kind, id: target.id },
    method: favorite ? 'PUT' : 'DELETE',
    // Solo vale la confirmación de lo que se pidió: el mismo objetivo y el mismo estado.
    parse: (value) => isRecord(value) && value.kind === target.kind && value.id === target.id && value.favorite === favorite
      ? { ...target, favorite } : undefined,
    path: MOBILE_EXERCISE_FAVORITES_API_PATH,
  });
}
