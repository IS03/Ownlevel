import { StyleSheet, View } from 'react-native';
import { AppIcon, AppText, brandTokens, spacing, useOwnlevelTheme } from '@/design-system';
import type { LoadStepSetting } from './load-step-storage';

export type LoadStepMenuProps = { name: string; setting: LoadStepSetting; disabled: boolean };
export const loadStepSpoken = ({ name, setting }: Pick<LoadStepMenuProps, 'name' | 'setting'>) => `Paso de carga de ${name}: ${setting.label}`;

/** «± 2,5 kg», as quiet as «Historial» next to it. Only the drawing: the touch belongs to the menu. */
export function LoadStepTrigger({ label }: { label: string }) {
  const { colors } = useOwnlevelTheme();
  return <View style={styles.trigger}>
    <AppText muted numeric variant="caption">± {label}</AppText><AppIcon name="chevronDown" color={colors.textMuted} size={13} />
  </View>;
}
const styles = StyleSheet.create({ trigger: { minHeight: brandTokens.layout.minTouch, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.xs } });
