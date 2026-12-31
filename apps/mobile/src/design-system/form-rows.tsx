import { AppTextInput } from './app-text-input';
import { Children, Fragment, isValidElement, useRef, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, TextInput, View, useWindowDimensions, type TextInputProps } from 'react-native';

import { layout } from './brand';
import { AppText } from './primitives';
import { spacing, typography } from './tokens';
import { useOwnlevelTheme } from './theme';
import { useKeyboardDone } from './keyboard-done';

/**
 * A form or a sheet as editorial rows, like Ajustes (Diseño 2.0): no card and no boxed inputs, only hairlines around and between
 * the rows. Children are `FieldRow`s, `ListRow`s or anything row-shaped; each child gets its own line.
 */
export function FormGroup({ children, testID }: PropsWithChildren<{ testID?: string }>) {
  const { colors } = useOwnlevelTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  if (!rows.length) return null;
  const line = { backgroundColor: colors.border };
  return <View testID={testID}>
    <View style={[styles.line, line]} />
    {rows.map((row, index) => <Fragment key={row.key ?? index}>
      {index > 0 ? <View style={[styles.line, line]} /> : null}
      {row}
    </Fragment>)}
    <View style={[styles.line, line]} />
  </View>;
}

type FieldRowProps = Omit<TextInputProps, 'editable' | 'style'> & {
  /** Visible label; also the input's accessibility label. */
  label: string;
  /** Muted unit under the label (e.g. cápsulas). */
  unit?: string;
  hint?: string;
  /** Validation or write error for this field, announced as an alert. */
  error?: string;
  disabled?: boolean;
  numeric?: boolean;
  /** For free text that needs the whole width: the input goes under its label at every text size. */
  wide?: boolean;
};

/**
 * One field as a row: label on the left, what is typed on the right. With large text (or `wide`) the input goes under the label.
 * A `multiline` field (notes) always goes under its label, with room for a few lines. The whole row focuses the input. Form logic
 * stays in the caller.
 */
export function FieldRow({ disabled = false, error, hint, label, multiline = false, numeric = false, unit, wide = false, ...props }: FieldRowProps) {
  const { colors } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions();
  const input = useRef<TextInput>(null);
  const stacked = wide || multiline || fontScale > 1.3;
  const done = useKeyboardDone(props.keyboardType, props.inputAccessoryViewID);
  return <View style={styles.field}>
    <Pressable accessible={false} disabled={disabled} onPress={() => input.current?.focus()} style={stacked ? styles.stacked : styles.inline}>
      <View style={!stacked && styles.label}>
        <AppText variant="body">{label}</AppText>
        {unit ? <AppText muted variant="footnote">{unit}</AppText> : null}
      </View>
      <AppTextInput
        ref={input}
        accessibilityHint={hint}
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        editable={!disabled}
        multiline={multiline}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        {...props}
        inputAccessoryViewID={done.id}
        style={[styles.input, stacked ? styles.inputStacked : styles.inputInline, multiline && styles.inputMultiline, numeric && styles.numeric, { color: colors.text }, disabled && styles.disabled]}
      />
    </Pressable>
    {hint && !error ? <AppText muted variant="footnote">{hint}</AppText> : null}
    {error ? <AppText accessibilityRole="alert" style={{ color: colors.danger }} variant="footnote">{error}</AppText> : null}
    {done.accessory}
  </View>;
}

const { fontSize } = typography.body;

const styles = StyleSheet.create({
  line: { height: StyleSheet.hairlineWidth },
  field: { paddingVertical: spacing.sm, gap: spacing.xs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, minHeight: layout.inputHeight },
  stacked: { gap: spacing.xs, minHeight: layout.inputHeight, justifyContent: 'center' },
  label: { flexShrink: 1, maxWidth: '58%' },
  // No lineHeight: iOS misplaces single-line input text when one is set.
  input: { fontSize, minHeight: layout.minTouch, paddingVertical: spacing.xs },
  inputInline: { flex: 1, minWidth: 0, textAlign: 'right' },
  inputStacked: { alignSelf: 'stretch' },
  inputMultiline: { minHeight: layout.inputHeight * 2, textAlignVertical: 'top' },
  numeric: { fontVariant: ['tabular-nums'] },
  disabled: { opacity: 0.6 },
});
