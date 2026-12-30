import { describe, expect, it } from '@jest/globals';
import { azulNocturno, routinePalette, type BrandPalette } from './brand';

type Rgb = [number, number, number];
const hex = (value: string) => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16)) as Rgb;
const triplet = (value: string) => value.split(',').map(Number) as Rgb;
const parse = (value: string): { rgb: Rgb; alpha: number } => {
  if (value.startsWith('#')) return { rgb: hex(value), alpha: 1 };
  const [r, g, b, alpha] = value.replace(/rgba\(|\)/g, '').split(',').map(Number);
  return { rgb: [r, g, b], alpha };
};
const over = (value: string, back: Rgb, alpha = parse(value).alpha): Rgb => parse(value).rgb.map((c, i) => c * alpha + back[i] * (1 - alpha)) as Rgb;
const luminance = (rgb: Rgb) => {
  const [r, g, b] = rgb.map(c => c / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

// Every palette must pass, so a future one cannot be added without its contrast (#1013).
const palettes: [string, BrandPalette][] = [['azul nocturno', azulNocturno]];
describe.each(palettes.flatMap(([name, palette]) => (['light', 'dark'] as const).map(mode => ({ name, mode, scheme: palette[mode] }))))('$name · $mode', ({ mode, scheme }) => {
  const { colors } = scheme;
  // The glow never paints above 90 % over the page.
  const glow = triplet(scheme.glow).map((c, i) => c * 0.9 + hex(colors.bg)[i] * 0.1) as Rgb;
  const surfaces = { bg: hex(colors.bg), surface: hex(colors.surface), elevated: hex(colors.elevated), field: hex(colors.field), glow };

  it.each(Object.entries(surfaces))('text, muted text, accent and errors read on %s (AA)', (_name, back) => {
    for (const ink of [colors.text, colors.textMuted, colors.accent, colors.error]) expect(contrast(hex(ink), back)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(colors.error), over(colors.errorSoft, back))).toBeGreaterThanOrEqual(4.5);
  });
  it('the primary action and the hero read at both ends', () => {
    expect(contrast(hex(colors.onAction), hex(colors.action))).toBeGreaterThanOrEqual(4.5);
    for (const end of [colors.heroFrom, colors.heroTo]) expect(contrast(hex(colors.onHero), hex(end))).toBeGreaterThanOrEqual(4.5);
  });
  it('partial and no-data marks stand out on every surface, and a partial day is not a complete one', () => {
    // Bars are drawn in the accent, or in the neutral for a compared period, over any of these surfaces.
    for (const [name, back] of Object.entries(surfaces)) {
      for (const ink of [colors.accent, colors.textMuted]) {
        const partial = over(ink, back, scheme.partial);
        expect({ name, ink, ok: contrast(partial, back) >= 3 }).toEqual({ name, ink, ok: true });
        expect({ name, ink, ok: contrast(partial, hex(ink)) >= 1.5 }).toEqual({ name, ink, ok: true });
      }
      expect({ name, ok: contrast(over(scheme.outline, back), back) >= 3 }).toEqual({ name, ok: true });
    }
  });
  it('the intensity scale only grows, from the empty day to the accent', () => {
    const steps = scheme.intensity.map(step => contrast(hex(step), surfaces.surface));
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(scheme.intensity[4]).toBe(colors.accent);
    expect(scheme.chart[0]).toBe(colors.accent);
  });
  it('every routine color is visible as a dot or strip on the page, cards and fields', () => {
    for (const [key, color] of Object.entries(routinePalette[mode]))
      for (const back of [surfaces.bg, surfaces.surface, surfaces.field])
        expect({ key, ok: contrast(hex(color), back) >= 3 }).toEqual({ key, ok: true });
  });
});
