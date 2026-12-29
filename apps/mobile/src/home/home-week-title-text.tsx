import { StyleSheet, View } from 'react-native';

import { AppIcon, AppText, appIconSize, brandTokens, spacing, useOwnlevelTheme } from '@/design-system';

export type HomeWeekTitleProps = { choices: readonly { label: string; value: boolean }[]; onChange: (previous: boolean) => void; previous: boolean };
export const weekTitle = (previous: boolean) => previous ? 'Semana pasada' : 'Esta semana';
export const weekTitleSpoken = (previous: boolean) => `${weekTitle(previous)}. Elegir semana`;

/** The section's title, as before, with the mark that it opens. Only the drawing: the touch belongs to the menu. */
export function HomeWeekTitleText({ previous }: { previous: boolean }) {
  const { colors } = useOwnlevelTheme();
  return <View style={styles.row}>
    <AppText style={styles.text} variant="title2">{weekTitle(previous)}</AppText>
    <AppIcon name="chevronDown" color={colors.textMuted} size={appIconSize.inline} />
  </View>;
}
const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, minHeight: brandTokens.layout.minTouch },
  text: { flexShrink: 1 },
});
