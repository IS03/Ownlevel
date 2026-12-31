import type { PaletteScheme } from './brand';

/**
 * Background atmosphere: the screen glow, the highlighted band and the fields' light. The colors belong to the palette
 * (packages/brand); this file only owns the geometry. Static gradients: nothing here animates or follows the scroll.
 *
 * `rgb` triplets are used with different alphas, so a gradient always fades to the same color at alpha 0 (never to
 * `transparent`, which greys the edge).
 */
export const rgba = (rgb: string, alpha: number) => `rgba(${rgb},${alpha})`;

/**
 * How deep the background reads (#1046, C4): none is the flat page color. `intenso` reaches the palette's own light and spreads it
 * further instead of making it brighter: text over it keeps the contrast proven for that color (palette.test).
 */
export type DepthId = 'desactivado' | 'suave' | 'normal' | 'intenso';
export const depths: Record<DepthId, { name: string; peak: number; mid: number; far: number; spread: number }> = {
  desactivado: { name: 'Desactivado', peak: 0, mid: 0, far: 0, spread: 1 },
  suave: { name: 'Suave', peak: 0.5, mid: 0.2, far: 0.07, spread: 1 },
  normal: { name: 'Normal', peak: 0.9, mid: 0.4, far: 0.15, spread: 1 },
  intenso: { name: 'Intenso', peak: 1, mid: 0.78, far: 0.42, spread: 1.35 },
};
export const defaultDepth: DepthId = 'normal';

/** The screen's background: a wide light at the top-right and a faint one at the bottom-left, so it keeps depth while scrolling. */
export function screenGlow({ glow, low }: PaletteScheme, depth: DepthId = defaultDepth): string | undefined {
  const { peak, mid, far, spread } = depths[depth];
  if (!peak) return undefined;
  const size = (width: number, height: number) => `${Math.round(width * spread)}px ${Math.round(height * spread)}px`;
  return `radial-gradient(ellipse ${size(560, 620)} at 100% -6%, ${rgba(glow, peak)} 0%, ${rgba(glow, mid)} 34%, ${rgba(glow, far)} 68%, ${rgba(glow, 0)} 100%), `
    + `radial-gradient(ellipse ${size(480, 520)} at -8% 104%, ${rgba(low, peak)} 0%, ${rgba(low, mid)} 50%, ${rgba(low, 0)} 100%)`;
}

/** The glow of a highlighted band or card: an ellipse with radii 300 × 400, centred at 105 % / -4 % (slightly off the edge). */
export function bandGlow({ band }: PaletteScheme, depth: DepthId = defaultDepth): string | undefined {
  if (depth === 'desactivado') return undefined;
  const [peak, mid] = depth === 'suave' ? [0.55, 0.3] : depth === 'intenso' ? [1, 0.85] : [1, 0.55];
  return `radial-gradient(ellipse 300px 400px at 105% -4%, ${rgba(band, peak)} 0%, ${rgba(band, mid)} 38%, ${rgba(band, 0)} 100%)`;
}

/** Vertical fade of a band edge: `in` goes from transparent to solid (top), `out` the reverse (bottom). */
export function fadeGradient(rgb: string, direction: 'in' | 'out'): string {
  const [from, to] = direction === 'in' ? [0, 1] : [1, 0];
  return `linear-gradient(to bottom, ${rgba(rgb, from)} 0%, ${rgba(rgb, to)} 100%)`;
}

/**
 * The field's light: brighter at the top-left, settled at the bottom-right (a light surface is never flat white, user rule
 * 22/11). A tile adds a faint champagne glow in its corner.
 */
export function fieldGradient({ fieldLight: c }: PaletteScheme, isDark: boolean, tile = false): string {
  const base = `linear-gradient(160deg, ${rgba(c.sheen, 1)} 0%, ${rgba(c.base, 1)} 45%, ${rgba(c.deep, 1)} 100%)`;
  return tile ? `radial-gradient(ellipse 140px 90px at 0% 0%, ${rgba(c.glow, isDark ? 0.12 : 0.16)} 0%, ${rgba(c.glow, 0)} 100%), ${base}` : base;
}
