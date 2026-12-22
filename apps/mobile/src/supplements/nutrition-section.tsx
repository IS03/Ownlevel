import { useIntegrationRequest } from '@/integrations/use-integration-request';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, spacing } from '@/design-system';
import { nutritionBlock } from './day-model';
import { DayRegisterSheet, PendingWrite, SupplementSummary, SupplementsPlace } from './day-section';
import type { SupplementSurface } from './use-day';

/**
 * Nutrición's supplements section for the selected day (F1.2b): summary and quick registration, over the same shared reading as
 * Inicio. The administration `LinkRow` below it stays; with no supplement at all this section is simply absent.
 */
export function NutritionSupplements({ surface }: { surface: SupplementSurface }) {
  const [open, setOpen] = useState<false | { supplementId?: string }>(false);
  const { controller, state, entry, date } = surface;
  // `supplement.log` from outside (F2.1): this day's sheet, scoped to the supplement only if the day's own reading has it.
  useIntegrationRequest(['supplement.log'], request => {
    if (!controller || request.date !== date) return 'wait';
    if (state.write === 'pending' || state.write === 'uncertain' || state.intent || open) return 'done';
    if (entry?.load === 'denied' || entry?.load === 'error') return 'done';
    if (state.write !== 'idle' || entry?.load !== 'ready' || !entry.day) return 'wait';
    if (nutritionBlock(entry).kind !== 'summary') return 'done';
    const id = request.params.supplement;
    setOpen(id && entry.day.supplements.some(s => s.id === id) ? { supplementId: id } : {});
    return 'done';
  });
  if (!controller) return null;
  const block = nutritionBlock(entry);
  // A dated notice stays until «Entendido», even when the re-read left the day empty.
  if (block.kind === 'hidden' && state.write === 'idle' && !state.notice?.date) return !entry || entry.load === 'loading' ? <SupplementsPlace register /> : null;
  return (
    <View style={styles.section} testID="nutrition-supplements-section">
      <AppText accessibilityRole="header" variant="title2">Suplementos</AppText>
      <PendingWrite controller={controller} state={state} />
      {block.kind === 'summary' ? (
        <>
          <SupplementSummary onPress={() => setOpen({})} stale={block.stale} testID="nutrition-supplements-summary" title="Suplementos del día" view={block.view} />
          <Button label="Registrar tomas" onPress={() => setOpen({})} testID="nutrition-supplements-register" variant="secondary" />
        </>
      ) : null}
      {block.kind === 'unavailable' ? (
        <>
          <AppText muted variant="subheadline">No pudimos cargar tus suplementos de este día. Lo que registraste sigue guardado.</AppText>
          <Button label="Reintentar" onPress={() => void controller.loadDay(date)} testID="nutrition-supplements-retry" variant="quiet" />
        </>
      ) : null}
      {open ? <DayRegisterSheet controller={controller} date={date} entry={entry} onClose={() => setOpen(false)} state={state} supplementId={open.supplementId} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.md } });
