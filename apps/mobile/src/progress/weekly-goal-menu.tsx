import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { AppSheet, ListRow, PressFeedback, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { WeeklyGoalRow, weeklyGoalSpoken, type WeeklyGoalMenuProps } from './weekly-goal-row';

/** Android/Web: the same choices in a sheet. iOS uses the system menu (weekly-goal-menu.ios.tsx). */
export function WeeklyGoalMenu({ setting }: WeeklyGoalMenuProps) {
  const { colors } = useOwnlevelTheme();
  const [open, setOpen] = useState(false);
  return <>
    <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel={weeklyGoalSpoken(setting)} disabled={!setting.choices.length}
      onPress={() => setOpen(true)} testID="weekly-goal-menu"><WeeklyGoalRow setting={setting} /></PressFeedback>
    {open ? <AppSheet onClose={() => setOpen(false)} closeLabel="Cerrar objetivo semanal" style={{ backgroundColor: colors.background, maxHeight: '70%' }}>
      <ScrollView contentContainerStyle={styles.sheet}>{setting.choices.map(choice => <ListRow key={choice.key} title={choice.label} icon={choice.selected ? 'checkmark' : undefined} chevron={false}
        onPress={() => { setOpen(false); if (!choice.selected) { haptics.selection(); choice.choose(); } }} />)}</ScrollView>
    </AppSheet> : null}
  </>;
}
const styles = StyleSheet.create({ sheet: { padding: spacing.lg } });
