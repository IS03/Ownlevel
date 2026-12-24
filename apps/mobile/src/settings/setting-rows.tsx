import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { AppIcon, AppText, PressFeedback, brandTokens, useOwnlevelTheme, type AppIconName } from '@/design-system';

import { useEditorialLayout } from './editorial';

const { space, layout } = brandTokens;

/** Pieces of the Ajustes lists (Inicio, Nutrición, Integraciones): a titled section, a line, its switch and its round icon buttons. */
export function SettingSection({ title, action, children }: PropsWithChildren<{ title: string; action?: ReactNode }>) {
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'space-between' }}>
        <AppText accessibilityRole="header" variant="title2">{title}</AppText>
        {action}
      </View>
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

export function SettingToggle({ detail, disabled = false, label, onChange, title, value }: {
  detail?: string; disabled?: boolean; /** What VoiceOver reads when the title alone is not enough. */ label?: string; onChange: (value: boolean) => void; title: string; value: boolean;
}) {
  const { colors } = useOwnlevelTheme();
  const { largeText } = useEditorialLayout();
  return (
    <SettingLine stacked={largeText}>
      <View style={[{ gap: space.xxs }, largeText ? null : { flex: 1 }]}>
        <AppText muted={disabled} variant="headline">{title}</AppText>
        {detail ? <AppText muted variant="footnote">{detail}</AppText> : null}
      </View>
      <View style={{ alignItems: 'flex-start' }}>
        <Switch accessibilityHint={detail} accessibilityLabel={label ?? title} disabled={disabled} onValueChange={onChange} trackColor={{ true: colors.primary }} value={value} />
      </View>
    </SettingLine>
  );
}
