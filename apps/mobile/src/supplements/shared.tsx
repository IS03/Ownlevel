import { useFocusEffect } from 'expo-router';
import { useCallback, useId, useState, type PropsWithChildren } from 'react';
import { View } from 'react-native';

import { AppText, Button, InlineNotice, InlineUnavailable, Skeleton, SkeletonRows, spacing, Surface } from '@/design-system';
import type { SupplementController, SupplementState } from './controller';

/** Saving needs a free write queue and a catalogue confirmed by the last read: stale data is shown, marked, and never written from. */
export const isStale = (state: SupplementState) => state.catalog !== null && (state.load === 'error' || state.load === 'denied');
export const canSave = (state: SupplementState) => state.write === 'idle' && state.load === 'ready' && state.catalog !== null;

/** A unique token per screen instance: only the screen that asked reacts to the confirmation of its write. */
export const useOrigin = () => useId();

/**
 * Gate of every catalogue screen: loading, unavailable and signed-out sessions are never an empty catalogue
 * (missing != zero, empty != unavailable). With a previous catalogue and a failed refresh the data stays visible,
 * marked as not up to date, and saving is blocked until a read confirms it. Revalidates when the screen gains focus.
 */
export function CatalogGate({ controller, state, children }: PropsWithChildren<{ controller: SupplementController | null; state: SupplementState }>) {
  useFocusEffect(useCallback(() => { void controller?.refresh(); }, [controller]));
  if (state.catalog) {
    return (
      <>
        {isStale(state) ? (
          <InlineNotice message={state.load === 'denied' ? 'Necesitás iniciar sesión de nuevo. Mostramos lo último que cargamos, sin poder guardar.' : 'No pudimos actualizar. Mostramos lo último que cargamos y no se puede guardar hasta actualizar.'}>
            <Button label="Actualizar" onPress={() => void controller?.load()} testID="supplement-refresh" variant="quiet" />
          </InlineNotice>
        ) : null}
        {children}
      </>
    );
  }
  if (!controller || state.load === 'loading') return <Skeleton label="Cargando suplementos" testID="supplements-loading"><SkeletonRows count={4} /></Skeleton>;
  if (state.load === 'denied') {
    return <InlineUnavailable message="Necesitás iniciar sesión de nuevo para ver tus suplementos." actionLabel="Reintentar" onAction={() => void controller.load()} />;
  }
  return <InlineUnavailable message="No pudimos cargar tus suplementos. Tus datos están a salvo." actionLabel="Reintentar" onAction={() => void controller.load()} />;
}

/**
 * Result of the last write: an uncertain write is resolved with its own key, never blindly retried. A write in course is told by the
 * control that started it (its button), so it adds no notice here and nothing moves (#1017).
 */
export function WriteStatus({ controller, state }: { controller: SupplementController; state: SupplementState }) {
  const { notice } = state;
  // «Comprobar» keeps its place, with the spinner in it, while it asks again.
  const [recovering, setRecovering] = useState(false);
  const checking = recovering && state.write === 'pending';
  const recover = async () => { setRecovering(true); await controller.recover(); setRecovering(false); };
  if (!checking && (state.write === 'pending' || (state.write !== 'uncertain' && !notice))) return null;
  return (
    <View style={{ gap: spacing.md }}>
      {state.write === 'uncertain' || checking ? (
        <Surface accessibilityRole="alert" style={{ gap: spacing.md }}>
          <AppText variant="headline">Falta confirmar un cambio</AppText>
          <AppText muted variant="subheadline">{notice?.message ?? 'No sabemos si se guardó. Comprobar reenvía el mismo cambio, sin duplicarlo.'}</AppText>
          <Button disabled={checking} label="Comprobar" loading={checking} onPress={() => void recover()} testID="supplement-recover" variant="secondary" />
        </Surface>
      ) : null}
      {state.write === 'blocked' && notice?.kind === 'error' ? (
        <InlineNotice message={notice.message} tone="error">
          <Button label="Comprobar de nuevo" onPress={() => void controller.recover()} testID="supplement-recover" variant="quiet" />
        </InlineNotice>
      ) : null}
      {state.write === 'idle' && notice ? (
        <InlineNotice message={notice.message} tone={notice.kind === 'error' ? 'error' : 'neutral'} />
      ) : null}
    </View>
  );
}
