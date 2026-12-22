import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button } from '@/design-system';
import { homeBlock } from '@/supplements/day-model';
import { DayRegisterSheet, PendingWrite, SupplementSummary, SupplementsPlace } from '@/supplements/day-section';
import type { SupplementSurface } from '@/supplements/use-day';
import { HEADER_SLACK, homeLayout } from './home-layout';
import { HomeGutter, HomeSection } from './home-ui';

/**
 * Inicio's compact supplements block (F1.2b). It belongs to the same shared reading as Nutrición (one GET per day) and appears only
 * once there is a supplement; a failed read is stated, never an empty block. No row per supplement and no 0/0.
 */
export function HomeSupplements({ surface }: { surface: SupplementSurface | undefined }) {
  const [open, setOpen] = useState(false);
  if (!surface || !surface.controller) return null;
  const { controller, state, entry, date } = surface;
  const block = homeBlock(entry);
  const pending = state.write !== 'idle';
  // A dated notice stays until «Entendido», even when the re-read left the day empty.
  if (block.kind === 'hidden' && !pending && !state.notice?.date) {
    // The first reading of the day: its place is held, so what is below does not move when it lands.
    return !entry || entry.load === 'loading' ? <HomeGutter style={styles.block}><SupplementsPlace compact /></HomeGutter> : null;
  }
  return (
    <View style={styles.block} testID="home-supplements">
      <HomeSection action={block.kind === 'summary' ? 'Registrar' : undefined} accessibilityLabel="Registrar suplementos" onAction={() => setOpen(true)} title="Suplementos">
        <PendingWrite controller={controller} state={state} />
        {block.kind === 'summary' ? <SupplementSummary onPress={() => setOpen(true)} stale={block.stale} testID="home-supplements-summary" title="Suplementos de hoy" view={block.view} /> : null}
        {block.kind === 'unavailable' ? (
          <View style={styles.unavailable}>
            <AppText muted variant="subheadline">No pudimos cargar tus suplementos. Lo que registraste sigue guardado.</AppText>
            <Button label="Reintentar" onPress={() => void controller.loadDay(date)} testID="home-supplements-retry" variant="quiet" />
          </View>
        ) : null}
      </HomeSection>
      {open ? <DayRegisterSheet controller={controller} date={date} entry={entry} onClose={() => setOpen(false)} state={state} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: homeLayout.sectionGap - HEADER_SLACK },
  unavailable: { gap: 8 },
});
