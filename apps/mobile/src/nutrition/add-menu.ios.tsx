import { StyleSheet, View } from 'react-native';
import { Button, HStack, Menu, Spacer } from '@expo/ui/swift-ui';
import { BrandHost } from '@/design-system/brand-host';
import { accessibilityHint, accessibilityLabel, buttonStyle, contentShape, disabled, frame, menuIndicator, menuStyle, shapes } from '@expo/ui/swift-ui/modifiers';
import type { NutritionAddMenuProps } from './add-menu.types';
import { NutritionGlassFace } from './day-controls';
/**
 * A tap opens the search; holding it opens the four methods directly.
 * The glass and its label are React Native (they scroll with the page); the native menu sits over them, next to the
 * glass rather than inside it, with an empty label of its own (only the touch area): a SwiftUI host inside a scroll trails the page.
 */
export function NutritionAddMenu({ onManual, onQuick, onFood, onPlate, onSearch }: NutritionAddMenuProps & { onSearch?: () => void }) {
  return <View style={styles.wrap}>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={!onSearch && styles.disabled}>
      <NutritionGlassFace icon="plus" label="Agregar comida" wide />
    </View>
    <BrandHost style={StyleSheet.absoluteFill}>
      <Menu label={<HStack modifiers={[frame({ maxWidth: Infinity, height: 50 }), contentShape(shapes.rectangle())]}><Spacer minLength={0} /></HStack>} onPrimaryAction={onSearch}
        modifiers={[menuStyle('button'), buttonStyle('plain'), menuIndicator('hidden'), frame({ maxWidth: Infinity }), accessibilityLabel('Agregar comida'), accessibilityHint('Mantené apretado para elegir el método'), disabled(!onSearch)]}>
        <Button label="A mano" systemImage="square.and.pencil" onPress={onManual} />
        <Button label="Rápido" systemImage="bolt" onPress={onQuick} />
        <Button label="Alimento por cantidad" systemImage="scalemass" onPress={onFood} />
        <Button label="Plato" systemImage="fork.knife" onPress={onPlate} />
      </Menu>
    </BrandHost>
  </View>;
}
const styles = StyleSheet.create({ wrap: { width: '100%', height: 50 }, disabled: { opacity: 0.45 } });
