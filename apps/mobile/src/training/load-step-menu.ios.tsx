import { StyleSheet, View } from 'react-native';
import { HStack, Menu, Spacer, Toggle } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonStyle, contentShape, disabled as disabledModifier, frame, menuIndicator, menuStyle, shapes } from '@expo/ui/swift-ui/modifiers';
import { BrandHost } from '@/design-system/brand-host';
import { haptics } from '@/platform/haptics';
import { LoadStepTrigger, loadStepSpoken, type LoadStepMenuProps } from './load-step-trigger';

/** The system menu over a trigger React Native draws, as in `CatalogFacetMenu`: a SwiftUI label inside a scroll lags behind the page. */
export function LoadStepMenu({ name, setting, disabled }: LoadStepMenuProps) {
  const blocked = disabled || !setting.choices.length;
  return <View testID="load-step-menu" style={blocked && styles.dim}>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"><LoadStepTrigger label={setting.label} /></View>
    <BrandHost ignoreSafeArea="all" style={StyleSheet.absoluteFill}>
      <Menu label={<HStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), contentShape(shapes.rectangle())]}><Spacer minLength={0} /></HStack>}
        modifiers={[menuStyle('button'), buttonStyle('plain'), menuIndicator('hidden'), accessibilityLabel(loadStepSpoken({ name, setting })), disabledModifier(blocked)]}>
        {setting.choices.map(choice => <Toggle key={choice.key} label={choice.label} isOn={choice.selected}
          onIsOnChange={() => { if (!choice.selected) { haptics.selection(); choice.choose(); } }} />)}
      </Menu>
    </BrandHost>
  </View>;
}
const styles = StyleSheet.create({ dim: { opacity: 0.45 } });
