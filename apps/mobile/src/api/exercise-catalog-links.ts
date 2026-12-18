/**
 * F4.1 · Cliente del vínculo ejercicio propio ↔ catálogo (contrato: docs/product/specs/f4-1-catalog-contract.md §2).
 *
 * - La lectura es opt-in (`?catalogLinks=1`). La clave `catalogLinks` tiene su propio estado: si falta (servidor viejo)
 *   o llega mal formada, queda como `unavailable` y la biblioteca personal se lee igual. Vacío ≠ no disponible.
 * - Escrituras: PUT/DELETE del vínculo con CAS por `linkVersion`, y POST de creación con `catalogLink`.
 * - Los 409 que traen verdad del servidor (`CATALOG_LINK_CHANGED` con `current`, `EXERCISE_NAME_TAKEN` con
 *   `existingExerciseId`) los entrega el cliente en `data`; sin esa verdad legible el resultado es `unavailable`.
 */
import type { MobileApiClient } from './client';
import {
  MOBILE_TRAINING_EXERCISES_API_PATH,
  parseMobileTrainingExerciseMutationResponse,
  parseMobileTrainingExercisesResponse,
  type MobileTrainingExercise,
  type MobileTrainingExerciseMutation,
  type MobileTrainingExercisesResponse,
} from './exercises';
import type { MobileReadResult } from './home';
import type { MobileApiMutationResult, MobileApiReadResult } from './results';

export const CATALOG_REF_PATTERN = /^ol:[a-z0-9][a-z0-9-]{0,79}$/;
const MAX_INT = 2147483647;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export type MobileCatalogLink = {
  exerciseId: string;
  catalogRef: string;
  catalogVersion: number;
  linkVersion: number;
  linkedAt: string;
};

/** Estado del servidor para un ejercicio: `linkVersion: null` = nunca tuvo vínculo. */
export type MobileCatalogLinkState = {
  link: MobileCatalogLink | null;
  linkVersion: number | null;
};

export type MobileCatalogLinkTarget = { catalogRef: string; catalogVersion: number };

export type MobileTrainingExercisesWithLinksResponse = MobileTrainingExercisesResponse & {
  catalogLinks: MobileReadResult<{ links: MobileCatalogLink[] }>;
};

export type MobileCreateFromCatalogResponse =
  | { kind: 'created'; exercise: MobileTrainingExercise; catalogLink: MobileCatalogLink; warning?: string }
  /** Solo en un 409 `EXERCISE_NAME_TAKEN`: el ejercicio propio que ya usa ese nombre (null si el servidor no lo informa). */
  | { kind: 'name_taken'; existingExerciseId: string | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function positiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_INT;
}

export function isCatalogLinkTarget(value: unknown): value is MobileCatalogLinkTarget {
  return isRecord(value) && typeof value.catalogRef === 'string' && CATALOG_REF_PATTERN.test(value.catalogRef)
    && positiveInt(value.catalogVersion);
}

export function parseCatalogLink(value: unknown): MobileCatalogLink | undefined {
  if (
    !isRecord(value) || typeof value.exerciseId !== 'string' || !UUID_PATTERN.test(value.exerciseId)
    || typeof value.catalogRef !== 'string' || !CATALOG_REF_PATTERN.test(value.catalogRef)
    || !positiveInt(value.catalogVersion) || !positiveInt(value.linkVersion)
    || typeof value.linkedAt !== 'string' || !TIMESTAMP_PATTERN.test(value.linkedAt)
  ) return undefined;
  return {
    exerciseId: value.exerciseId, catalogRef: value.catalogRef, catalogVersion: value.catalogVersion,
    linkVersion: value.linkVersion, linkedAt: value.linkedAt,
  };
}

function parseState(value: unknown): MobileCatalogLinkState | undefined {
  if (!isRecord(value)) return undefined;
  const linkVersion = value.linkVersion;
  if (linkVersion !== null && !positiveInt(linkVersion)) return undefined;
  if (value.link === null) return { link: null, linkVersion };
  const link = parseCatalogLink(value.link);
  // Un vínculo vigente siempre tiene versión, y es la misma que la del estado.
  if (!link || linkVersion === null || link.linkVersion !== linkVersion) return undefined;
  return { link, linkVersion };
}

/** 200 de PUT/DELETE (`{link, linkVersion}`) o cuerpo de un 409 `CATALOG_LINK_CHANGED` (`{current: {...}}`). */
export function parseCatalogLinkStateBody(value: unknown): MobileCatalogLinkState | undefined {
  if (isRecord(value) && 'current' in value) return parseState(value.current);
  return parseState(value);
}

