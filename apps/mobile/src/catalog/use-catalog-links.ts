/**
 * F4.2 · Vínculos propio ↔ catálogo en pantalla. El estado sale de la lectura retenida de la biblioteca (que con el
 * catálogo activo trae `catalogLinks`) más las respuestas confirmadas de las escrituras de esta visita:
 *
 * - Lectura confirmada con vínculos → `ready`. Si una lectura posterior no los trae, se conserva lo último confirmado
 *   como `stale` (vacío ≠ no disponible); si nunca se leyeron, `unknown` y no se escribe a ciegas.
 * - Una escritura aplica la verdad del servidor (también la de un 409) hasta que llega una lectura nueva: cada
 *   escritura de training invalida la lectura (ConfirmedReadCache) y la relectura manda.
 * - 401/403 explícito: no sobrevive nada (regla de la biblioteca). La pantalla muestra su estado de sesión vencida.
 *
 * Las reglas de cada escritura (un solo reintento ante 409, nada de reintentos ante respuestas ambiguas) viven en
 * `catalog-link-actions.ts` (#825).
 */
import { useMemo, useRef, useState } from 'react';
import type { MobileTrainingExercise, MobileTrainingExerciseMutation } from '@/api/exercises';
import type { useExerciseLibrary } from '@/training/use-exercise-library';
import { getBundledCatalog } from './bundled-catalog-source';
import { clearCatalogLink, createFromCatalog, setCatalogLink, type CreateFromCatalogResult } from './catalog-link-actions';
import { createNotice, linkWriteNotice } from './catalog-link-messages';
import { applyLinksRead, markLinksStale, UNKNOWN_CATALOG_LINKS, type CatalogLinksState } from './catalog-link-state';
import { catalogEnabled } from './catalog-feature';
import type { CatalogEntry } from './catalog-types';

type ExerciseLibrary = ReturnType<typeof useExerciseLibrary>;

export type CatalogLinks = ReturnType<typeof useCatalogLinks>;

export function useCatalogLinks(library: ExerciseLibrary, createKey: () => string = defaultKey) {
  const enabled = catalogEnabled();
  const [lastConfirmed, setLastConfirmed] = useState<CatalogLinksState>(UNKNOWN_CATALOG_LINKS);
  const [written, setWritten] = useState<{ reading: object | undefined; state: CatalogLinksState } | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  /** Una clave por referencia mientras su creación quedó sin respuesta: reintentar nunca duplica. */
  const keys = useRef(new Map<string, string>());

  const reading = library.current;
  const links = enabled && !library.denied ? reading?.data.catalogLinks : undefined;
  const fromReading = useMemo(() => (links?.status === 'ok' ? applyLinksRead(UNKNOWN_CATALOG_LINKS, links) : null), [links]);
  // Derivado durante el render, como la biblioteca: lo último confirmado sobrevive a una lectura sin vínculos.
  if (!enabled || library.denied) {
    if (lastConfirmed.status !== 'unknown') setLastConfirmed(UNKNOWN_CATALOG_LINKS);
    if (written) setWritten(null);
  } else if (fromReading && fromReading !== lastConfirmed) {
    setLastConfirmed(fromReading);
  }
  const denied = !enabled || library.denied, stale = library.stale;
  const base = useMemo<CatalogLinksState>(() => (denied ? UNKNOWN_CATALOG_LINKS
    : fromReading && !stale ? fromReading
      : markLinksStale(fromReading ?? lastConfirmed)), [denied, fromReading, lastConfirmed, stale]);
  const state = written && written.reading === reading && !library.denied ? written.state : base;

  const begin = () => {
    if (!enabled || !library.client || busy.current || library.pending) return false;
    busy.current = true;
    setPending(true);
    return true;
  };
  const end = () => { busy.current = false; setPending(false); };
  const settle = async (next: CatalogLinksState, denied: boolean) => {
    if (!denied) setWritten({ reading, state: next });
    // La relectura confirma (o, ante 401/403, deja la biblioteca en «sesión vencida»).
    await library.changed().catch(() => undefined);
  };

  const link = async (exercise: MobileTrainingExercise, entry: CatalogEntry) => {
    const catalog = getBundledCatalog();
    if (catalog.status !== 'ready' || !begin() || !library.client) return null;
    try {
      const result = await setCatalogLink(library.client, state, { exerciseId: exercise.id, entry, catalogVersion: catalog.version });
      const notice = linkWriteNotice(result, 'link', exercise.name);
      if (notice) library.announce(notice.message, notice.error ? { error: true } : {});
      await settle(result.state, result.kind === 'denied');
      return result;
    } finally { end(); }
  };

  const unlink = async (exercise: MobileTrainingExercise) => {
    if (!begin() || !library.client) return null;
    try {
      const result = await clearCatalogLink(library.client, state, exercise.id);
      const notice = linkWriteNotice(result, 'unlink', exercise.name);
      if (notice) library.announce(notice.message, notice.error ? { error: true } : {});
      await settle(result.state, result.kind === 'denied');
      return result;
    } finally { end(); }
  };

  /** «Agregar a mis ejercicios»: crea el propio y su vínculo en una operación, sin objetivos ni series sugeridas. */
  const create = async (entry: CatalogEntry, mutation: MobileTrainingExerciseMutation): Promise<CreateFromCatalogResult | null> => {
    const catalog = getBundledCatalog();
    if (!begin() || !library.client) return null;
    const key = keys.current.get(entry.ref) ?? createKey();
    keys.current.set(entry.ref, key);
    try {
      const result = await createFromCatalog(library.client, state, { entry, catalog, mutation, routineIds: [], idempotencyKey: key });
      if (result.kind !== 'ambiguous') keys.current.delete(entry.ref);
      const notice = createNotice(result);
      if (notice) library.announce(notice.message, notice.error ? { error: true } : {});
      await settle(result.state, result.kind === 'denied');
      return result;
    } finally { end(); }
  };

  return { enabled, state, pending, link, unlink, create };
}

function defaultKey(): string {
  return `catalog-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}
