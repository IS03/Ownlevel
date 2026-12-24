import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { AppSheet, ListRow, PressFeedback, spacing, useOwnlevelTheme } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { LoadStepTrigger, loadStepSpoken, type LoadStepMenuProps } from './load-step-trigger';

/** Android/Web: the same choices in a short sheet. iOS uses the system menu (load-step-menu.ios.tsx). */
export function LoadStepMenu({ name, setting, disabled }: LoadStepMenuProps) {
  const { colors } = useOwnlevelTheme();
  const [open, setOpen] = useState(false), blocked = disabled || !setting.choices.length;
  return <>
    <PressFeedback variant="text" accessibilityRole="button" accessibilityLabel={loadStepSpoken({ name, setting })} disabled={blocked} onPress={() => setOpen(true)} testID="load-step-menu"
      style={blocked && styles.dim}><LoadStepTrigger label={setting.label} /></PressFeedback>
    {open ? <AppSheet onClose={() => setOpen(false)} closeLabel="Cerrar paso de carga" style={[styles.sheet, { backgroundColor: colors.background }]}>
      {setting.choices.map(choice => <ListRow key={choice.key} title={choice.label} icon={choice.selected ? 'checkmark' : undefined} chevron={false}
        onPress={() => { setOpen(false); if (!choice.selected) { haptics.selection(); choice.choose(); } }} />)}
    </AppSheet> : null}
  </>;
}
const styles = StyleSheet.create({ dim: { opacity: 0.45 }, sheet: { padding: spacing.lg } });