function parseLinksResult(value: unknown): MobileTrainingExercisesWithLinksResponse['catalogLinks'] {
  if (!isRecord(value) || value.status !== 'ok' || !isRecord(value.data) || !Array.isArray(value.data.links)) {
    return { status: 'unavailable' };
  }
  const links = value.data.links.map(parseCatalogLink);
  if (links.some((link) => !link)) return { status: 'unavailable' };
  const ids = new Set(links.map((link) => link!.exerciseId));
  if (ids.size !== links.length) return { status: 'unavailable' };
  return { status: 'ok', data: { links: links as MobileCatalogLink[] } };
}

/** La biblioteca se valida igual que hoy; `catalogLinks` nunca la hace fallar. */
export function parseMobileTrainingExercisesWithLinksResponse(
  value: unknown,
): MobileTrainingExercisesWithLinksResponse | undefined {
  const base = parseMobileTrainingExercisesResponse(value);
  if (!base) return undefined;
  return { ...base, catalogLinks: parseLinksResult(isRecord(value) ? value.catalogLinks : undefined) };
}

export function parseCreateFromCatalogResponse(value: unknown): MobileCreateFromCatalogResponse | undefined {
  if (!isRecord(value)) return undefined;
  if (value.error === 'EXERCISE_NAME_TAKEN') {
    // El servidor omite la clave si no encontró al dueño del nombre: igual es «nombre ocupado», sin ID.
    const id = value.existingExerciseId ?? null;
    if (id !== null && (typeof id !== 'string' || !UUID_PATTERN.test(id))) return undefined;
    return { kind: 'name_taken', existingExerciseId: id };
  }
  const base = parseMobileTrainingExerciseMutationResponse(value);
  const catalogLink = parseCatalogLink(value.catalogLink);
  if (!base || !catalogLink || catalogLink.exerciseId !== base.exercise.id) return undefined;
  return { kind: 'created', ...base, catalogLink };
}

export const MOBILE_TRAINING_EXERCISES_WITH_LINKS_API_PATH = `${MOBILE_TRAINING_EXERCISES_API_PATH}?catalogLinks=1` as const;

function catalogLinkPath(exerciseId: string): `/${string}` {
  return `${MOBILE_TRAINING_EXERCISES_API_PATH}/${encodeURIComponent(exerciseId)}/catalog-link`;
}

export function fetchMobileTrainingExercisesWithLinks(
  client: MobileApiClient,
  signal?: AbortSignal,
): Promise<MobileApiReadResult<MobileTrainingExercisesWithLinksResponse>> {
  return client.read({
    parse: parseMobileTrainingExercisesWithLinksResponse,
    path: MOBILE_TRAINING_EXERCISES_WITH_LINKS_API_PATH,
    signal,
  });
}

export function putMobileTrainingExerciseCatalogLink(
  client: MobileApiClient,
  exerciseId: string,
  input: MobileCatalogLinkTarget & { expectedLinkVersion: number | null },
): Promise<MobileApiMutationResult<MobileCatalogLinkState>> {
  return client.request({
    body: { catalogRef: input.catalogRef, catalogVersion: input.catalogVersion, expectedLinkVersion: input.expectedLinkVersion },
    method: 'PUT',
    parse: parseCatalogLinkStateBody,
    path: catalogLinkPath(exerciseId),
  });
}

export function deleteMobileTrainingExerciseCatalogLink(
  client: MobileApiClient,
  exerciseId: string,
  expectedLinkVersion: number | null,
): Promise<MobileApiMutationResult<MobileCatalogLinkState>> {
  return client.request({
    body: { expectedLinkVersion },
    method: 'DELETE',
    parse: parseCatalogLinkStateBody,
    path: catalogLinkPath(exerciseId),
  });
}

export function createMobileTrainingExerciseFromCatalog(
  client: MobileApiClient,
  input: {
    exercise: MobileTrainingExerciseMutation;
    routineIds: [] | [string];
    idempotencyKey: string;
    catalogLink: MobileCatalogLinkTarget;
  },
): Promise<MobileApiMutationResult<MobileCreateFromCatalogResponse>> {
  return client.request({
    body: {
      exercise: input.exercise,
      routineIds: input.routineIds,
      idempotencyKey: input.idempotencyKey,
      catalogLink: { catalogRef: input.catalogLink.catalogRef, catalogVersion: input.catalogLink.catalogVersion },
    },
    method: 'POST',
    parse: parseCreateFromCatalogResponse,
    path: MOBILE_TRAINING_EXERCISES_API_PATH,
  });
}
