import { StyleSheet, View } from 'react-native';
import { HStack, Menu, Spacer, Toggle } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonStyle, contentShape, disabled, frame, menuIndicator, menuStyle, shapes } from '@expo/ui/swift-ui/modifiers';
import { BrandHost } from '@/design-system/brand-host';
import { haptics } from '@/platform/haptics';
import { WeeklyGoalRow, weeklyGoalSpoken, type WeeklyGoalMenuProps } from './weekly-goal-row';

/** The system menu over a row React Native draws, as in `LoadStepMenu`. */
export function WeeklyGoalMenu({ setting }: WeeklyGoalMenuProps) {
  return <View testID="weekly-goal-menu">
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"><WeeklyGoalRow setting={setting} /></View>
    <BrandHost ignoreSafeArea="all" style={StyleSheet.absoluteFill}>
      <Menu label={<HStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), contentShape(shapes.rectangle())]}><Spacer minLength={0} /></HStack>}
        modifiers={[menuStyle('button'), buttonStyle('plain'), menuIndicator('hidden'), accessibilityLabel(weeklyGoalSpoken(setting)), disabled(!setting.choices.length)]}>
        {setting.choices.map(choice => <Toggle key={choice.key} label={choice.label} isOn={choice.selected}
          onIsOnChange={() => { if (!choice.selected) { haptics.selection(); choice.choose(); } }} />)}
      </Menu>
    </BrandHost>
  </View>;
}
