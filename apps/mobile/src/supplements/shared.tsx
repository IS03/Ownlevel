import { type PropsWithChildren } from 'react';
import { View } from 'react-native';

import { AppText, Button, InlineNotice, InlineUnavailable, LoadingState, spacing, Surface } from '@/design-system';
import type { SupplementController, SupplementState } from './controller';

/**
 * Gate of every catalogue screen: loading, unavailable and signed-out sessions are never an empty catalogue
 * (missing != zero, empty != unavailable). Children render only with a confirmed catalogue.
 */
export function CatalogGate({ controller, state, children }: PropsWithChildren<{ controller: SupplementController | null; state: SupplementState }>) {
  if (state.catalog) return <>{children}</>;
  if (!controller || state.load === 'loading') return <LoadingState label="Cargando suplementos" />;
  if (state.load === 'denied') {
    return <InlineUnavailable message="Necesitás iniciar sesión de nuevo para ver tus suplementos." actionLabel="Reintentar" onAction={() => void controller.load()} />;
  }
  return <InlineUnavailable message="No pudimos cargar tus suplementos. Tus datos están a salvo." actionLabel="Reintentar" onAction={() => void controller.load()} />;
}

/** Result of the last write: a pending/uncertain write is resolved with its own key, never blindly retried. */
export function WriteStatus({ controller, state }: { controller: SupplementController; state: SupplementState }) {
  const { notice } = state;
  return (
    <View style={{ gap: spacing.md }}>
      {state.write === 'pending' ? <InlineNotice message="Guardando…" tone="busy" /> : null}
      {state.write === 'uncertain' ? (
        <Surface accessibilityRole="alert" style={{ gap: spacing.md }}>
          <AppText variant="headline">Falta confirmar un cambio</AppText>
          <AppText muted variant="subheadline">{notice?.message ?? 'No sabemos si se guardó. Comprobar reenvía el mismo cambio, sin duplicarlo.'}</AppText>
          <Button label="Comprobar" onPress={() => void controller.recover()} testID="supplement-recover" variant="secondary" />
        </Surface>
      ) : null}
      {state.write !== 'uncertain' && notice ? (
        <InlineNotice message={notice.message} tone={notice.kind === 'error' ? 'error' : 'neutral'} />
      ) : null}
    </View>
  );
}
