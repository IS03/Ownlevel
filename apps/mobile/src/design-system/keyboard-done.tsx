import { useId, type ReactElement } from 'react';
import { InputAccessoryView, Keyboard, Platform, StyleSheet, View, type TextInputProps } from 'react-native';

import { layout } from './brand';
import { PressFeedback } from './press-feedback';
import { AppText } from './primitives';
import { spacing } from './tokens';
import { useOwnlevelTheme } from './theme';

/** iOS keyboards with no return key: once they are up there is nothing to tap to put them away. */
const WITHOUT_RETURN: ReadonlySet<TextInputProps['keyboardType']> = new Set(['decimal-pad', 'number-pad', 'numeric', 'phone-pad']);

/**
 * «Listo» above an iOS numeric keyboard (Diseño 2.0, #13). It only closes the keyboard: nothing is saved or changed. A field that
 * brings its own accessory keeps it, and Android keeps its keyboard's own key.
 */
export function useKeyboardDone(keyboardType: TextInputProps['keyboardType'], own: string | undefined): { id: string | undefined; accessory: ReactElement | null } {
  const generated = useId();
  const { colors } = useOwnlevelTheme();
  if (own || Platform.OS !== 'ios' || !WITHOUT_RETURN.has(keyboardType)) return { id: own, accessory: null };
  return {
    id: generated,
    accessory: <InputAccessoryView nativeID={generated}>
      <View style={[styles.bar, { backgroundColor: colors.surface }]}>
        <PressFeedback variant="text" accessibilityRole="button" accessibilityLabel="Cerrar teclado" onPress={() => Keyboard.dismiss()} style={styles.button}>
          <AppText variant="headline" style={{ color: colors.primary }}>Listo</AppText>
        </PressFeedback>
      </View>
    </InputAccessoryView>,
  };
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: spacing.md },
  button: { minHeight: layout.minTouch, minWidth: layout.minTouch, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
});
