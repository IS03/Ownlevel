import { useEffect, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { pressOutset, pressScaleByVariant, pressTiming, pressedTextOpacity, useInteractionColors, type PressVariant } from './interaction';
import { GlassSurface } from './glass';
import { useReduceMotion } from './motion';
import { layout } from './brand';
import { radius as radiusTokens } from './tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const curve = Easing.bezier(...pressTiming.easing);

export type PressFeedbackProps = Omit<PressableProps, 'style' | 'children'> & {
  /** row = filas, card = tarjetas, control = botones y fichas, text = enlaces de texto («Ver todo»). */
  variant?: PressVariant;
  /** Radio del contenido. El velo automático lo agranda con su aire; con `outset` propio se usa tal cual. */
  radius?: number;
  /** Cuánto se extiende el velo por fuera del contenido. Sin valor: `pressOutset` en filas y tarjetas sin superficie propia. */
  outset?: number | { horizontal: number; vertical: number };
  /** false = no responde al toque sin quedar deshabilitado (p. ej. la opción ya elegida de un segmentado). */
  feedback?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** `fill` = el control tiene relleno de acción (champagne o blanco): velo oscuro en lugar del champagne. */
  surface?: 'default' | 'fill';
  /** false = solo el velo, sin achicarse (cuando lo que se ve no escala, p. ej. el vidrio de `GlassPressTarget`). */
  scale?: boolean;
  /** Para mover el foco de accesibilidad al control (React 19 pasa `ref` como prop). */
  ref?: Ref<View>;
};

const inset = (...values: unknown[]) => { const value = values.find(item => item !== undefined); return typeof value === 'number' ? value : 0; };

/**
 * Aire del velo (#892): filas y tarjetas sin fondo ni borde propios llegan al mínimo de `pressOutset` contando su padding. Una
 * superficie con fondo o borde ya tiene su forma y el velo la sigue. No toca el layout: solo mueve un hermano absoluto.
 */
export function veilOutset(variant: PressVariant, style: StyleProp<ViewStyle>): { horizontal: number; vertical: number } {
  if (variant !== 'row' && variant !== 'card') return { horizontal: 0, vertical: 0 };
  const s = StyleSheet.flatten(style) ?? {};
  if ((s.backgroundColor !== undefined && s.backgroundColor !== 'transparent') || s.borderWidth) return { horizontal: 0, vertical: 0 };
  const side = Math.min(inset(s.paddingLeft, s.paddingHorizontal, s.padding), inset(s.paddingRight, s.paddingHorizontal, s.padding));
  const end = Math.min(inset(s.paddingTop, s.paddingVertical, s.padding), inset(s.paddingBottom, s.paddingVertical, s.padding));
  return { horizontal: Math.max(0, pressOutset.horizontal - side), vertical: Math.max(0, pressOutset.vertical - end) };
}

/**
 * Respuesta común al toque (pulido-01, D1): un velo champagne suave entra en 120 ms y sale en 200 ms, y la superficie se
 * achica apenas (98,5 % filas y tarjetas, 95 % controles). Con «Reducir movimiento», solo el velo. Deshabilitado: nada.
 *
 * El velo es un hermano absoluto, sin eventos y oculto a accesibilidad: no envuelve un `GlassView` ni anima la opacidad
 * de un padre de vidrio (Diseño 2.0). No toca roles, estados ni áreas táctiles de 44 pt.
 */
export function PressFeedback({ variant = 'row', radius = radiusTokens.inner, outset, feedback = true, surface = 'default', scale = true, disabled, style, children, onPressIn, onPressOut, ...props }: PressFeedbackProps) {
  const reduced = useReduceMotion();
  const { veil: defaultVeil, veilOnFill } = useInteractionColors();
  const veil = surface === 'fill' ? veilOnFill : defaultVeil;
  const pressed = useSharedValue(0);
  const scaleTo = reduced || !scale ? 1 : pressScaleByVariant[variant];
  const active = feedback && !disabled;
  const air = outset === undefined ? veilOutset(variant, style) : typeof outset === 'number' ? { horizontal: outset, vertical: outset } : outset;
  const veilRadius = outset === undefined ? radius + Math.min(air.horizontal, air.vertical) : radius;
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
          style={[styles.veil, { top: -air.vertical, right: -air.horizontal, bottom: -air.vertical, left: -air.horizontal, backgroundColor: veil, borderRadius: veilRadius }, veilStyle]} />
      )}
    </AnimatedPressable>
  );
}

export type GlassPressTargetProps = Omit<PressFeedbackProps, 'variant' | 'radius' | 'outset' | 'style'> & {
  /** Alto visible del vidrio (p. ej. 34 o 36 en chips): el área táctil llega igual a `target`. */
  height: number;
  target?: number;
  radius: number;
  tint?: string;
  /** Estilo del vidrio y del contenido (padding, fila, gap), como lo tenía el control. */
  glassStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
};

/**
 * Control de vidrio más chico que 44 pt (chips, atajos, botones de encabezado), pulido-04b. El vidrio va debajo, sin envolver
 * ni escalar (Diseño 2.0), y encima un `PressFeedback` transparente toma el toque en 44 pt; su velo se recorta al tamaño del
 * vidrio. El contenido del vidrio queda oculto a accesibilidad: rol, nombre y estado van en el área táctil.
 */
export function GlassPressTarget({ height, target = layout.minTouch, radius, tint, glassStyle, style, children, ...press }: GlassPressTargetProps) {
  const slop = Math.max(0, (target - height) / 2);
  return (
    <View style={[{ minHeight: target, justifyContent: 'center' }, style]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
        <GlassSurface outlined tint={tint} style={[{ minHeight: height, borderRadius: radius, overflow: 'hidden' }, glassStyle]}>{children}</GlassSurface>
      </View>
      <PressFeedback variant="control" scale={false} radius={radius} outset={-slop} {...press} style={{ position: 'absolute', top: 0, bottom: 0, left: -slop, right: -slop }} />
    </View>
  );
}

const styles = StyleSheet.create({ veil: { position: 'absolute' } });
