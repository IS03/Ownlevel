/**
 * F4.1 · Escrituras del vínculo y «crear desde el catálogo», sin UI. Cada función devuelve el estado nuevo y un
 * resultado explícito; nunca supone éxito ante una respuesta ambigua.
 *
 * - 409 `CATALOG_LINK_CHANGED` (encargo de Dirección del 18/12): se aplica la verdad del servidor (`current`) y, si
 *   el estado actual todavía no es el pedido, se reintenta **una sola vez** con la versión nueva. Un segundo 409 se
 *   devuelve como `conflict` con la verdad aplicada. Si `current` ya es lo pedido, es éxito sin reintento.
 * - Red, 5xx o respuesta ilegible: `ambiguous`. No se reintenta: el que llama relee antes de ofrecer reintentar.
 * - 401/403 explícito: `denied`, y el estado queda descartado (regla vigente de la biblioteca). La Sesión activa no
 *   usa este modelo y conserva su propia excepción.
 */
import { isDeniedResult, type MobileApiMutationResult } from '@/api/results';
import type { MobileApiClient } from '@/api/client';
import type { MobileTrainingExercise, MobileTrainingExerciseMutation } from '@/api/exercises';
import {
  createMobileTrainingExerciseFromCatalog,
  deleteMobileTrainingExerciseCatalogLink,
  putMobileTrainingExerciseCatalogLink,
  type MobileCatalogLink,
  type MobileCatalogLinkState,
} from '@/api/exercise-catalog-links';
import type { BundledCatalog, CatalogEntry } from './catalog-types';
import { normalizeSearch } from './catalog-search';
import {
  applyLinkState,
  discardLinks,
  expectedLinkVersion,
  linkFor,
  markLinksStale,
  type CatalogLinksState,
} from './catalog-link-state';

export type CatalogLinkWriteResult =
  | { kind: 'done'; state: CatalogLinksState; current: MobileCatalogLinkState }
  /** Dos 409 seguidos: `current` es la verdad del servidor, ya aplicada. */
  | { kind: 'conflict'; state: CatalogLinksState; current: MobileCatalogLinkState }
  | { kind: 'archived'; state: CatalogLinksState }
  /** El ejercicio no existe o no es del usuario: hay que releer la biblioteca. */
  | { kind: 'not_found'; state: CatalogLinksState }
  | { kind: 'validation'; state: CatalogLinksState; message: string }
  | { kind: 'denied'; state: CatalogLinksState }
  | { kind: 'ambiguous'; state: CatalogLinksState }
  /** Nunca se leyeron los vínculos: no hay versión esperada y no se escribe a ciegas. */
  | { kind: 'needs_read'; state: CatalogLinksState }
  /** Las referencias retiradas se conservan para vínculos viejos, pero nunca se usan para uno nuevo. */
  | { kind: 'retired'; state: CatalogLinksState };

type Attempt = (expected: number | null) => Promise<MobileApiMutationResult<MobileCatalogLinkState>>;

async function writeWithOneRetry(
  state: CatalogLinksState,
  exerciseId: string,
  attempt: Attempt,
  satisfied: (current: MobileCatalogLinkState) => boolean,
): Promise<CatalogLinkWriteResult> {
  const expected = expectedLinkVersion(state, exerciseId);
  if (expected === undefined) return { kind: 'needs_read', state };
  let version: number | null = expected;
  let current = state;
  for (let round = 0; round < 2; round += 1) {
    const result = await attempt(version);
    if (result.status === 'ok') {
      return { kind: 'done', state: applyLinkState(current, exerciseId, result.data), current: result.data };
    }
    if (isDeniedResult(result)) return { kind: 'denied', state: discardLinks() };
    if (result.status === 'conflict' && result.code === 'CATALOG_LINK_CHANGED' && result.data) {
      current = applyLinkState(current, exerciseId, result.data);
      if (satisfied(result.data)) return { kind: 'done', state: current, current: result.data };
      if (round === 1) return { kind: 'conflict', state: current, current: result.data };
      version = result.data.linkVersion;
      continue;
    }
    if (result.status === 'conflict' && result.code === 'EXERCISE_ARCHIVED') return { kind: 'archived', state: current };
    if (result.status === 'not_found') return { kind: 'not_found', state: current };
    if (result.status === 'validation') return { kind: 'validation', state: current, message: result.message };
    return { kind: 'ambiguous', state: markLinksStale(current) };
  }
  return { kind: 'ambiguous', state: markLinksStale(current) };
}

