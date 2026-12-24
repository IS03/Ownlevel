import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon, AppText, appIconSize, brandTokens, spacing, useOwnlevelTheme } from '@/design-system';
import type { WeeklyGoalSetting } from './weekly-goal';

export type WeeklyGoalMenuProps = { setting: WeeklyGoalSetting };
export const weeklyGoalSpoken = ({ goal, label }: WeeklyGoalSetting) => `Objetivo semanal: ${goal === null ? label : `${goal} ${goal === 1 ? 'sesión' : 'sesiones'}`}`;

/** «Objetivo semanal … 4», drawn like a `LinkRow` that opens. Only the drawing: the touch belongs to the menu. */
export function WeeklyGoalRow({ setting }: WeeklyGoalMenuProps) {
  const { colors } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions();
  return <View style={styles.row}>
    <View style={[styles.text, fontScale <= 1.3 && styles.inline]}><AppText style={styles.label}>Objetivo semanal</AppText><AppText muted numeric>{setting.label}</AppText></View>
    <AppIcon name="chevronDown" color={colors.textMuted} size={appIconSize.inline} />
  </View>;
}
const styles = StyleSheet.create({
  row: { minHeight: brandTokens.layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  text: { flex: 1 }, inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, label: { flexGrow: 1, flexShrink: 1 },
});
