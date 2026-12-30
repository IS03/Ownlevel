import { palette } from './brand';
import { useOwnlevelTheme } from './theme';

/** The brand hero gradient (IDENTIDAD.md § Color, «Hero»), always from the tokens. */
export const heroGradient = (scheme: { heroFrom: string; heroTo: string }) => `linear-gradient(150deg, ${scheme.heroFrom} 0%, ${scheme.heroTo} 100%)`;

/**
 * The surface of an achievement (pulido-07): the hero gradient over its solid fallback, and the one text color that reads on it
 * (≥ 4.5:1 at both ends). Only for a real record (#1015), never a daily background, a common card or the figures of a finished workout.
 */
export function useHeroSurface() {
  const { isDark } = useOwnlevelTheme(), scheme = palette[isDark ? 'dark' : 'light'];
  return { surface: { backgroundColor: scheme.heroFrom, experimental_backgroundImage: heroGradient(scheme) }, onHero: scheme.onHero };
}