function sameTarget(link: MobileCatalogLink | null, entry: CatalogEntry, catalogVersion: number): boolean {
  return link !== null && link.catalogRef === entry.ref && link.catalogVersion === catalogVersion;
}

/** Vincula o cambia el vínculo de un ejercicio propio a una entrada del catálogo empaquetado. */
export function setCatalogLink(
  client: MobileApiClient,
  state: CatalogLinksState,
  input: { exerciseId: string; entry: CatalogEntry; catalogVersion: number },
): Promise<CatalogLinkWriteResult> {
  if (input.entry.status === 'retired') return Promise.resolve({ kind: 'retired', state });
  return writeWithOneRetry(
    state,
    input.exerciseId,
    (expected) => putMobileTrainingExerciseCatalogLink(client, input.exerciseId, {
      catalogRef: input.entry.ref, catalogVersion: input.catalogVersion, expectedLinkVersion: expected,
    }),
    (current) => sameTarget(current.link, input.entry, input.catalogVersion),
  );
}

/** Desvincula. El ejercicio propio, sus rutinas, sesiones, historial y récords no cambian. */
export function clearCatalogLink(
  client: MobileApiClient,
  state: CatalogLinksState,
  exerciseId: string,
): Promise<CatalogLinkWriteResult> {
  return writeWithOneRetry(
    state,
    exerciseId,
    (expected) => deleteMobileTrainingExerciseCatalogLink(client, exerciseId, expected),
    (current) => current.link === null,
  );
}

// ------------------------------------------------------------------ crear desde el catálogo

/** El modo de peso solo se sugiere donde el implemento no deja dudas; el editor igual lo pregunta. */
function suggestedWeightMode(entry: CatalogEntry): string | null {
  if (entry.implement === 'Mancuernas') return 'Por mancuerna';
  if (entry.implement === 'Peso corporal') return 'Peso corporal';
  return 'Peso total';
}

/** Payload del contrato de creación vigente: solo campos del ejercicio propio, nada del catálogo. */
export function personalMutationFromCatalog(entry: CatalogEntry): MobileTrainingExerciseMutation {
  return {
    name: entry.nameEs, muscleGroup: entry.muscleGroup, muscleGroupLabel: null, implement: entry.implement,
    weightMode: suggestedWeightMode(entry), suggestedSets: null, suggestedReps: null, suggestedWeight: null,
    suggestedRir: null, suggestedRestMinSeconds: null, suggestedRestMaxSeconds: null, notes: null,
  };
}

/** Aproxima la unicidad del servidor (`lower(nombre)` por usuario); el 409 del servidor manda igual. */
function sameStoredName(left: string, right: string): boolean {
  const key = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-AR');
  return key(left) === key(right);
}

export type CreateFromCatalogPlan =
  | { kind: 'retired' }
  /** Ya hay un propio activo vinculado a esta referencia: se abre ese, no se duplica. */
  | { kind: 'already-linked'; personal: MobileTrainingExercise }
  /**
   * Propios activos sin vínculo con el mismo nombre o un alias: se ofrece vincular uno o crear igual. Si otro propio ya
   * usa el nombre del catálogo, `nameOwner` lo indica: «crear igual» necesita otro nombre (o restaurar si está archivado).
   */
  | { kind: 'suggest-link'; candidates: MobileTrainingExercise[]; mutation: MobileTrainingExerciseMutation; nameOwner: MobileTrainingExercise | null }
  /** El nombre lo usa un propio archivado: crear fallaría; se ofrece restaurarlo (y vincularlo). */
  | { kind: 'suggest-restore'; personal: MobileTrainingExercise }
  /** El nombre lo usa un propio activo ya vinculado a otra referencia: crear fallaría; se ofrece cambiar el nombre. */
  | { kind: 'name-taken'; personal: MobileTrainingExercise; mutation: MobileTrainingExerciseMutation }
  | { kind: 'create'; mutation: MobileTrainingExerciseMutation };

