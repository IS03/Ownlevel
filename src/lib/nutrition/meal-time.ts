/**
 * The one rule for a meal's time, for Insights, the nutrition day, «Cuándo comés», Explorar and the Web history.
 * Pure: no server, Supabase or React.
 */
import { cordobaDateOf } from "../phase2/cordoba-date";

export type MealTimeFacts = {
  /** The day the meal belongs to (its day log), YYYY-MM-DD. */
  date: string | null;
  consumedAt: string | null;
  /** Who set the time, recorded when it was written. Null: nobody can tell. */
  consumedAtSource: string | null;
  rawInput: unknown; entryKind: string | null; sourceType: string | null; importRunId: string | null;
};
/** `explicit` needs a positive marker. `unverified` has an instant but no proof of who set it, or why. */
export type MealTimeEvidence = "explicit" | "registration" | "unverified" | "unknown";

export const instantMs = (value: string | null | undefined): number | null => {
  if (!value || !/(?:Z|[+-]\d{2}(?::?\d{2})?)$/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
};

/**
 * Strict provenance for a meal's time. Web, Mobile and ChatGPT leave raw_input null both when a time was declared and when the clock filled it in, and timestamps cannot
 * tell them apart: Web stamps its own clock. Only a positive marker proves a time: the recorded source, or the sheet import's flag
 * on a row an import run wrote, older than that column. A token can write raw_input on its own rows, so anywhere else the flag is
 * just text. Nothing is backfilled or inferred, so a time sent without a statement stays unverified.
 *
 * Product decision (18/11/2026): a meal loaded «now» (ChatGPT or any client that stamps the loading time) was eaten when it was
 * loaded. That time is the meal's time, the same as a declared one: a person who loads when they eat must not lose the meal from
 * «3 h antes» or «última comida».
 *
 * The same holds without that statement (`default_clock`: Web, or an app that sent no time) while the clock falls on the meal's own
 * day (24/12/2026). A meal loaded for another day has the time of loading it, not of eating it: only that one has no time.
 */
export function mealTimeEvidence(meal: MealTimeFacts): MealTimeEvidence {
  if (meal.entryKind !== "meal" || instantMs(meal.consumedAt) === null) return "unknown";
  if (meal.consumedAtSource === "user_declared" || meal.consumedAtSource === "imported" || meal.consumedAtSource === "registration_now") return "explicit";
  if (meal.consumedAtSource === "default_clock") return cordobaDateOf(instantMs(meal.consumedAt)!) === meal.date ? "explicit" : "unknown";
  if (typeof meal.rawInput !== "string") return "unverified";
  let facts: unknown;
  try { facts = JSON.parse(meal.rawInput); } catch { return "unverified"; }
  if (!facts || typeof facts !== "object" || Array.isArray(facts)) return "unverified";
  const { originalTimeKnown, timeSource } = facts as { originalTimeKnown?: unknown; timeSource?: unknown };
  if (originalTimeKnown === false) return timeSource === "registration" ? "explicit" : "unknown";
  return originalTimeKnown === true && timeSource === undefined && meal.sourceType === "sheet_import" && !!meal.importRunId ? "explicit" : "unverified";
}

/** The columns of `meal_entries` the rule needs. A reader that selects columns must ask for all of them. */
export const MEAL_TIME_COLUMNS = "consumed_at,consumed_at_source,raw_input,entry_kind,source_type,import_run_id";
type MealTimeRow = {
  consumed_at?: unknown; consumed_at_source?: unknown; raw_input?: unknown; entry_kind?: unknown; source_type?: unknown; import_run_id?: unknown;
};
const text = (value: unknown) => typeof value === "string" ? value : null;

/**
 * How a stored meal's time is shown (#308): stated or unproven (`explicit`), the instant of a meal registered as eaten now
 * (`registration`) or no time (`unknown`). Insights demands proof before computing with a time; a screen does not hide a time a
 * client sent without saying who chose it (a time picked on the Web). `date` is the day the meal belongs to.
 */
export type NutritionMealTimeSource = "explicit" | "registration" | "unknown";
export function nutritionMealTimeSource(row: MealTimeRow, date: string | null): NutritionMealTimeSource {
  const evidence = mealTimeEvidence({ date, consumedAt: text(row.consumed_at), consumedAtSource: text(row.consumed_at_source), rawInput: row.raw_input,
    entryKind: text(row.entry_kind), sourceType: text(row.source_type), importRunId: text(row.import_run_id) });
  if (evidence === "unknown") return "unknown";
  if (evidence === "explicit" && row.consumed_at_source !== "user_declared" && typeof row.raw_input === "string") {
    try { if (JSON.parse(row.raw_input)?.originalTimeKnown === false) return "registration"; } catch { /* Not a marker. */ }
  }
  return "explicit";
}
/** The meal has a usable time: a registration instant is the meal's time (product decision 18/11/2026). */
export const nutritionMealTimed = (row: MealTimeRow, date: string | null): boolean => nutritionMealTimeSource(row, date) !== "unknown";

/** A derived server reading, separate from the user's declared meal_label. Unknown times stay unknown. */
export function nutritionAutomaticMealLabel(row: MealTimeRow & { meal_label?: unknown }, date: string | null) {
  const instant = instantMs(text(row.consumed_at));
  if (row.meal_label != null || instant === null || !nutritionMealTimed(row, date)) return null;
  // Córdoba's effective clock, including UTC/local midnight. No dependency on the reader's clock or timezone.
  const hour = new Date(instant - 3 * 3_600_000).getUTCHours();
  return hour >= 5 && hour < 11 ? 'breakfast' : hour >= 11 && hour < 15 ? 'lunch'
    : hour >= 15 && hour < 19 ? 'snack' : hour >= 19 && hour < 23 ? 'dinner' : 'extra';
}
