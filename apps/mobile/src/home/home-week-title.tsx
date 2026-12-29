import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppSheet, ListRow, PressFeedback, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { HomeWeekTitleText, weekTitleSpoken, type HomeWeekTitleProps } from './home-week-title-text';

/** Android/Web: the same two weeks in a sheet. iOS uses the system menu (home-week-title.ios.tsx). */
export function HomeWeekTitle({ choices, onChange, previous }: HomeWeekTitleProps) {
  const { colors } = useOwnlevelTheme();
  const [open, setOpen] = useState(false);
  return <>
    <PressFeedback variant="text" radius={radius.inner} accessibilityRole="button" accessibilityLabel={weekTitleSpoken(previous)} onPress={() => setOpen(true)} testID="home-week-title">
      <HomeWeekTitleText previous={previous} />
    </PressFeedback>
    {open ? <AppSheet onClose={() => setOpen(false)} closeLabel="Cerrar semanas" style={{ backgroundColor: colors.background }}>
      <View style={styles.sheet}>{choices.map(choice => <ListRow key={choice.label} title={choice.label} icon={choice.value === previous ? 'checkmark' : undefined} chevron={false}
        onPress={() => { setOpen(false); if (choice.value !== previous) { haptics.selection(); onChange(choice.value); } }} />)}</View>
    </AppSheet> : null}
  </>;
}
const styles = StyleSheet.create({ sheet: { padding: spacing.lg } });
