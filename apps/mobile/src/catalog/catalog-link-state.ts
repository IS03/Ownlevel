/**
 * F4.1 · Estado de los vínculos por ejercicio propio, puro (sin React ni red).
 *
 * - `unknown`: nunca se leyó (o se descartó por una denegación). No hay versión esperada: hay que leer antes de escribir.
 * - `ready`: la última lectura de vínculos fue confirmada por el servidor.
 * - `stale`: la última lectura falló (red, servidor o `catalogLinks: unavailable`); se conserva lo confirmado antes
 *   y no se supone que no hay vínculos (vacío ≠ no disponible).
 *
 * Una denegación explícita (401/403) descarta todo lo retenido, como la biblioteca (`use-exercise-library.ts`).
 */
import type { MobileCatalogLink, MobileCatalogLinkState, MobileTrainingExercisesWithLinksResponse } from '@/api/exercise-catalog-links';

export type CatalogLinksByExercise = Readonly<Record<string, MobileCatalogLinkState>>;

export type CatalogLinksState =
  | { status: 'unknown' }
  | { status: 'ready'; byExercise: CatalogLinksByExercise }
  | { status: 'stale'; byExercise: CatalogLinksByExercise };

export const UNKNOWN_CATALOG_LINKS: CatalogLinksState = { status: 'unknown' };

function retained(state: CatalogLinksState): CatalogLinksByExercise {
  return state.status === 'unknown' ? {} : state.byExercise;
}

/**
 * Lectura confirmada: la lista trae solo vínculos vigentes. Un ejercicio que no figura no tiene vínculo; si una escritura
 * anterior nos dio su `linkVersion` (desvinculado), se conserva para el próximo CAS. Si esa versión quedó vieja, el
 * servidor responde 409 con la verdad.
 */
export function applyLinksRead(
  state: CatalogLinksState,
  catalogLinks: MobileTrainingExercisesWithLinksResponse['catalogLinks'],
): CatalogLinksState {
  if (catalogLinks.status !== 'ok') return markLinksStale(state);
  const before = retained(state);
  const byExercise: Record<string, MobileCatalogLinkState> = {};
  for (const [exerciseId, entry] of Object.entries(before)) {
    if (entry.link === null && entry.linkVersion !== null) byExercise[exerciseId] = entry;
  }
  for (const link of catalogLinks.data.links) byExercise[link.exerciseId] = { link, linkVersion: link.linkVersion };
  return { status: 'ready', byExercise };
}

/** Fallo de red, servidor o lectura de vínculos no disponible: se conserva lo confirmado. */
export function markLinksStale(state: CatalogLinksState): CatalogLinksState {
  return state.status === 'unknown' ? state : { status: 'stale', byExercise: state.byExercise };
}

/** 401/403 explícito: nada protegido sobrevive. */
export function discardLinks(): CatalogLinksState {
  return UNKNOWN_CATALOG_LINKS;
}

/**
 * Respuesta confirmada de una escritura (o la verdad de un 409) para un ejercicio. Sin una lectura previa el estado
 * sigue `unknown`: una sola fila no dice nada de los demás ejercicios, y el que llama vuelve a leer.
 */
export function applyLinkState(state: CatalogLinksState, exerciseId: string, next: MobileCatalogLinkState): CatalogLinksState {
  if (state.status === 'unknown') return state;
  return { status: state.status, byExercise: { ...state.byExercise, [exerciseId]: next } };
}

export function linkFor(state: CatalogLinksState, exerciseId: string): MobileCatalogLink | null | undefined {
  if (state.status === 'unknown') return undefined;
  return state.byExercise[exerciseId]?.link ?? null;
}

/**
 * Versión que va en `expectedLinkVersion`: la conocida, o null si el estado confirmado no tiene fila para ese ejercicio.
 * `undefined` = no se sabe (nunca se leyó): no se escribe a ciegas.
 */
export function expectedLinkVersion(state: CatalogLinksState, exerciseId: string): number | null | undefined {
  if (state.status === 'unknown') return undefined;
  return state.byExercise[exerciseId]?.linkVersion ?? null;
}

/** Ejercicios propios vinculados a una referencia (varias propias pueden apuntar a la misma). */
export function exercisesLinkedTo(state: CatalogLinksState, catalogRef: string): string[] {
  return Object.entries(retained(state))
    .filter(([, entry]) => entry.link?.catalogRef === catalogRef)
    .map(([exerciseId]) => exerciseId)
    .sort();
}
