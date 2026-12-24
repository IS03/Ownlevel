// Pure (shared with Expo through the mobile-api contracts folder): which comparison a weight mode admits. Only load_reps (kg) admits an estimated 1RM.
export type WeightModeStrategy = "load_reps" | "bodyweight_reps" | "unit_reps" | "time" | "unsupported";

/** `mode` already normalized (trimmed, single spaces, lower-case es-AR). */
export function weightModeStrategy(mode: string | null): WeightModeStrategy {
  if (["peso total", "por mancuerna", "por brazo", "total con barra"].includes(mode ?? "")) return "load_reps";
  if (mode === "peso corporal") return "bodyweight_reps";
  if (mode === "lingotes (no kg)") return "unit_reps";
  if (mode === "tiempo (segundos)") return "time";
  return "unsupported";
}
export const normalizeWeightMode = (value: string | null | undefined): string | null => value?.trim().replace(/\s+/g, " ").toLocaleLowerCase("es-AR") || null;

export const isTimeMode = (mode: string | null | undefined) => weightModeStrategy(normalizeWeightMode(mode)) === "time";
/**
 * The seconds of a «Tiempo (segundos)» set. Two shapes live together and neither is rewritten: the session timer (and its
 * «Segundos» field) stores them in the weight, with the reps apart; older sets hold them in the reps, with no weight.
 */
export const timeSetSeconds = (reps: number | null, weight: number | null): number | null => weight !== null && weight > 0 ? weight : reps;
