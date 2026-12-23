import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppIcon, AppText, PressFeedback, brandTokens, useOwnlevelTheme, type AppIconName } from '@/design-system';

const { space, layout } = brandTokens;

/** Pieces of the Ajustes lists the user orders by hand (Integraciones, Inicio): a titled section, a line and its round icon buttons. */
export function SettingSection({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <View style={{ gap: space.sm }}>
      <AppText accessibilityRole="header" variant="title2">{title}</AppText>
      {children}
    </View>
  );
}

export function SettingIconButton({ icon, label, disabled = false, onPress }: { icon: AppIconName; label: string; disabled?: boolean; onPress: () => void }) {
  const { colors } = useOwnlevelTheme();
  return (
    <PressFeedback
      variant="control"
      radius={brandTokens.radius.full}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        { width: layout.minTouch, minHeight: layout.minTouch, alignItems: 'center', justifyContent: 'center' },
        disabled && { opacity: 0.3 },
      ]}
    >
      <AppIcon name={icon} size={20} color={colors.textMuted} />
    </PressFeedback>
  );
}

export function SettingLine({ children, stacked = false, testID }: PropsWithChildren<{ stacked?: boolean; testID?: string }>) {
  const { colors } = useOwnlevelTheme();
  return (
    <View
      testID={testID}
      style={{
        flexDirection: stacked ? 'column' : 'row',
        alignItems: stacked ? 'stretch' : 'center',
        gap: space.xs,
        minHeight: layout.minTouch,
        paddingVertical: space.sm,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
      }}
    >
      {children}
    </View>
  );
}
