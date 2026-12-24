import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("server-only", () => ({}));
vi.mock("../phase2/cordoba-date", async importOriginal => ({ ...await importOriginal<object>(), todayInCordoba: () => "2026-12-24" }));
vi.mock("@/lib/phase2/cordoba-date", async importOriginal => ({ ...await importOriginal<object>(), todayInCordoba: () => "2026-12-24" }));
vi.mock("./supabase", () => ({ authenticateMobileAccessToken: vi.fn() }));
vi.mock("@/lib/phase2/training-robust", () => ({ loadCompletedTrainingData: vi.fn(), loadTrainingRecordsData: vi.fn() }));
vi.mock("@/lib/phase2/training", () => ({ listRoutines: vi.fn(async () => []) }));
import { authenticateMobileAccessToken } from "./supabase";
import { loadCompletedTrainingData } from "@/lib/phase2/training-robust";
import { progressTrainingExerciseResponse, progressTrainingResponse } from "./progress-server";
import { parseProgressTraining, parseProgressTrainingExercise } from "./progress-contract";

/** #923 · Nothing in the database forbids a completed session without `ended_at`: one must not take a whole reading down. Invented data. */
const PRESS = "e1000000-0000-4000-8000-000000000001", ROW = "e1000000-0000-4000-8000-000000000002";
type Session = { id: string; date: string; start: string; end: string | null; exercise: string; kg: number };
function source(specs: Session[]) {
  return {
    sessions: specs.map(s => ({ id: s.id, day_log_id: s.date, status: "completed", started_at: s.start, ended_at: s.end, routine_id: null, routine_name_snapshot: null, session_name: null,
      energy_level: null, performance_level: null, pain_level: null })),
    sessionExercises: specs.map(s => ({ id: `${s.id}-block`, workout_session_id: s.id, exercise_id: s.exercise, nombre_snapshot: "Ejercicio", grupo_muscular_snapshot: "pecho", muscle_group_label_snapshot: null,
      weight_mode_snapshot: "Peso total", implement_snapshot: "Barra", is_completed: true, decision: "keep", decision_note: null })),
    sets: specs.map(s => ({ id: `${s.id}-set`, workout_session_exercise_id: `${s.id}-block`, set_number: 1, is_completed: true, set_kind: "work", actual_reps: 8, actual_weight_kg: s.kg,
      target_reps: null, target_weight_kg: null, target_rir: null })),
    dateByDayLog: new Map(specs.map(s => [s.date, s.date])), configurations: new Map(specs.map(s => [`${s.id}-block`, "Plano"])),
  } as never;
}
const request = (path: string) => new NextRequest(`https://www.ownlevel.fit/api/mobile/v1/progress/training${path}period=custom&from=2026-12-21&to=2026-12-24`, { headers: { authorization: "Bearer token" } });
const day = (id: string, date: string, exercise: string, kg: number, end: string | null = `${date}T19:00:00Z`): Session => ({ id, date, start: `${date}T18:00:00Z`, end, exercise, kg });
beforeEach(() => { vi.mocked(authenticateMobileAccessToken).mockResolvedValue({ user: { id: "owner" }, supabase: {} } as never); });

describe("a completed session without an end time (#923)", () => {
  async function training(specs: Session[]) {
    vi.mocked(loadCompletedTrainingData).mockResolvedValue(source(specs));
    const response = await progressTrainingResponse(request("?inPeriod=2&story=2&times=1&"));
    expect(response.status).toBe(200);
    return parseProgressTraining(await response.json())!;
  }
  const closed = [day("a", "2026-12-21", PRESS, 60), day("b", "2026-12-23", PRESS, 65)];

  it("is left out of the comparison and the rest of the training reading answers", async () => {
    const data = await training([...closed, day("c", "2026-12-22", ROW, 50, null)]);
    // Same comparison as if it were not there: the other exercise keeps its reading.
    expect(data.inPeriod).toEqual((await training(closed)).inPeriod);
    expect(data.inPeriod).toMatchObject({ improved: 1, exercises: [{ id: PRESS, sessions: 2 }] });
    // What does not need the end time still counts it: it was trained.
    expect(data.summary).toMatchObject({ sessions: 3, sets: 3, minutes: 120 });
    expect(data.story!.muscles).toMatchObject([{ key: "pecho", sets: 3 }]);
  });
  it("answers too when it is the only session of the period", async () => {
    const data = await training([day("c", "2026-12-22", ROW, 50, null)]);
    expect(data.inPeriod).toMatchObject({ comparedExposures: 0, exercises: [] });
    expect(data.summary).toMatchObject({ sessions: 1, sets: 1, minutes: 0 });
  });
  it("keeps the exercise chart in date order next to a late-night session", async () => {
    // Tuesday 22, 21:30–22:30 in Córdoba: its end is already the 23rd in UTC.
    vi.mocked(loadCompletedTrainingData).mockResolvedValue(source([
      { id: "late", date: "2026-12-22", start: "2026-12-23T00:30:00Z", end: "2026-12-23T01:30:00Z", exercise: PRESS, kg: 60 }, day("open", "2026-12-23", PRESS, 65, null)]));
    const response = await progressTrainingExerciseResponse(request(`/exercises/${PRESS}?charts=1&`), PRESS);
    expect(response.status).toBe(200);
    expect(parseProgressTrainingExercise(await response.json())!.chart!.points.map(point => [point.date, point.value])).toEqual([["2026-12-22", 60], ["2026-12-23", 65]]);
  });
});
