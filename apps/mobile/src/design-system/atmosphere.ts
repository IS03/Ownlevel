import type { PaletteScheme } from './brand';

/**
 * Background atmosphere: the screen glow, the highlighted band and the fields' light. The colors belong to the palette
 * (packages/brand); this file only owns the geometry. Static gradients: nothing here animates or follows the scroll.
 *
 * `rgb` triplets are used with different alphas, so a gradient always fades to the same color at alpha 0 (never to
 * `transparent`, which greys the edge).
 */
export const rgba = (rgb: string, alpha: number) => `rgba(${rgb},${alpha})`;

/** The screen's background: a wide light at the top-right and a faint one at the bottom-left, so it keeps depth while scrolling. */
export function screenGlow({ glow, low }: PaletteScheme): string {
  return `radial-gradient(ellipse 560px 620px at 100% -6%, ${rgba(glow, 0.9)} 0%, ${rgba(glow, 0.4)} 34%, ${rgba(glow, 0.15)} 68%, ${rgba(glow, 0)} 100%), `
    + `radial-gradient(ellipse 480px 520px at -8% 104%, ${rgba(low, 0.9)} 0%, ${rgba(low, 0.4)} 50%, ${rgba(low, 0)} 100%)`;
}

/** The glow of a highlighted band or card: an ellipse with radii 300 × 400, centred at 105 % / -4 % (slightly off the edge). */
export function bandGlow({ band }: PaletteScheme): string {
  return `radial-gradient(ellipse 300px 400px at 105% -4%, ${rgba(band, 1)} 0%, ${rgba(band, 0.55)} 38%, ${rgba(band, 0)} 100%)`;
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
