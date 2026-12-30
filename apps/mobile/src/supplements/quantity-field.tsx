import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { AppIcon, appIconSize, AppText, brandTokens, DoneTextInput, PressFeedback, radius, spacing, typography, useOwnlevelTheme } from '@/design-system';
import { triggerHaptic } from '@/platform/haptics';
import { useControlFill } from './form-card';
import { stepAmount } from './model';

const { minTouch } = brandTokens.layout;

/** The dose of one take: «− 1 +» as a single compact control. The number is still typed freely; − and + only move it by one. */
export function QuantityField({ index, value, unit, error, disabled, onChange }: {
  /** Position of the take (from 1): tells the buttons of one take from another's for VoiceOver. */
  index: number; value: string; unit: string; error?: string; disabled: boolean; onChange: (value: string) => void;
}) {
  const { colors } = useOwnlevelTheme();
  const fill = useControlFill();
  const stacked = useWindowDimensions().fontScale > 1.3;
  const less = stepAmount(value, -1);
  const button = (icon: 'minus' | 'plus', label: string, next: string | null) => {
    const off = disabled || next === null;
    return <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} disabled={off}
      onPress={() => { if (next !== null) { triggerHaptic('stepperChange'); onChange(next); } }} style={[styles.button, off && styles.off]}>
      <AppIcon name={icon} color={colors.text} size={appIconSize.inline} />
    </PressFeedback>;
  };
  return (
    <View style={styles.field}>
      <View style={stacked ? styles.stacked : styles.line}>
        <View style={!stacked && styles.label}>
          <AppText variant="body">Cantidad</AppText>
          {unit ? <AppText muted variant="footnote">{unit}</AppText> : null}
        </View>
        <View style={[styles.control, { backgroundColor: fill }]} testID={`supplement-quantity-${index}`}>
          {button('minus', `Restar cantidad de la toma ${index}`, less)}
          <DoneTextInput accessibilityLabel="Cantidad" accessibilityHint={unit || undefined} accessibilityState={{ disabled }} editable={!disabled} keyboardType="decimal-pad" selectTextOnFocus
            onChangeText={onChange} selectionColor={colors.primary} style={[styles.input, { color: colors.text }]} value={value} />
          {button('plus', `Sumar cantidad de la toma ${index}`, stepAmount(value, 1))}
        </View>
      </View>
      {error ? <AppText accessibilityRole="alert" style={{ color: colors.danger }} variant="footnote">{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs, paddingVertical: spacing.sm },
  line: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, justifyContent: 'space-between' },
  stacked: { alignItems: 'flex-start', gap: spacing.sm },
  label: { flexShrink: 1 },
  control: { alignItems: 'center', borderRadius: radius.full, flexDirection: 'row' },
  button: { alignItems: 'center', height: minTouch, justifyContent: 'center', width: minTouch },
  off: { opacity: 0.35 },
  // No lineHeight: iOS misplaces single-line input text when one is set.
  input: { fontSize: typography.body.fontSize, fontVariant: ['tabular-nums'], fontWeight: '600', maxWidth: 128, minHeight: minTouch, minWidth: 44, paddingVertical: 0, textAlign: 'center' },
});
