import { describe, expect, it } from '@jest/globals';
import { azulNocturno, basePalette, routinePalette } from './brand';
import { composePalette, defaultAccent, defaultPalette, paletteAccents, palettes, type AccentId, type PaletteId } from './palettes';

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

// Every palette with every accent it offers must pass, so none can be added without its contrast (#1013, #1046).
const combinations = (Object.keys(palettes) as PaletteId[]).flatMap(palette => paletteAccents[palette].map(accent => ({ palette, accent })));
describe('the registry', () => {
  it('the default is azul nocturno with champagne, exactly as the brand package defines it', () => {
    expect([defaultPalette, defaultAccent(defaultPalette)]).toEqual(['azul', 'champagne']);
    expect(composePalette('azul', 'champagne')).toBe(azulNocturno);
    expect(azulNocturno).toBe(basePalette);
  });
  it('a palette changes the ground and keeps the accent it is given; an accent never touches the ground or the error', () => {
    for (const mode of ['light', 'dark'] as const) {
      const grounds = (Object.keys(palettes) as PaletteId[]).map(id => composePalette(id, defaultAccent(id))[mode].colors);
      for (const role of ['bg', 'surface', 'elevated', 'accent', 'action'] as const) expect(new Set(grounds.map(c => c[role])).size).toBe(4);
      const [a, b] = (['champagne', 'cobre'] as AccentId[]).map(accent => composePalette('oliva', accent)[mode]);
      expect(a!.colors.accent).not.toBe(b!.colors.accent);
      for (const role of ['bg', 'surface', 'text', 'textMuted', 'error', 'errorSoft', 'field'] as const) expect(a!.colors[role]).toBe(b!.colors[role]);
    }
  });
});
describe.each(combinations.flatMap(({ palette, accent }) => (['light', 'dark'] as const).map(mode => ({ name: `${palette} + ${accent}`, mode, scheme: composePalette(palette, accent)[mode] }))))('$name · $mode', ({ mode, scheme }) => {
  const { colors } = scheme;
  // The deepest background («Intenso») reaches the light itself, never past it (atmosphere.ts).
  const glow = triplet(scheme.glow);
  const surfaces = { bg: hex(colors.bg), surface: hex(colors.surface), elevated: hex(colors.elevated), field: hex(colors.field), glow };

  it.each(Object.entries(surfaces))('text, muted text, accent and errors read on %s (AA)', (_name, back) => {
    for (const ink of [colors.text, colors.textMuted, colors.accent, colors.error]) expect(contrast(hex(ink), back)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(colors.error), over(colors.errorSoft, back))).toBeGreaterThanOrEqual(4.5);
  });
  it('the primary action and the hero read at both ends', () => {
    expect(contrast(hex(colors.onAction), hex(colors.action))).toBeGreaterThanOrEqual(4.5);
    for (const end of [colors.heroFrom, colors.heroTo]) expect(contrast(hex(colors.onHero), hex(end))).toBeGreaterThanOrEqual(4.5);
  });
  it('the fill of rings, bars and buttons does not get lost in the page or in its own track', () => {
    // The approved champagne is the floor (1.6 and 1.3 on light): a paler fill would erase the daily rings.
    expect(contrast(hex(colors.action), surfaces.bg)).toBeGreaterThanOrEqual(1.5);
    expect(contrast(hex(colors.action), hex(colors.elevated))).toBeGreaterThanOrEqual(1.25);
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
  it('the six chart series are told apart from the card and from each other', () => {
    expect(new Set(scheme.chart).size).toBe(6);
    for (const color of scheme.chart) expect(contrast(hex(color), surfaces.surface)).toBeGreaterThanOrEqual(3);
  });
  it('the accent is never mistaken for an error', () => {
    // Euclidean distance in RGB: 33 is a visible step; the closest pair today is copper on light.
    expect(Math.hypot(...hex(colors.accent).map((c, i) => c - hex(colors.error)[i]!))).toBeGreaterThan(33);
  });
  it('every routine color is visible as a dot or strip on the page, cards and fields', () => {
    for (const [key, color] of Object.entries(routinePalette[mode]))
      for (const back of [surfaces.bg, surfaces.surface, surfaces.field])
        expect({ key, ok: contrast(hex(color), back) >= 3 }).toEqual({ key, ok: true });
  });
});
