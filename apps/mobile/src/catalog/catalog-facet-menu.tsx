import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon, AppText, PressFeedback, SheetHandle, SheetSurface, brandTokens, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { triggerMetricHaptic } from '@/platform/haptics';
import { CatalogFacetChip } from './catalog-facet-chip';
import { facetAccessibilityLabel, facetLabel, type CatalogFacetMenuProps } from './catalog-facet-menu.types';

/** Android: el mismo botón compacto; las opciones se abren abajo, en dos columnas para no scrollear (una con letra grande). iOS usa el menú nativo. */
export function CatalogFacetMenu<T extends string>({ title, options, selected, onToggle, onClear }: CatalogFacetMenuProps<T>) {
  const { colors } = useOwnlevelTheme();
  const [open, setOpen] = useState(false), { fontScale, height } = useWindowDimensions();
  const option = (key: string, label: string, on: boolean, press: () => void) => <PressFeedback key={key} variant="row" radius={radius.inner} accessibilityRole="checkbox"
    accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={() => { triggerMetricHaptic(); press(); }} style={[styles.option, fontScale > 1.3 && styles.wide]}>
    <AppText style={{ flex: 1 }}>{label}</AppText>{on ? <AppIcon name="checkmark" size={15} color={colors.primary} /> : null}
  </PressFeedback>;
  return <>
    <PressFeedback variant="control" radius={radius.chip} outset={(brandTokens.layout.chipHeight - brandTokens.layout.minTouch) / 2} accessibilityRole="button" accessibilityLabel={facetAccessibilityLabel({ title, options, selected })} accessibilityState={{ expanded: open }}
      onPress={() => setOpen(true)} testID={`catalog-facet-${title}`}><CatalogFacetChip label={facetLabel({ title, options, selected })} active={selected.length > 0} /></PressFeedback>
    <Modal animationType="fade" transparent visible={open} onRequestClose={() => setOpen(false)}><View style={styles.modal}>
      <Pressable accessibilityLabel={`Cerrar ${title.toLocaleLowerCase('es-AR')}`} accessibilityRole="button" onPress={() => setOpen(false)} style={[StyleSheet.absoluteFill, styles.backdrop]} />
      <SheetSurface testID={`catalog-facet-menu-${title}`}><SafeAreaView edges={['bottom']}>
        <SheetHandle /><AppText accessibilityRole="header" variant="headline">{title}</AppText>
        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: height * 0.6 }} contentContainerStyle={styles.options}>{option('todos', 'Todos', !selected.length, onClear)}{options.map((item) => option(item.value, item.label, selected.includes(item.value), () => onToggle(item.value)))}</ScrollView>
      </SafeAreaView></SheetSurface>
    </View></Modal>
  </>;
}

const styles = StyleSheet.create({
  modal: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.35)' },
  options: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: spacing.sm },
  option: { width: '50%', minHeight: brandTokens.layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm },
  wide: { width: '100%' },
});
