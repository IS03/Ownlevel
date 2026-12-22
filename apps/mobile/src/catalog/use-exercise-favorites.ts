/**
 * F4.2b · Favoritos en pantalla. Salen de la lectura retenida de la biblioteca (con el catálogo activo trae
 * `favorites`) más los cambios de esta visita:
 *
 * - Marcar o sacar se ve al instante. Si el servidor no lo confirma, vuelve a como estaba (también si eso era un
 *   cambio ya confirmado que ninguna lectura trajo todavía) y un aviso lo dice.
 * - Confirmado, el cambio se sostiene hasta la próxima lectura de favoritos, que manda.
 * - 401/403 explícito: no sobrevive nada, ni lo optimista.
 * - Cada objetivo escribe de a uno; objetivos distintos no se esperan.
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { writeMobileExerciseFavorite, type MobileFavorites, type MobileFavoriteTarget } from '@/api/exercise-favorites';
import { isDeniedResult } from '@/api/results';
import { triggerMetricHaptic } from '@/platform/haptics';
import type { useExerciseLibrary } from '@/training/use-exercise-library';
import { catalogEnabled } from './catalog-feature';
import { favoriteKey, favoritesFrom, isFavorite, UNKNOWN_FAVORITES, type FavoriteOverlay, type FavoriteOverlays } from './favorites-state';

type ExerciseLibrary = ReturnType<typeof useExerciseLibrary>;

export function useExerciseFavorites(library: ExerciseLibrary) {
  const enabled = catalogEnabled();
  const [confirmed, setConfirmed] = useState<MobileFavorites | null>(null);
  const [overlays, setOverlays] = useState<FavoriteOverlays>({});
  /** Lectura vigente cuando una escritura recibió 401/403: no se vuelve a mostrar nada de ella. */
  const [discarded, setDiscarded] = useState<object | null>(null);
  const writing = useRef(new Set<string>());

  const reading = library.current;
  const denied = !enabled || library.denied || (discarded !== null && discarded === reading);
  const read = denied ? undefined : reading?.data.favorites;
  const fromReading = read?.status === 'ok' ? read.data : null;
  // Derivado durante el render, como los vínculos: lo último confirmado sobrevive a una lectura sin favoritos.
  if (denied) {
    if (confirmed) setConfirmed(null);
    if (Object.keys(overlays).length) setOverlays({});
  } else if (fromReading && fromReading !== confirmed) {
    // Una lectura nueva reemplaza lo ya confirmado; lo que sigue en vuelo se conserva encima.
    setConfirmed(fromReading);
    setOverlays((previous) => Object.fromEntries(Object.entries(previous).filter(([, overlay]) => overlay.pending)));
  }
  const stale = library.stale || !fromReading;
  const state = useMemo(() => (denied ? UNKNOWN_FAVORITES : favoritesFrom(fromReading ?? confirmed, stale, overlays)), [confirmed, denied, fromReading, overlays, stale]);

  const known = fromReading ?? confirmed;
  const latest = useRef({ library, state, reading, known, overlays });
  useLayoutEffect(() => { latest.current = { library, state, reading, known, overlays }; });
  const toggle = useCallback(async (target: MobileFavoriteTarget): Promise<void> => {
    const { library: before, state: shown, known: knownBefore, overlays: overlaysBefore } = latest.current;
    const key = favoriteKey(target), was = isFavorite(shown, target);
    if (was === undefined || !before.client || writing.current.has(key)) return;
    const put = (overlay: FavoriteOverlay | null) => setOverlays((previous) => {
      const { [key]: _dropped, ...rest } = previous;
      return overlay ? { ...rest, [key]: overlay } : rest;
    });
    // Si mientras tanto llegó otra lectura de favoritos, manda ella.
    const revert = () => put(latest.current.known === knownBefore ? overlaysBefore[key] ?? null : null);
    writing.current.add(key);
    triggerMetricHaptic();
    put({ favorite: !was, pending: true });
    try {
      const result = await writeMobileExerciseFavorite(before.client, target, !was);
      if (result.status === 'ok') put({ favorite: !was, pending: false });
      else if (isDeniedResult(result)) { put(null); setDiscarded(latest.current.reading ?? null); }
      else {
        revert();
        latest.current.library.announce(result.status === 'not_found' ? 'Ese ejercicio ya no está disponible.'
          : was ? 'No pudimos sacarlo de favoritos. Probá de nuevo.' : 'No pudimos guardarlo en favoritos. Probá de nuevo.', { error: true });
      }
    } catch {
      revert();
      latest.current.library.announce('No pudimos guardar el cambio. Probá de nuevo.', { error: true });
    } finally { writing.current.delete(key); }
    // La relectura confirma (también una respuesta ambigua) o, ante 401/403, deja la biblioteca en «sesión vencida».
    await latest.current.library.changed().catch(() => undefined);
  }, []);

  return { enabled, state, toggle };
}
