/**
 * F4.2 · Filtros de Explorar: grupo e implemento (AND entre facetas, OR dentro). El borrador vive en la hoja; «Ver N»
 * aplica y su número es el de la lista que se va a mostrar. Mismo patrón que los filtros de Mis ejercicios.
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { MobileTrainingMuscleGroup } from '@/api/exercises';
import { AppIcon, AppText, Button, GlassSurface, brandTokens, pressedStyle, radius, spacing, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { RoutineFormSheet } from '@/training/routine-form-sheet';
import { RoutineSheetButton } from '@/training/routine-sheet-button';
import { DEFAULT_CATALOG_FILTERS, exploreCatalog, toggleFilter, type CatalogExploreFilters } from './catalog-explore-model';
import type { CatalogIndex } from './catalog-search';

type Props = {
  filters: CatalogExploreFilters; index: CatalogIndex; query: string;
  groupOptions: readonly { value: MobileTrainingMuscleGroup; label: string }[]; implementOptions: readonly string[];
  onApply: (filters: CatalogExploreFilters) => void; onClose: () => void;
};

export function CatalogFilterSheet({ open, ...props }: Props & { open: boolean }) {
  // Igual que los filtros de Mis ejercicios: la hoja queda montada y el borrador arranca de lo aplicado en cada presentación.
  return <RoutineFormSheet open={open} pending={false} onClose={props.onClose}><CatalogFilterForm {...props} /></RoutineFormSheet>;
}

function OptionRows<T extends string>({ options, selected, onToggle }: { options: readonly { value: T; label: string }[]; selected: readonly T[]; onToggle: (value: T) => void }) {
  const { colors } = useOwnlevelTheme();
  return <View>{options.map((option, index) => {
    const on = selected.includes(option.value);
    return <Pressable key={option.value} accessibilityRole="checkbox" accessibilityLabel={option.label} accessibilityState={{ checked: on }} onPress={() => onToggle(option.value)}
      style={[styles.row, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
      {({ pressed }) => <>
        {pressed ? <View pointerEvents="none" style={[styles.pressed, { backgroundColor: colors.text }]} /> : null}
        <AppText style={{ flex: 1 }}>{option.label}</AppText>{on ? <AppIcon name="checkmark" size={15} color={colors.primary} /> : null}
      </>}
    </Pressable>;
  })}</View>;
}

function CatalogFilterForm({ filters, index, query, groupOptions, implementOptions, onApply, onClose }: Props) {
  const [draft, setDraft] = useState<CatalogExploreFilters>(filters);
  const { height } = useWindowDimensions(), reduceMotion = useReduceMotion();
  const count = exploreCatalog(index, query, draft).length;
  return <View style={styles.root} testID="catalog-filters">
    <View style={styles.header}>
      <View style={styles.side}><GlassSurface interactive style={styles.clearShape}>
        <Pressable accessibilityRole="button" accessibilityLabel="Limpiar" onPress={() => setDraft(DEFAULT_CATALOG_FILTERS)}
          style={({ pressed }) => [styles.clear, pressedStyle(pressed, reduceMotion)]}><AppText variant="subheadline">Limpiar</AppText></Pressable>
      </GlassSurface></View>
      <AppText variant="headline" style={{ flex: 1, textAlign: 'center' }}>Filtros</AppText>
      <View style={[styles.side, { alignItems: 'flex-end' }]}><RoutineSheetButton label="Cerrar filtros" icon="close" onPress={onClose} /></View>
    </View>
    <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: height * 0.56 }} contentContainerStyle={styles.content}>
      <AppText variant="headline">Grupo</AppText>
      <OptionRows options={groupOptions} selected={draft.groups} onToggle={(value) => setDraft((previous) => ({ ...previous, groups: toggleFilter(previous.groups, value) }))} />
      <AppText variant="headline" style={styles.label}>Implemento</AppText>
      <OptionRows options={implementOptions.map((value) => ({ value, label: value }))} selected={draft.implements}
        onToggle={(value) => setDraft((previous) => ({ ...previous, implements: toggleFilter(previous.implements, value) }))} />
    </ScrollView>
    <View style={styles.footer}><Button numeric label={`Ver ${count} ${count === 1 ? 'ejercicio' : 'ejercicios'}`} onPress={() => onApply(draft)} testID="catalog-filters-apply" /></View>
  </View>;
}

const styles = StyleSheet.create({
  root: { paddingBottom: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, gap: spacing.sm },
  side: { width: 96 },
  clearShape: { borderRadius: radius.full, alignSelf: 'flex-start' },
  clear: { height: brandTokens.layout.minTouch, borderRadius: radius.full, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  content: { paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.sm },
  label: { marginTop: spacing.sm },
  row: { minHeight: brandTokens.layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  pressed: { ...StyleSheet.absoluteFill, opacity: 0.06 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
});
