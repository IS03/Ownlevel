import { StyleSheet, View } from 'react-native';

import { AppIcon, AppText, appIconSize, brandTokens, spacing, useOwnlevelTheme } from '@/design-system';

export type HomeWeekTitleProps = { choices: readonly { label: string; value: boolean }[]; onChange: (previous: boolean) => void; previous: boolean };
export const weekTitle = (previous: boolean) => previous ? 'Semana pasada' : 'Esta semana';
/** Only the names, never their dates (#1010). */
export const WEEK_CHOICES = [{ label: weekTitle(false), value: false }, { label: weekTitle(true), value: true }] as const;
export const weekTitleSpoken = (previous: boolean) => `${weekTitle(previous)}. Elegir semana`;

/**
 * The section's title, as before, with the mark that it opens. Only the drawing: the touch belongs to the menu. The box is always as
 * wide as the longest of the two, so the menu's anchor does not move while it closes over the new title (#1010).
 */
export function HomeWeekTitleText({ previous }: { previous: boolean }) {
  const { colors } = useOwnlevelTheme();
  return <View>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.row, styles.sizer]} testID="home-week-title-sizer">
      <AppText style={styles.text} variant="title2">{weekTitle(true)}</AppText><View style={styles.mark} />
    </View>
    <View style={[styles.row, StyleSheet.absoluteFill]}>
      <AppText style={styles.text} variant="title2">{weekTitle(previous)}</AppText>
      <AppIcon name="chevronDown" color={colors.textMuted} size={appIconSize.inline} />
    </View>
  </View>;
}
const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, minHeight: brandTokens.layout.minTouch },
  text: { flexShrink: 1 },
  sizer: { opacity: 0 }, mark: { width: appIconSize.inline },
});
