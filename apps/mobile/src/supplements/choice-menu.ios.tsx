import { View } from 'react-native';
import { Button, HStack, Image, Menu, Spacer, Text } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonStyle, disabled as disabledModifier, foregroundColor, frame, menuIndicator, menuStyle, padding, tint } from '@expo/ui/swift-ui/modifiers';
import { BrandHost } from '@/design-system/brand-host';
import { AppText, spacing, useOwnlevelTheme } from '@/design-system';

export type Choice<T extends string> = { value: T; label: string };
export function ChoiceMenu<T extends string>({ label, value, choices, disabled, onChange }: { label: string; value: T; choices: readonly Choice<T>[]; disabled?: boolean; onChange: (value: T) => void }) {
  const { colors } = useOwnlevelTheme();
  const selected = choices.find(choice => choice.value === value)?.label ?? value;
  return <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.md }} testID={`supplement-menu-${label}`}>
    <AppText style={{ flex: 1 }} variant="body">{label}</AppText>
    <BrandHost matchContents={{ vertical: true }} style={{ flex: 1 }}>
      <Menu label={<HStack modifiers={[frame({ maxWidth: 10000, minHeight: 48, alignment: 'trailing' }), padding({ horizontal: 4 })]}>
        <Text modifiers={[foregroundColor(colors.text)]}>{selected}</Text><Spacer /><Image systemName="chevron.up.chevron.down" size={13} color={colors.textMuted} />
      </HStack>} modifiers={[menuStyle('button'), buttonStyle('plain'), menuIndicator('hidden'), tint(colors.primary), accessibilityLabel(`${label}, ${selected}`), disabledModifier(!!disabled)]}>
        {choices.map(choice => <Button key={choice.value} label={choice.label} systemImage={choice.value === value ? 'checkmark' : undefined} onPress={() => onChange(choice.value)} />)}
      </Menu>
    </BrandHost>
  </View>;
}
