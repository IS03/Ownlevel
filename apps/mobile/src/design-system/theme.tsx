import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type ColorSchemeName, useColorScheme } from 'react-native';

import { accentOf, type Appearance, type AppearanceStorage } from './appearance';
import type { BrandPalette, PaletteScheme } from './brand';
import { fonts } from './fonts';
import { composePalette } from './palettes';
import type { ThemePreferenceStorage } from './theme-preference';
import { colorRoles, type ThemeColors } from './tokens';
import { useAppearanceState } from './use-appearance-state';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = Exclude<ThemeMode, 'system'>;

export function resolveThemeMode(
  preference: ThemeMode,
  systemScheme: ColorSchemeName | null | undefined,
): ResolvedTheme {
  if (preference !== 'system') {
    return preference;
  }

  return systemScheme === 'dark' ? 'dark' : 'light';
}

type ThemeContextValue = {
  colors: ThemeColors;
  /** The rest of the active palette in this mode: charts, intensity, glow, bands and marks. Screens read it here, never by mode. */
  scheme: PaletteScheme;
  /** Both modes of the active palette, for the few surfaces that never follow the mode (a scrim, the week's celebration). */
  palette: BrandPalette;
  /** The chosen typeface. `AppText`, `AppTextInput`, `ChartText` and `useNativeFont` already apply it: screens never name a family. */
  font: (typeof fonts)[Appearance['font']];
  isDark: boolean;
  mode: ThemeMode;
  resolvedMode: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
  /** Palette and the rest of the look, independent of the mode. A change applies at once in every mounted screen. */
  appearance: Appearance;
  setAppearance: (patch: Partial<Appearance>) => void;
  /** The last change applied but could not be saved on this device. */
  persistenceFailed: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Everything an appearance decides, in one mode. */
function useLook(appearance: Appearance, resolvedMode: ResolvedTheme) {
  const paletteId = appearance.palette, accent = accentOf(appearance);
  const palette = useMemo(() => composePalette(paletteId, accent), [accent, paletteId]);
  const font = fonts[appearance.font];
  return useMemo(() => ({ palette, font, scheme: palette[resolvedMode], colors: colorRoles(palette[resolvedMode].colors), resolvedMode, isDark: resolvedMode === 'dark' }), [font, palette, resolvedMode]);
}

/** Draws a piece of the app in another look (a miniature) without touching the person's choice: what is not given follows it. */
export function ThemeScope({ children, mode, appearance }: PropsWithChildren<{ mode?: ResolvedTheme; appearance?: Partial<Appearance> }>) {
  const parent = useOwnlevelTheme();
  const shown = useMemo(() => ({ ...parent.appearance, ...appearance }), [appearance, parent.appearance]);
  const look = useLook(shown, mode ?? parent.resolvedMode);
  const value = useMemo(() => ({ ...parent, ...look, appearance: shown }), [look, parent, shown]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

type OwnlevelThemeProviderProps = PropsWithChildren<{
  initialMode?: ThemeMode;
  initialAppearance?: Partial<Appearance>;
  /** When provided, the preference is restored on start and saved on change. */
  persistence?: ThemePreferenceStorage;
  appearancePersistence?: AppearanceStorage;
}>;

export function OwnlevelThemeProvider({ children, initialMode = 'system', initialAppearance, persistence, appearancePersistence }: OwnlevelThemeProviderProps) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>(initialMode);
  const [persistenceFailed, setPersistenceFailed] = useState(false);
  const chosen = useRef(false);

  // Boot never waits for storage: render with the fallback, apply the saved value if
  // it arrives before the user picks one. Read failures keep the fallback.
  useEffect(() => {
    if (!persistence) return;
    let cancelled = false;
    persistence.read()
      .then(saved => { if (!cancelled && saved && !chosen.current) setModeState(saved); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [persistence]);

  const setMode = useCallback((next: ThemeMode) => {
    chosen.current = true;
    setModeState(next);
    if (!persistence) return;
    persistence.write(next)
      .then(() => setPersistenceFailed(false))
      .catch(() => setPersistenceFailed(true));
  }, [persistence]);

  const { appearance, setAppearance, saveFailed } = useAppearanceState(appearancePersistence, initialAppearance);
  const resolvedMode = resolveThemeMode(mode, systemScheme);
  const look = useLook(appearance, resolvedMode);

  const value = useMemo<ThemeContextValue>(
    () => ({
      ...look,
      mode,
      setMode,
      appearance,
      setAppearance,
      persistenceFailed: persistenceFailed || saveFailed,
    }),
    [appearance, look, mode, setAppearance, setMode, persistenceFailed, saveFailed],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useOwnlevelTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);

  if (!value) {
    throw new Error('useOwnlevelTheme must be used inside OwnlevelThemeProvider');
  }

  return value;
}
