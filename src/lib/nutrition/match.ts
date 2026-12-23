/**
 * #724 D5 · A day matches its calorie target (or its estimated expenditure) within this share of that same day's
 * figure, edge included. The one rule for the server, the Web and the app, which imports this module: keep it pure.
 */
export const NUTRITION_MATCH_TOLERANCE = 0.05;

export type NutritionMatch = "below" | "near" | "above";

/** The recorded difference against that day's own base. Without either of them the day is not comparable. */
export function matchNutritionDay(difference: number | null, base: number | null): NutritionMatch | null {
  if (difference === null || base === null) return null;
  // The slack only absorbs binary rounding, so a difference of exactly 5 % is inside.
  if (Math.abs(difference) <= Math.abs(base) * NUTRITION_MATCH_TOLERANCE + 1e-9) return "near";
  return difference < 0 ? "below" : "above";
}

export function tallyNutritionMatches(matches: Iterable<NutritionMatch | null>): Record<NutritionMatch, number> {
  const tally = { below: 0, near: 0, above: 0 };
  for (const match of matches) if (match) tally[match]++;
  return tally;
}
