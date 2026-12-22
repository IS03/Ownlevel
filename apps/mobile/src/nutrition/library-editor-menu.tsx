import { Alert, StyleSheet } from 'react-native';
import { AppIcon, GlassSurface, PressFeedback, radius, useOwnlevelTheme } from '@/design-system';
import type { TrainingMenuAction } from '@/training/routine-context-menu.types';
export type LibraryEditorMenuProps = { actions: TrainingMenuAction[]; disabled: boolean; label?: string };
export function LibraryEditorMenu({ actions, disabled, label = 'Acciones del editor' }: LibraryEditorMenuProps) {
  const { colors } = useOwnlevelTheme();
  return (
    // The press response lives inside the glass: the glass itself is never scaled or faded (Diseño 2.0).
    <GlassSurface interactive style={styles.glass}>
    <PressFeedback
      variant="control"
      radius={radius.full}
      style={styles.hit}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityActions={disabled ? [] : actions.map((a) => ({ name: a.label, label: a.label }))}
      onAccessibilityAction={(e) => {
        if (!disabled) actions.find((a) => a.label === e.nativeEvent.actionName)?.onPress();
      }}
      onPress={() =>
        Alert.alert('Acciones', undefined, [
          ...actions.map((a) => ({
            text: a.label,
            style: a.destructive ? ('destructive' as const) : ('default' as const),
            onPress: a.onPress,
          })),
          { text: 'Cancelar', style: 'cancel' },
        ])
      }
    >
      <AppIcon name="more" color={colors.text} size={20} />
    </PressFeedback>
    </GlassSurface>
  );
}
const styles = StyleSheet.create({
  glass: { width: 44, height: 44, borderRadius: 999, overflow: 'hidden' },
  hit: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
