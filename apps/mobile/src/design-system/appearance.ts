import { defaultPalette, palettes, type PaletteId } from './palettes';

/** How the app looks besides light and dark (#1046). The mode keeps its own preference (`theme-preference.ts`). */
export type Appearance = { palette: PaletteId };
export const defaultAppearance: Appearance = { palette: defaultPalette };

// Device preference (not per user, not on the server): one namespaced key, like the mode and the vibration.
export const APPEARANCE_KEY = 'ownlevel.appearance.v1';

/** Each field is read on its own: one unknown value (an older or newer app) never discards the others. */
export function parseAppearance(raw: string | null): Partial<Appearance> {
  if (!raw) return {};
  let saved: unknown;
  try { saved = JSON.parse(raw); } catch { return {}; }
  if (typeof saved !== 'object' || saved === null) return {};
  const { palette } = saved as Record<string, unknown>;
  const read: Partial<Appearance> = {};
  if (isKey(palettes, palette)) read.palette = palette;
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
