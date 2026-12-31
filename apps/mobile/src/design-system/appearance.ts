import { defaultDepth, depths, type DepthId } from './atmosphere';
import { defaultFont, fonts, type FontId } from './fonts';
import { defaultAccent, defaultPalette, paletteAccents, palettes, type AccentId, type PaletteId } from './palettes';

/**
 * How much shows through the floating controls. `sistema` is iOS's Liquid Glass as it comes; `reducida` keeps the glass and fills it
 * with the surface; `solida` is the look of Reduce Transparency, which always wins when iOS has it on.
 */
export type GlassId = 'sistema' | 'reducida' | 'solida';
export const glassLevels: Record<GlassId, { name: string }> = { sistema: { name: 'Sistema' }, reducida: { name: 'Reducida' }, solida: { name: 'Sólida' } };

/** How the app looks besides light and dark (#1046). The mode keeps its own preference (`theme-preference.ts`). */
export type Appearance = {
  palette: PaletteId;
  /** The accent chosen for each palette. One without a choice wears its own, so going back to a palette finds it as it was left. */
  accents: Partial<Record<PaletteId, AccentId>>;
  font: FontId;
  /** How deep the background's light is. */
  depth: DepthId;
  glass: GlassId;
};
export const defaultAppearance: Appearance = { palette: defaultPalette, accents: {}, font: defaultFont, depth: defaultDepth, glass: 'sistema' };

export const accentOf = ({ palette, accents }: Pick<Appearance, 'palette' | 'accents'>): AccentId => accents[palette] ?? defaultAccent(palette);

// Device preference (not per user, not on the server): one namespaced key, like the mode and the vibration.
export const APPEARANCE_KEY = 'ownlevel.appearance.v1';

/** Each field is read on its own: one unknown value (an older or newer app) never discards the others. */
export function parseAppearance(raw: string | null): Partial<Appearance> {
  if (!raw) return {};
  let saved: unknown;
  try { saved = JSON.parse(raw); } catch { return {}; }
  if (typeof saved !== 'object' || saved === null) return {};
  const { palette, accents, font, depth, glass } = saved as Record<string, unknown>;
  const read: Partial<Appearance> = {};
  if (isKey(palettes, palette)) read.palette = palette;
  if (isKey(fonts, font)) read.font = font;
  if (isKey(depths, depth)) read.depth = depth;
  if (isKey(glassLevels, glass)) read.glass = glass;
  if (typeof accents === 'object' && accents !== null) {
    // An accent this version does not offer for that palette would not have its contrast proven.
    read.accents = Object.fromEntries(Object.entries(accents).filter(([key, accent]) => isKey(palettes, key) && (paletteAccents[key] as readonly unknown[]).includes(accent)));
  }
  return read;
}
const isKey = <T extends object>(options: T, value: unknown): value is keyof T & string => typeof value === 'string' && Object.hasOwn(options, value);

export type AppearanceStorage = { read: () => Promise<Partial<Appearance>>; write: (appearance: Appearance) => Promise<void> };
type StoragePort = { getItem: (key: string) => Promise<string | null>; setItem: (key: string, value: string) => Promise<void> };
export function createAppearanceStorage(port: StoragePort): AppearanceStorage {
  return {
    read: async () => parseAppearance(await port.getItem(APPEARANCE_KEY)),
    write: appearance => port.setItem(APPEARANCE_KEY, JSON.stringify(appearance)),
  };
}