/** Nunca un duplicado automático. Con vínculos desconocidos (`unknown`) no se marca nada como vinculado. */
export function planCreateFromCatalog(
  entry: CatalogEntry,
  personals: readonly MobileTrainingExercise[],
  links: CatalogLinksState,
): CreateFromCatalogPlan {
  if (entry.status === 'retired') return { kind: 'retired' };
  const linked = personals.find((personal) => personal.isActive && linkFor(links, personal.id)?.catalogRef === entry.ref);
  if (linked) return { kind: 'already-linked', personal: linked };
  const mutation = personalMutationFromCatalog(entry);
  const names = new Set([entry.nameEs, ...entry.aliases].map(normalizeSearch));
  const candidates = personals.filter((personal) => personal.isActive && !linkFor(links, personal.id)
    && names.has(normalizeSearch(personal.name)));
  const owner = personals.find((personal) => sameStoredName(personal.name, entry.nameEs));
  if (candidates.length) return { kind: 'suggest-link', candidates, mutation, nameOwner: owner ?? null };
  if (owner && !owner.isActive) return { kind: 'suggest-restore', personal: owner };
  if (owner) return { kind: 'name-taken', personal: owner, mutation };
  return { kind: 'create', mutation };
}

export type CreateFromCatalogResult =
  | { kind: 'created'; state: CatalogLinksState; exercise: MobileTrainingExercise; link: MobileCatalogLink; warning?: string }
  | { kind: 'name_taken'; state: CatalogLinksState; existingExerciseId: string | null }
  | { kind: 'catalog_missing'; state: CatalogLinksState }
  | { kind: 'retired'; state: CatalogLinksState }
  | { kind: 'validation'; state: CatalogLinksState; message: string }
  /** Respuesta definitiva 404 (por ejemplo, la rutina elegida ya no existe): se relee la biblioteca, sin reintento. */
  | { kind: 'not_found'; state: CatalogLinksState; message: string }
  | { kind: 'denied'; state: CatalogLinksState }
  /** Sin respuesta legible: reintentar con la **misma** clave es seguro (la creación vinculada es idempotente). */
  | { kind: 'ambiguous'; state: CatalogLinksState }
  /** La clave ya se usó con otros datos: error de sistema, no se reintenta. */
  | { kind: 'failed'; state: CatalogLinksState };

/** Crea el ejercicio propio y su vínculo en una sola operación del servidor (POST con `catalogLink`). */
export async function createFromCatalog(
  client: MobileApiClient,
  state: CatalogLinksState,
  input: {
    entry: CatalogEntry;
    catalog: BundledCatalog;
    mutation: MobileTrainingExerciseMutation;
    routineIds: [] | [string];
    /** Hasta 100 caracteres en este camino (el servidor le agrega un prefijo a la creación interna). */
    idempotencyKey: string;
  },
): Promise<CreateFromCatalogResult> {
  if (input.catalog.status !== 'ready') return { kind: 'catalog_missing', state };
  if (input.entry.status === 'retired') return { kind: 'retired', state };
  const result = await createMobileTrainingExerciseFromCatalog(client, {
    exercise: input.mutation,
    routineIds: input.routineIds,
    idempotencyKey: input.idempotencyKey,
    catalogLink: { catalogRef: input.entry.ref, catalogVersion: input.catalog.version },
  });
  if (result.status === 'ok' && result.data.kind === 'created') {
    const { exercise, catalogLink, warning } = result.data;
    return {
      kind: 'created',
      state: applyLinkState(state, exercise.id, { link: catalogLink, linkVersion: catalogLink.linkVersion }),
      exercise,
      link: catalogLink,
      ...(warning === undefined ? {} : { warning }),
    };
  }
  if (isDeniedResult(result)) return { kind: 'denied', state: discardLinks() };
  if (result.status === 'conflict' && result.code === 'EXERCISE_NAME_TAKEN' && result.data?.kind === 'name_taken') {
    return { kind: 'name_taken', state, existingExerciseId: result.data.existingExerciseId };
  }
  if (result.status === 'conflict' && result.code === 'IDEMPOTENCY_KEY_REUSED') return { kind: 'failed', state };
  if (result.status === 'validation') return { kind: 'validation', state, message: result.message };
  if (result.status === 'not_found') return { kind: 'not_found', state, message: result.message };
  return { kind: 'ambiguous', state: markLinksStale(state) };
}
