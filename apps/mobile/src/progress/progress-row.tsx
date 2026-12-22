import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppIcon, PressFeedback, radius, spacing, useOwnlevelTheme } from '@/design-system';

/** Flat rows shared by the Nutrition progress surfaces, following AreaRow / FlatRow. */
export function ProgressRow({
  children,
  label,
  onPress,
  testID,
}: {
  children: ReactNode;
  label?: string;
  onPress?: () => void;
  testID?: string;
}) {
  const { colors } = useOwnlevelTheme();
  const content = (
    <>
      {children}
      {onPress ? <AppIcon name="chevronRight" size={17} color={colors.textMuted} /> : null}
    </>
  );
  return onPress ? (
    <PressFeedback
      variant="row"
      radius={radius.inner}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.row, { borderColor: colors.border }]}
    >
      {content}
    </PressFeedback>
  ) : (
    <View
      testID={testID}
      accessible={!!label}
      accessibilityLabel={label}
      style={[styles.row, { borderColor: colors.border }]}
    >
      {content}
    </View>
  );
}
const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 44,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
