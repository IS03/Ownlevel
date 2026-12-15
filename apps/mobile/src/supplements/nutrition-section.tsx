import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, spacing } from '@/design-system';
import { nutritionBlock } from './day-model';
import { DayRegisterSheet, PendingWrite, SupplementSummary } from './day-section';
import type { SupplementSurface } from './use-day';

/**
 * Nutrición's supplements section for the selected day (F1.2b): summary and quick registration, over the same shared reading as
 * Inicio. The administration `LinkRow` below it stays; with no supplement at all this section is simply absent.
 */
export function NutritionSupplements({ surface }: { surface: SupplementSurface }) {
  const [open, setOpen] = useState(false);
  const { controller, state, entry, date } = surface;
  if (!controller) return null;
  const block = nutritionBlock(entry);
  // A dated notice stays until «Entendido», even when the re-read left the day empty.
  if (block.kind === 'hidden' && state.write === 'idle' && !state.notice?.date) return null;
  return (
    <View style={styles.section} testID="nutrition-supplements-section">
      <AppText accessibilityRole="header" variant="title2">Suplementos</AppText>
      <PendingWrite controller={controller} state={state} />
      {block.kind === 'summary' ? (
        <>
          <SupplementSummary onPress={() => setOpen(true)} stale={block.stale} testID="nutrition-supplements-summary" title="Suplementos del día" view={block.view} />
          <Button label="Registrar tomas" onPress={() => setOpen(true)} testID="nutrition-supplements-register" variant="secondary" />
        </>
      ) : null}
      {block.kind === 'unavailable' ? (
        <>
          <AppText muted variant="subheadline">No pudimos cargar tus suplementos de este día. Lo que registraste sigue guardado.</AppText>
          <Button label="Reintentar" onPress={() => void controller.loadDay(date)} testID="nutrition-supplements-retry" variant="quiet" />
        </>
      ) : null}
      {open ? <DayRegisterSheet controller={controller} date={date} entry={entry} onClose={() => setOpen(false)} state={state} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.md } });
