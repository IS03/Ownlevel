import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { parseChatgptMealInput } from "./chatgpt-contract";
import { callMealRpc } from "./meal-rpc";
import { forwardOAuthMeal, registerMealTool } from "./mcp-meals";
import { nutritionAutomaticMealLabel, nutritionMealTimed, nutritionMealTimeSource } from "../nutrition/meal-time";

const row = (raw_input: string | null, entry_kind = "meal", consumed_at = "2026-10-31T16:42:00.000Z", meal_label: string | null = null) =>
  ({ raw_input, entry_kind, consumed_at, meal_label, consumed_at_source: null, source_type: "chatgpt", import_run_id: null });
import { parseNutritionDayData } from "../mobile-api/nutrition-day-contract";

// 31/10/2026 13:42 in Córdoba (UTC-3).
const DAY = "2026-10-31";
const NOW = new Date("2026-10-31T16:42:00Z");
const meal = { date: "2026-10-31", title: "Tostado", description: "", calories: 380, protein_g: null, carbs_g: null, fat_g: null, idempotency_key: "synthetic-308-1" };

describe("consumed_now signal (#308)", () => {
  it("marks a meal of today without a time as eaten now", () => {
    expect(parseChatgptMealInput({ ...meal, consumed_now: true }, NOW)).toMatchObject({ consumed_now: true, consumed_at: null });
  });
  it("lets a said time prevail: the meal is explicit, not registration", () => {
    expect(parseChatgptMealInput({ ...meal, consumed_now: true, time: "13:15" }, NOW)).toMatchObject({ consumed_now: false, consumed_at: "2026-10-31T13:15:00-03:00" });
  });
  it("keeps historical meals without a time unknown and refuses 'now' for another day", () => {
    expect(parseChatgptMealInput({ ...meal, date: "2026-10-30" }, NOW)).toMatchObject({ consumed_now: false, consumed_at: null });
    expect(() => parseChatgptMealInput({ ...meal, date: "2026-10-30", consumed_now: true }, NOW)).toThrow("Una comida de ahora es de hoy (2026-10-31");
  });
  it("uses the Córdoba day across midnight", () => {
    const justAfterMidnight = new Date("2026-11-01T03:00:30Z");
    expect(() => parseChatgptMealInput({ ...meal, consumed_now: true }, justAfterMidnight)).toThrow("2026-11-01");
    expect(parseChatgptMealInput({ ...meal, date: "2026-11-01", consumed_now: true }, justAfterMidnight).consumed_now).toBe(true);
  });
  it("rejects a non-boolean signal and defaults to false", () => {
    expect(() => parseChatgptMealInput({ ...meal, consumed_now: "yes" }, NOW)).toThrow("consumed_now debe ser booleano.");
    expect(parseChatgptMealInput(meal, NOW).consumed_now).toBe(false);
  });
  it("is optional in the MCP tool and forwarded only when it applies", async () => {
    expect(registerMealTool.inputSchema.required).toContain("consumed_now");
    const fetcher = vi.fn(async () => Response.json({ ok: true }));
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://synthetic.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "synthetic-public");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_synthetic");
    vi.stubEnv("OWNLEVEL_OAUTH_ENABLED", "true");
    await forwardOAuthMeal({ ...meal, date: undefined, consumed_now: true }, "Bearer t", fetcher);
    await forwardOAuthMeal({ ...meal, date: undefined, consumed_now: true, time: "12:00" }, "Bearer t", fetcher);
    const bodies = fetcher.mock.calls.map(c => JSON.parse((c as unknown as [URL, RequestInit])[1].body as string));
    expect(bodies[0].consumed_now).toBe(true);
    expect(bodies[1].consumed_now).toBe(false);
    vi.unstubAllEnvs();
  });
  it("keeps an explicit earlier-today signal through MCP and rejects a missing intent before transport", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://synthetic.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "synthetic-public");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_synthetic");
    vi.stubEnv("OWNLEVEL_OAUTH_ENABLED", "true");
    const fetcher = vi.fn(async () => Response.json({ ok: true }));
    await forwardOAuthMeal({ ...meal, date: undefined, consumed_now: false }, "Bearer t", fetcher);
    expect(JSON.parse((fetcher.mock.calls[0] as unknown as [URL, RequestInit])[1].body as string).consumed_now).toBe(false);
    await expect(forwardOAuthMeal(meal, "Bearer t", fetcher)).rejects.toThrow("consumed_now");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(parseChatgptMealInput({ ...meal, consumed_now: false }, NOW)).toMatchObject({ consumed_now: false, consumed_at: null });
    vi.unstubAllEnvs();
  });
});

