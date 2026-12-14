import { brandTokens } from '@/design-system';

type Stops = readonly [string, string];
export type NutritionIndicatorStops = Stops;

/** Quiet the protein tint without introducing a second accent or changing the shared palette. */
function mute(hex: string, neutral: string) {
  return '#' + [1, 3, 5].map(index => {
    const read = (color: string) => parseInt(color.slice(index, index + 2), 16);
    return Math.round(read(hex) * 0.7 + read(neutral) * 0.3).toString(16).padStart(2, '0');
  }).join('');
}

export function nutritionIndicatorStops(isDark: boolean): { calories: Stops; protein: Stops } {
  const palette = brandTokens.palette[isDark ? 'dark' : 'light'];
  const calories: Stops = isDark ? [palette.heroFrom, palette.heroTo] : [palette.heroTo, palette.accent];
  return { calories, protein: [mute(calories[0], palette.textMuted), mute(calories[1], palette.textMuted)] };
}
