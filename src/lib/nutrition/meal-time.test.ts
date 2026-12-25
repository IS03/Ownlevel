import { describe, expect, it } from "vitest";
import { mealTimeEvidence, nutritionAutomaticMealLabel, nutritionMealTimed, nutritionMealTimeSource } from "./meal-time";

const REGISTRATION = '{"originalTimeKnown":false,"timeSource":"registration"}';
const DAY = "2026-12-10";
const row = (over: Record<string, unknown> = {}) => ({ consumed_at: "2026-12-10T16:15:00+00:00", consumed_at_source: null, raw_input: null,
  entry_kind: "meal", source_type: "manual", import_run_id: null, meal_label: null, ...over });

describe("one rule for a meal's time", () => {
  it.each([
    ["a chosen time", row({ consumed_at_source: "user_declared" }), "explicit", "explicit"],
    ["an imported time", row({ consumed_at_source: "imported" }), "explicit", "explicit"],
    ["today's meal, eaten when registered", row({ consumed_at_source: "registration_now" }), "explicit", "explicit"],
    ["the same from ChatGPT", row({ consumed_at_source: "registration_now", raw_input: REGISTRATION, source_type: "chatgpt" }), "explicit", "registration"],
    ["loaded that day on the Web without a time", row({ consumed_at_source: "default_clock" }), "explicit", "explicit"],
    ["the same from an old ChatGPT client", row({ consumed_at_source: "default_clock", raw_input: '{"originalTimeKnown":false}', source_type: "chatgpt" }), "explicit", "registration"],
    ["loaded on the Web for a past day without a time", row({ consumed_at_source: "default_clock", consumed_at: "2026-12-11T16:15:00+00:00" }), "unknown", "unknown"],
    ["another day's clock, whatever an old marker says", row({ consumed_at_source: "default_clock", consumed_at: "2026-12-11T16:15:00+00:00", raw_input: REGISTRATION }), "unknown", "unknown"],
    ["a time picked on the Web, sent without a statement", row(), "unverified", "explicit"],
    ["an original without time", row({ raw_input: '{"originalTimeKnown":false}' }), "unknown", "unknown"],
    ["no instant", row({ consumed_at: null, consumed_at_source: "user_declared" }), "unknown", "unknown"],
    ["a daily summary", row({ entry_kind: "legacy_daily_summary", consumed_at_source: "user_declared" }), "unknown", "unknown"],
  ])("%s", (_name, meal, evidence, source) => {
    expect(mealTimeEvidence({ date: DAY, consumedAt: meal.consumed_at as string | null, consumedAtSource: meal.consumed_at_source, rawInput: meal.raw_input,
      entryKind: meal.entry_kind, sourceType: meal.source_type, importRunId: meal.import_run_id })).toBe(evidence);
    expect(nutritionMealTimeSource(meal, DAY)).toBe(source);
    expect(nutritionMealTimed(meal, DAY)).toBe(source !== "unknown");
    expect(nutritionAutomaticMealLabel(meal, DAY)).toBe(source === "unknown" ? null : "lunch");
  });
  it.each([
    ["23:59 of that day, already the next day in UTC", "2026-12-11T02:59:00Z", true],
    ["00:00 of that day", "2026-12-10T03:00:00Z", true],
    ["00:00 of the next day, loaded for the day before", "2026-12-11T03:00:00Z", false],
    ["23:59 of the day before", "2026-12-10T02:59:00Z", false],
  ])("the clock around midnight in Córdoba: %s", (_name, consumed_at, timed) => {
    expect(nutritionMealTimed(row({ consumed_at, consumed_at_source: "default_clock" }), DAY)).toBe(timed);
    // A time somebody chose, or a meal eaten now, does not depend on the day.
    expect(nutritionMealTimed(row({ consumed_at, consumed_at_source: "user_declared" }), DAY)).toBe(true);
  });
});
