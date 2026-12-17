import { Pressable, StyleSheet } from 'react-native';
import { AppText, GlassSurface, brandTokens, pressedStyle, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { useReduceTransparency } from '@/design-system/glass';

type Tone = 'primary' | 'neutral' | 'destructive';

/**
 * One of the finish sheet's actions, floating as Liquid Glass over the scrolling content (#801). The primary one is tinted
 * champagne. With Reduce Transparency the surface is the opaque theme color. `hidden` (the save animation took over) turns
 * off the material and fades only the label: an opacity on a GlassView or its parent would keep the glass from coming back.
 */
export function FinishFloatingAction({ label, onPress, tone = 'primary', disabled = false, hidden = false }: {
  label: string; onPress: () => void; tone?: Tone; disabled?: boolean; hidden?: boolean;
}) {
  const { colors } = useOwnlevelTheme(), reduceMotion = useReduceMotion(), reduceTransparency = useReduceTransparency();
  // A disabled primary reads as neutral glass: the champagne is kept for the action that can be taken.
  const filled = tone === 'primary' && !disabled;
  const color = filled ? colors.onAction : tone === 'destructive' ? colors.danger : colors.text;
  const opaque = reduceTransparency && !hidden ? { backgroundColor: filled ? colors.action : colors.surface } : null;
  return (
    <GlassSurface interactive={!disabled} style={[styles.shape, opaque]} tint={filled ? colors.action : undefined} visible={!hidden}>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.press, disabled && styles.disabled, pressedStyle(pressed && !disabled, reduceMotion), hidden && styles.hidden]}
      >
        <AppText style={[styles.label, { color }]} variant="label">{label}</AppText>
      </Pressable>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  shape: { borderRadius: brandTokens.radius.button },
  press: {
    alignItems: 'center', justifyContent: 'center', borderRadius: brandTokens.radius.button, minHeight: brandTokens.layout.buttonHeight,
    paddingHorizontal: brandTokens.space.md, paddingVertical: brandTokens.space.xs,
  },
  label: { textAlign: 'center' },
  disabled: { opacity: 0.45 },
  hidden: { opacity: 0 },
});
