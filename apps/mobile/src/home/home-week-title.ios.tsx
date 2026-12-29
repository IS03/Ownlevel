import { StyleSheet, View } from 'react-native';
import { HStack, Menu, Spacer, Toggle } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonStyle, contentShape, frame, menuIndicator, menuStyle, shapes } from '@expo/ui/swift-ui/modifiers';

import { BrandHost } from '@/design-system/brand-host';
import { haptics } from '@/platform/haptics';
import { HomeWeekTitleText, weekTitleSpoken, type HomeWeekTitleProps } from './home-week-title-text';

/** The system menu over the title React Native draws, as in `WeeklyGoalMenu`. */
export function HomeWeekTitle({ choices, onChange, previous }: HomeWeekTitleProps) {
  return <View testID="home-week-title">
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"><HomeWeekTitleText previous={previous} /></View>
    <BrandHost ignoreSafeArea="all" style={StyleSheet.absoluteFill}>
      <Menu label={<HStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), contentShape(shapes.rectangle())]}><Spacer minLength={0} /></HStack>}
        modifiers={[menuStyle('button'), buttonStyle('plain'), menuIndicator('hidden'), accessibilityLabel(weekTitleSpoken(previous))]}>
        {choices.map(choice => <Toggle key={choice.label} label={choice.label} isOn={choice.value === previous}
          onIsOnChange={() => { if (choice.value !== previous) { haptics.selection(); onChange(choice.value); } }} />)}
      </Menu>
    </BrandHost>
  </View>;
}
