import { createContext, forwardRef, useContext, useId, type PropsWithChildren, type ReactElement, type ReactNode } from 'react';
import { InputAccessoryView, Keyboard, Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { layout } from './brand';
import { PressFeedback } from './press-feedback';
import { AppText } from './primitives';
import { spacing } from './tokens';
import { useOwnlevelTheme } from './theme';

/** iOS keyboards with no return key: once they are up there is nothing to tap to put them away. */
const WITHOUT_RETURN: ReadonlySet<TextInputProps['keyboardType']> = new Set(['decimal-pad', 'number-pad', 'numeric', 'phone-pad']);

const SheetConfirms = createContext(false);
/** Wraps the content of a sheet that has its own ✓ in the header: its numeric fields show no «Listo» bar (#891), the ✓ is the way out. */
export function SheetWithConfirm({ children }: PropsWithChildren) {
  return <SheetConfirms.Provider value>{children}</SheetConfirms.Provider>;
}

/**
 * «Listo» above an iOS numeric keyboard (Diseño 2.0, #13). It only closes the keyboard: nothing is saved or changed. A field that
 * brings its own accessory keeps it, a sheet with its own ✓ (`SheetWithConfirm`) shows none, and Android keeps its keyboard's own key. `leading` puts the field's own controls on the same bar;
 * with `wrapLeading` it takes its own line when both do not fit (very large text), instead of breaking words.
 */
export function useKeyboardDone(keyboardType: TextInputProps['keyboardType'], own: string | undefined, leading?: ReactNode, wrapLeading = false): { id: string | undefined; accessory: ReactElement | null } {
  const generated = useId();
  const { colors } = useOwnlevelTheme();
  const confirms = useContext(SheetConfirms);
  if (own || confirms || Platform.OS !== 'ios' || !WITHOUT_RETURN.has(keyboardType)) return { id: own, accessory: null };
  return {
    id: generated,
    accessory: <InputAccessoryView nativeID={generated}>
      <View style={[styles.bar, wrapLeading && styles.wrap, { backgroundColor: colors.surface }]}>
        {leading ? <View style={wrapLeading ? styles.leadingWrap : styles.leading}>{leading}</View> : null}
        <PressFeedback variant="text" accessibilityRole="button" accessibilityLabel="Cerrar teclado" onPress={() => Keyboard.dismiss()} style={styles.button}>
          <AppText variant="headline" style={{ color: colors.primary }}>Listo</AppText>
        </PressFeedback>
      </View>
    </InputAccessoryView>,
  };
}

/**
 * A loose `TextInput` (outside `FieldRow` and `TextField`) with the same «Listo» over the iOS numeric keyboard. The accessory is
 * positioned absolutely by React Native, so it does not change the layout around the input.
 */
export const DoneTextInput = forwardRef<TextInput, TextInputProps>(function DoneTextInput(props, ref) {
  const done = useKeyboardDone(props.keyboardType, props.inputAccessoryViewID);
  return <>
    <TextInput ref={ref} {...props} inputAccessoryViewID={done.id} />
    {done.accessory}
  </>;
});

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: spacing.md },
  wrap: { flexWrap: 'wrap' },
  leading: { flex: 1 },
  /** No `flexShrink`: with both, Yoga measures it as 0 wide and the bar never wraps. */
  leadingWrap: { flexGrow: 1 },
  button: { minHeight: layout.minTouch, minWidth: layout.minTouch, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
});
