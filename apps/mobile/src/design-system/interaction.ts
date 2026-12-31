/**
 * Capa de interacción (pulido-01, D1 y D2 aprobadas el 19/12/2026): cómo responde algo al tocarlo, al elegirlo o al
 * recibir foco. Todos los valores se derivan de la marca (`brand.ts` → packages/brand): ningún color ni duración nuevos.
 * Los consume `PressFeedback`; las pantallas no usan estos números sueltos.
 */
import { motion, space } from './brand';
import { useOwnlevelTheme } from './theme';

function rgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [0, 2, 4].map(offset => parseInt(value.slice(offset, offset + 2), 16)) as [number, number, number];
}

/** `rgba(…)` de un hex de la marca con un alfa dado. */
function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** El relleno de acción de la paleta activa (champagne `201,182,138` en la predeterminada) con alfa 0,24 en claro y 0,13 en oscuro. */
export const pressedVeil = (action: string, isDark: boolean) => withAlpha(action, isDark ? 0.13 : 0.24);

/**
 * Sobre un relleno de acción (el acento o blanco) el velo del acento no se ve: ahí va un velo cálido oscuro, el `onAction` de la
 * marca con transparencia, igual en claro y oscuro (pulido-04b).
 */
export const pressedVeilOnFill = (onAction: string) => withAlpha(onAction, 0.16);

/** Entra rápido (120 ms) y sale con la duración `fast` de la marca (200 ms), con su curva. */
export const pressTiming = {
  inMs: 120,
  outMs: motion.duration.fast,
  easing: motion.easing,
} as const;

/** Escala al apretar: filas y tarjetas apenas (98,5 %), controles como dice la marca (95 %). */
export const pressScaleByVariant = { row: 0.985, card: 0.985, control: motion.pressScale, text: 1 } as const;

/** Con «texto» (enlaces como «Ver todo») no hay velo: baja la opacidad del contenido con fundido. */
export const pressedTextOpacity = 0.6;

/**
 * Aire del velo alrededor del contenido en filas y tarjetas (#892). Es un mínimo: el padding propio de la superficie descuenta.
 * `horizontal` es menor que el margen de pantalla (16 pt): el velo nunca llega al borde. `tight` es para celdas pegadas entre sí.
 */
export const pressOutset = { horizontal: space.sm, vertical: space.xs, tight: space.xxs } as const;

/** Anillo de foco para teclado externo: 2 pt, mismo color que el texto de acento. Listo; solo se usa si hay foco. */
export const focusRingWidth = 2;

export type PressVariant = 'row' | 'card' | 'control' | 'text';

/** Relleno de selección sólido (día elegido, botón, estado activo) y ficha suave con borde (como los chips de hoy). */
export function useInteractionColors() {
  const { colors, isDark } = useOwnlevelTheme();
  return {
    veil: pressedVeil(colors.action, isDark),
    veilOnFill: pressedVeilOnFill(colors.onAction),
    selectedFill: { backgroundColor: colors.action, color: colors.onAction },
    selectedSoft: { backgroundColor: colors.brandSubtle, borderColor: colors.primary },
    focusRing: { borderColor: colors.primary, borderWidth: focusRingWidth },
  };
}
