import { StyleSheet, View } from 'react-native';
import { Divider, HStack, Menu, Spacer, Toggle } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonStyle, contentShape, frame, menuActionDismissBehavior, menuIndicator, menuStyle, shapes } from '@expo/ui/swift-ui/modifiers';
import { BrandHost } from '@/design-system/brand-host';
import { triggerMetricHaptic } from '@/platform/haptics';
import { CatalogFacetChip } from './catalog-facet-chip';
import { facetAccessibilityLabel, facetLabel, type CatalogFacetMenuProps } from './catalog-facet-menu.types';

/**
 * Regla de selectores compactos (design-2.0.md): un menú nativo por faceta. Queda abierto mientras se marcan opciones
 * (OR dentro de la faceta) y la lista de atrás se actualiza al momento. Como en `HomeAddMenu`, React Native dibuja el
 * botón y el menú va encima con una etiqueta vacía: un host de SwiftUI dentro de un scroll se atrasa respecto de la página.
 */
export function CatalogFacetMenu<T extends string>({ title, options, selected, onToggle, onClear }: CatalogFacetMenuProps<T>) {
  return <View testID={`catalog-facet-${title}`}>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <CatalogFacetChip label={facetLabel({ title, options, selected })} active={selected.length > 0} />
    </View>
    <BrandHost ignoreSafeArea="all" style={StyleSheet.absoluteFill}>
      <Menu label={<HStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), contentShape(shapes.rectangle())]}><Spacer minLength={0} /></HStack>}
        modifiers={[menuStyle('button'), buttonStyle('plain'), menuIndicator('hidden'), menuActionDismissBehavior('disabled'), accessibilityLabel(facetAccessibilityLabel({ title, options, selected }))]}>
        <Toggle label="Todos" isOn={!selected.length} onIsOnChange={() => { if (selected.length) { triggerMetricHaptic(); onClear(); } }} />
        <Divider />
        {options.map((option) => <Toggle key={option.value} label={option.label} isOn={selected.includes(option.value)}
          onIsOnChange={(on) => { if (on !== selected.includes(option.value)) { triggerMetricHaptic(); onToggle(option.value); } }} />)}
      </Menu>
    </BrandHost>
  </View>;
}
