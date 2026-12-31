import { AppTextInput } from './app-text-input';
import { createContext, forwardRef, useContext, useId, type PropsWithChildren, type ReactElement, type ReactNode } from 'react';
import { InputAccessoryView, Keyboard, Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { layout } from './brand';
import { GlassGroup } from './glass';
import { GlassPressTarget, PressFeedback } from './press-feedback';
import { AppIcon } from './icons';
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
 * with `wrapLeading` it takes its own line when both do not fit (very large text), instead of breaking words. `glass` drops the solid bar:
 * the controls float over the content, with a ✓, or with the word («label») on sheets whose header already has a ✓ that saves.
 */
export function useKeyboardDone(keyboardType: TextInputProps['keyboardType'], own: string | undefined, leading?: ReactNode, wrapLeading = false, glass: boolean | 'label' = false): { id: string | undefined; accessory: ReactElement | null } {
  const generated = useId();
  const { colors } = useOwnlevelTheme();
  const confirms = useContext(SheetConfirms);
  // With glass controls on the bar (− + and ✓) they share one container.
  const Bar = glass ? GlassGroup : View;
  if (own || confirms || Platform.OS !== 'ios' || !WITHOUT_RETURN.has(keyboardType)) return { id: own, accessory: null };
  return {
    id: generated,
    accessory: <InputAccessoryView nativeID={generated}>
      <Bar style={[styles.bar, wrapLeading && styles.wrap, glass && styles.glassBar, { backgroundColor: glass ? 'transparent' : colors.surface }]}>
        {leading ? <View style={wrapLeading ? styles.leadingWrap : styles.leading}>{leading}</View> : null}
        {glass ? <GlassPressTarget height={layout.minTouch} radius={layout.minTouch / 2} accessibilityRole="button" accessibilityLabel="Cerrar teclado"
          onPress={() => Keyboard.dismiss()} style={glass === 'label' ? undefined : styles.glassDone} glassStyle={glass === 'label' ? styles.glassLabel : styles.glassDoneFace}>
          {glass === 'label' ? <AppText variant="headline" style={{ color: colors.primary }}>Listo</AppText> : <AppIcon name="checkmark" color={colors.primary} size={20} />}
        </GlassPressTarget> : <PressFeedback variant="text" accessibilityRole="button" accessibilityLabel="Cerrar teclado" onPress={() => Keyboard.dismiss()} style={styles.button}>
          <AppText variant="headline" style={{ color: colors.primary }}>Listo</AppText>
        </PressFeedback>}
      </Bar>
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
    <AppTextInput ref={ref} {...props} inputAccessoryViewID={done.id} />
    {done.accessory}
  </>;
});

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: spacing.md },
  glassBar: { gap: spacing.md, paddingVertical: spacing.xs },
  glassDone: { width: layout.minTouch },
  glassDoneFace: { width: layout.minTouch, alignItems: 'center', justifyContent: 'center' },
  glassLabel: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  wrap: { flexWrap: 'wrap' },
  leading: { flex: 1 },
  /** No `flexShrink`: with both, Yoga measures it as 0 wide and the bar never wraps. */
  leadingWrap: { flexGrow: 1 },
  button: { minHeight: layout.minTouch, minWidth: layout.minTouch, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
});
