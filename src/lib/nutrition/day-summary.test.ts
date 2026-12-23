import { beforeEach, describe, expect, it, vi } from "vitest";

const { getOrCreateDayLog } = vi.hoisted(() => ({
  getOrCreateDayLog: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/phase1/day-log", () => ({ getOrCreateDayLog }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
  requireAuthenticatedRequestContext: vi.fn(),
}));

import { getNutritionDaySummary } from "./day";
import type { AuthenticatedRequestContext } from "@/lib/supabase/server";

describe("Home nutrition summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("counts the active meals and the ones without a value in a single query", async () => {
    getOrCreateDayLog.mockResolvedValue({
      id: "day-1",
      gym_override: true,
      gym_effective_snapshot: true,
      gym_source_snapshot: "workout",
      work_effective_snapshot: false,
      work_source_snapshot: "schedule",
    });
    const is = vi.fn().mockResolvedValue({
      count: 4,
      data: [
        { final_calories: 500, final_protein_g: 30 },
        { final_calories: 0, final_protein_g: 0 },
        { final_calories: null, final_protein_g: null },
        { final_calories: 200, final_protein_g: null },
      ],
      error: null,
    });
    const eq = vi.fn(() => ({ is }));
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select }));
    const context = {
      userId: "user-1",
      supabase: { from },
    } as unknown as AuthenticatedRequestContext;

    const result = await getNutritionDaySummary("2026-08-28", context);

    expect(result.mealCount).toBe(4);
    expect(result.missingMeals).toEqual({ calories: 1, proteinG: 2 });
    // The type of day travels in the row already read: one RPC and one select, as before.
    expect(result.context.gym).toEqual({ effective: true, source: "workout" });
    expect(result.context.work).toEqual({ effective: false, source: "schedule" });
    expect(result.dayLog.gym_override).toBe(true);
    expect(getOrCreateDayLog).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledWith("meal_entries");
    expect(select).toHaveBeenCalledWith(
      "final_calories, final_protein_g",
      { count: "exact" },
    );
    expect(eq).toHaveBeenCalledWith("day_log_id", "day-1");
    expect(is).toHaveBeenCalledWith("deleted_at", null);
  });
});
