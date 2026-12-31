import { Button, HStack, Image, Menu, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { BrandHost } from '@/design-system/brand-host';
import { useNativeFont } from '@/design-system/native-font';
import { accessibilityLabel, disabled, fixedSize, foregroundStyle, frame } from '@expo/ui/swift-ui/modifiers';
import { useWindowDimensions } from 'react-native';
import { brandTokens, spacing, useOwnlevelTheme } from '@/design-system';
import type { ExerciseChoiceProps } from './exercise-choice-menu';
/** Settings-style row: only the value is the menu label, so the glass morph never carries the title. */
export function ExerciseChoiceMenu({ title, value, options, disabled: blocked, onChange }: ExerciseChoiceProps) {
  const font = useNativeFont();
  const { colors } = useOwnlevelTheme();
  const { fontScale, width } = useWindowDimensions();
  const stacked = fontScale > 1.3 || width < 360;
  const label = options.find(option => option.value === value)?.label ?? value;
  const heading = <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(colors.text), fixedSize({ horizontal: false, vertical: true })]}>{title}</Text>;
  const menu = <Menu modifiers={[accessibilityLabel(`${title}: ${label}`), disabled(blocked)]} label={
    <HStack spacing={spacing.sm} modifiers={[frame({ maxWidth: Infinity, alignment: stacked ? 'leading' : 'trailing' })]}>
      {stacked ? null : <Spacer minLength={0} />}
      <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(colors.textMuted), fixedSize({ horizontal: false, vertical: true })]}>{label}</Text>
      <Image systemName="chevron.up.chevron.down" color={colors.textMuted} size={15} />
    </HStack>}>
      {options.map(option => <Button key={option.value} label={option.label} systemImage={value === option.value ? 'checkmark' : undefined} onPress={() => onChange(option.value)} />)}
  </Menu>;
  return <BrandHost matchContents={{ vertical: true }} style={{ width: '100%' }}>
    {stacked
      ? <VStack alignment="leading" spacing={spacing.xs} modifiers={[frame({ maxWidth: Infinity, minHeight: brandTokens.layout.minTouch, alignment: 'leading' })]}>{heading}{menu}</VStack>
      : <HStack spacing={spacing.sm} modifiers={[frame({ maxWidth: Infinity, minHeight: brandTokens.layout.inputHeight })]}>{heading}{menu}</HStack>}
  </BrandHost>;
}
