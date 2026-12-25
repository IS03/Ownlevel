import { describe, expect, it } from "vitest";
import { mealTimeEvidence, nutritionAutomaticMealLabel, nutritionMealTimed, nutritionMealTimeSource } from "./meal-time";

const REGISTRATION = '{"originalTimeKnown":false,"timeSource":"registration"}';
const row = (over: Record<string, unknown> = {}) => ({ consumed_at: "2026-12-10T16:15:00+00:00", consumed_at_source: null, raw_input: null,
  entry_kind: "meal", source_type: "manual", import_run_id: null, meal_label: null, ...over });

describe("one rule for a meal's time", () => {
  it.each([
    ["a chosen time", row({ consumed_at_source: "user_declared" }), "explicit", "explicit"],
    ["an imported time", row({ consumed_at_source: "imported" }), "explicit", "explicit"],
    ["today's meal, eaten when registered", row({ consumed_at_source: "registration_now" }), "explicit", "explicit"],
    ["the same from ChatGPT", row({ consumed_at_source: "registration_now", raw_input: REGISTRATION, source_type: "chatgpt" }), "explicit", "registration"],
    ["the clock on a past day", row({ consumed_at_source: "default_clock" }), "unknown", "unknown"],
    ["the clock, whatever an old marker says", row({ consumed_at_source: "default_clock", raw_input: REGISTRATION }), "unknown", "unknown"],
    ["a time picked on the Web, sent without a statement", row(), "unverified", "explicit"],
    ["an original without time", row({ raw_input: '{"originalTimeKnown":false}' }), "unknown", "unknown"],
    ["no instant", row({ consumed_at: null, consumed_at_source: "user_declared" }), "unknown", "unknown"],
    ["a daily summary", row({ entry_kind: "legacy_daily_summary", consumed_at_source: "user_declared" }), "unknown", "unknown"],
  ])("%s", (_name, meal, evidence, source) => {
    expect(mealTimeEvidence({ consumedAt: meal.consumed_at as string | null, consumedAtSource: meal.consumed_at_source, rawInput: meal.raw_input,
      entryKind: meal.entry_kind, sourceType: meal.source_type, importRunId: meal.import_run_id })).toBe(evidence);
    expect(nutritionMealTimeSource(meal)).toBe(source);
    expect(nutritionMealTimed(meal)).toBe(source !== "unknown");
    expect(nutritionAutomaticMealLabel(meal)).toBe(source === "unknown" ? null : "lunch");
  });
});