describe("server-resolved automatic moments (#308)", () => {
  const registration = '{"originalTimeKnown":false,"timeSource":"registration"}';
  it.each([
    ['04:59', 'extra'], ['05:00', 'breakfast'], ['10:59', 'breakfast'], ['11:00', 'lunch'],
    ['14:59', 'lunch'], ['15:00', 'snack'], ['18:59', 'snack'], ['19:00', 'dinner'],
    ['22:59', 'dinner'], ['23:00', 'extra'], ['00:00', 'extra'],
  ])("resolves Córdoba %s from the effective instant to %s", (clock, label) => {
    expect(nutritionAutomaticMealLabel(row(registration, 'meal', `2026-10-31T${clock}:00-03:00`, null), DAY)).toBe(label);
  });
  it("uses an explicit effective time, preserves declared types, and never guesses an unknown same-day time", () => {
    expect(nutritionAutomaticMealLabel(row(null, 'meal', '2026-10-30T13:15:00-03:00', null), DAY)).toBe('lunch');
    expect(nutritionAutomaticMealLabel(row(registration, 'meal', NOW.toISOString(), 'dinner'), DAY)).toBeNull();
    expect(nutritionAutomaticMealLabel(row('{"originalTimeKnown":false}', 'meal', NOW.toISOString(), null), DAY)).toBeNull();
    expect(nutritionAutomaticMealLabel(row(registration, 'legacy_daily_summary', NOW.toISOString(), null), DAY)).toBeNull();
    expect(nutritionAutomaticMealLabel(row(registration, 'meal', 'invalid', null), DAY)).toBeNull();
  });
});

describe("registration time persistence routing (#308)", () => {
  const args = { p_user_id: "u", p_consumed_at: null, p_meal_label: null };
  const parsed = (consumed_now: boolean) => ({ ...parseChatgptMealInput(meal, NOW), consumed_now });
  const admin = (...results: { data?: unknown; error: { code: string } | null }[]) => {
    const rpc = vi.fn(async () => results.shift() ?? { data: { ok: true }, error: null });
    return { client: { rpc } as never, rpc };
  };
  it("sends a meal eaten now to v3 with the registration source and no explicit time", async () => {
    const { client, rpc } = admin({ data: { ok: true }, error: null });
    await callMealRpc(client, "v2", "v3", args, parsed(true));
    expect(rpc.mock.calls).toEqual([["v3", { p_user_id: "u", p_meal_label: null, p_time_source: "registration" }]]);
  });
  it("falls back to v2 only while v3 does not exist", async () => {
    const missing = admin({ error: { code: "PGRST202" } });
    await callMealRpc(missing.client, "v2", "v3", args, parsed(true));
    expect(missing.rpc.mock.calls.map(c => (c as unknown[])[0])).toEqual(["v3", "v2"]);
    const duplicate = admin({ error: { code: "P0001" } });
    expect((await callMealRpc(duplicate.client, "v2", "v3", args, parsed(true))).error).toEqual({ code: "P0001" });
    expect(duplicate.rpc).toHaveBeenCalledTimes(1);
  });
  it("keeps every other meal on v2 unchanged", async () => {
    const { client, rpc } = admin();
    await callMealRpc(client, "v2", "v3", args, parsed(false));
    expect(rpc.mock.calls).toEqual([["v2", args]]);
  });
});

describe("time provenance readers (#308)", () => {
  it("distinguishes explicit, registration and unknown; a registration instant is a usable time", () => {
    const registration = '{"originalTimeKnown":false,"timeSource":"registration"}';
    expect(nutritionMealTimeSource(row(null, "meal"), DAY)).toBe("explicit");
    expect(nutritionMealTimeSource(row('{"originalTimeKnown":false}', "meal"), DAY)).toBe("unknown");
    expect(nutritionMealTimeSource(row(registration, "meal"), DAY)).toBe("registration");
    expect(nutritionMealTimeSource(row(registration, "legacy_daily_summary"), DAY)).toBe("unknown");
    expect(nutritionMealTimed(row(registration), DAY)).toBe(true);
    expect(nutritionMealTimed(row('{"originalTimeKnown":false}'), DAY)).toBe(false);
  });
  it("parses timeSource when present and stays compatible when an older server omits it", () => {
    const base = { id: "41200000-0000-4000-8000-000000000001", title: "Tostado", description: null, calories: 380, proteinG: null, carbsG: null, fatG: null,
      consumedAt: "2026-10-31T16:42:00.000Z", updatedAt: "2026-10-31T16:42:00.000Z", timeKnown: false, entryKind: "meal", sourceType: "chatgpt", precision: null, mealLabel: null };
    const total = (knownTotal: number, missingCount: number) => ({ knownTotal, missingCount });
    const day = (m: Record<string, unknown>) => parseNutritionDayData({ dayState: "recorded", meals: [m],
      summary: { calories: total(380, 0), proteinG: total(0, 1), carbsG: total(0, 1), fatG: total(0, 1), entryCount: 1, mealCount: 1 },
      context: { calorieTarget: null, proteinTargetG: null, waterTargetL: null, expenditureKcal: null, targetAutomaticKcal: null, targetOverrideKcal: null,
        expenditureAutomaticKcal: null, expenditureOverrideKcal: null, deltaVsTargetKcal: 0, energyBalanceKcal: 0, resolvedAt: null,
        training: { effective: null, source: null }, work: { effective: null, source: null } } });
    expect(day({ ...base, timeSource: "registration" })?.meals[0].timeSource).toBe("registration");
    expect(day(base)?.meals[0]).not.toHaveProperty("timeSource");
    expect(day({ ...base, timeSource: "explicit" })).toBeUndefined();
    expect(day({ ...base, timeSource: "guess" })).toBeUndefined();
  });
});
