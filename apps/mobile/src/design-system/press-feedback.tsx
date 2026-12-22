import { useEffect, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, type PressableProps, type StyleProp, type View, type ViewStyle } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { pressScaleByVariant, pressTiming, pressedTextOpacity, useInteractionColors, type PressVariant } from './interaction';
import { useReduceMotion } from './motion';
import { radius as radiusTokens } from './tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const curve = Easing.bezier(...pressTiming.easing);

export type PressFeedbackProps = Omit<PressableProps, 'style' | 'children'> & {
  /** row = filas, card = tarjetas, control = botones y fichas, text = enlaces de texto («Ver todo»). */
  variant?: PressVariant;
  /** Radio del velo (el del contenido). */
  radius?: number;
  /** Cuánto se extiende el velo por fuera del contenido, para celdas sin padding propio. */
  outset?: number;
  /** false = no responde al toque sin quedar deshabilitado (p. ej. la opción ya elegida de un segmentado). */
  feedback?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** Para mover el foco de accesibilidad al control (React 19 pasa `ref` como prop). */
  ref?: Ref<View>;
};

/**
 * Respuesta común al toque (pulido-01, D1): un velo champagne suave entra en 120 ms y sale en 200 ms, y la superficie se
 * achica apenas (98,5 % filas y tarjetas, 95 % controles). Con «Reducir movimiento», solo el velo. Deshabilitado: nada.
 *
 * El velo es un hermano absoluto, sin eventos y oculto a accesibilidad: no envuelve un `GlassView` ni anima la opacidad
 * de un padre de vidrio (Diseño 2.0). No toca roles, estados ni áreas táctiles de 44 pt.
 */
export function PressFeedback({ variant = 'row', radius = radiusTokens.inner, outset = 0, feedback = true, disabled, style, children, onPressIn, onPressOut, ...props }: PressFeedbackProps) {
  const reduced = useReduceMotion();
  const { veil } = useInteractionColors();
  const pressed = useSharedValue(0);
  const scaleTo = reduced ? 1 : pressScaleByVariant[variant];
  const active = feedback && !disabled;
  // Solo «text» anima la opacidad: en el resto pisaría la del estilo (p. ej. la de un control deshabilitado).
  const animated = useAnimatedStyle(() => variant === 'text'
    ? { opacity: 1 - (1 - pressedTextOpacity) * pressed.value }
    : { transform: [{ scale: 1 + (scaleTo - 1) * pressed.value }] });
  const veilStyle = useAnimatedStyle(() => ({ opacity: pressed.value }));
  const to = (value: number, ms: number) => pressed.set(withTiming(value, { duration: ms, easing: curve, reduceMotion: ReduceMotion.Never }));
  // Si se desactiva con el dedo apoyado (guardar pasa a «cargando»), no queda achicado ni con el velo puesto.
  useEffect(() => { if (!active) pressed.set(0); }, [active, pressed]);
  return (
    <AnimatedPressable
      {...props}
      disabled={disabled}
      onPressIn={event => { if (active) to(1, pressTiming.inMs); onPressIn?.(event); }}
      onPressOut={event => { if (active) to(0, pressTiming.outMs); onPressOut?.(event); }}
      style={variant === 'text' && disabled ? style : [style, animated]}
    >
      {children}
      {variant === 'text' || !active ? null : (
        <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" testID="press-veil"
          style={[styles.veil, { top: -outset, right: -outset, bottom: -outset, left: -outset, backgroundColor: veil, borderRadius: radius }, veilStyle]} />
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({ veil: { position: 'absolute' } });
