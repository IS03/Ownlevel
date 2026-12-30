import { StyleSheet, View } from 'react-native';
import { Button, HStack, Menu, Spacer } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonStyle, contentShape, disabled, frame, menuIndicator, menuStyle, shapes } from '@expo/ui/swift-ui/modifiers';
import { BrandHost } from '@/design-system/brand-host';
import type { MealAddMenuProps } from './meal-add-menu.types';

export function MealAddMenu({ face, height, onSearch, onManual, onQuick, onFood, onPlate, onLayoutContent, testID }: MealAddMenuProps) {
  const unavailable = !onSearch && !onManual && !onQuick && !onFood && !onPlate;
  return <View style={[styles.wrap, height ? { height, width: '100%' } : undefined]}>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={unavailable && styles.disabled}>{face}</View>
    <BrandHost onLayoutContent={onLayoutContent} style={StyleSheet.absoluteFill} testID={testID}>
      <Menu label={<HStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), contentShape(shapes.rectangle())]}><Spacer minLength={0} /></HStack>}
        modifiers={[menuStyle('button'), buttonStyle('plain'), menuIndicator('hidden'), accessibilityLabel('Agregar comida'), disabled(unavailable)]}>
        <Button label="Buscar" systemImage="magnifyingglass" onPress={onSearch} modifiers={[disabled(!onSearch)]} />
        <Button label="A mano" systemImage="square.and.pencil" onPress={onManual} modifiers={[disabled(!onManual)]} />
        <Button label="Rápido" systemImage="bolt" onPress={onQuick} modifiers={[disabled(!onQuick)]} />
        <Button label="Alimento por cantidad" systemImage="scalemass" onPress={onFood} modifiers={[disabled(!onFood)]} />
        <Button label="Plato" systemImage="fork.knife" onPress={onPlate} modifiers={[disabled(!onPlate)]} />
      </Menu>
    </BrandHost>
  </View>;
}

const styles = StyleSheet.create({ wrap: { alignSelf: 'flex-start' }, disabled: { opacity: 0.45 } });
