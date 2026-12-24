import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { summarizeDailyHistorySessions } from "../history/daily-history-core";
import { buildTrainingExerciseMarks } from "../progress/training-exercises";
import { buildTrainingPerformanceComparison, trainingLoadSamples } from "../progress/training-performance";
import { buildTrainingHistoryDirectory, buildTrainingHistoryExerciseDetail } from "./training-history";
import { loadCompletedTrainingData, loadTrainingRecordsData } from "./training-robust";

/** Invented sets. The session timer writes the seconds in the weight field and keeps the reps; older sets hold the seconds in the reps field. */
type Fake = { id: string; date: string; weight: number | null; reps: number | null; mode?: string };
const timer = (id: string, date: string, seconds: number, reps: number | null = 1): Fake => ({ id, date, weight: seconds, reps });
const older = (id: string, date: string, seconds: number): Fake => ({ id, date, weight: null, reps: seconds });

function rowsOf(fakes: Fake[]) {
  return {
    workout_sessions: fakes.map(f => ({ id: `s-${f.id}`, day_log_id: `d-${f.id}`, status: "completed", started_at: `${f.date}T10:00:00Z`, ended_at: `${f.date}T11:00:00Z`,
      routine_id: null, routine_name_snapshot: null, session_name: null, day: { log_date: f.date } })),
    workout_session_exercises: fakes.map(f => ({ id: `x-${f.id}`, workout_session_id: `s-${f.id}`, exercise_id: "plank", is_completed: true, nombre_snapshot: "Plancha",
      grupo_muscular_snapshot: "abdomen", muscle_group_label_snapshot: null, weight_mode_snapshot: f.mode ?? "Tiempo (segundos)", implement_snapshot: "Peso corporal", decision: "maintain" })),
    workout_sets: fakes.map(f => ({ id: `t-${f.id}`, workout_session_exercise_id: `x-${f.id}`, set_number: 1, is_completed: true, actual_reps: f.reps, actual_weight_kg: f.weight, set_kind: "work" })),
    workout_session_exercise_configurations: fakes.map(f => ({ session_exercise_id: `x-${f.id}`, kind: "not_applicable", label: null })),
  } as Record<string, unknown[]>;
}
function context(fakes: Fake[], rpc?: unknown) {
  const tables = rowsOf(fakes);
  return { userId: "owner", supabase: {
    rpc: async () => ({ data: rpc, error: null }),
    from: (table: string) => {
      const page = { data: tables[table] ?? [], error: null, count: (tables[table] ?? []).length };
      const chain: Record<string, unknown> = { then: (resolve: (value: unknown) => unknown) => Promise.resolve(page).then(resolve) };
      for (const method of ["select", "eq", "order", "range", "returns"]) chain[method] = () => chain;
      return chain;
    },
  } } as never;
}
const primaryPeriod = { start: "2026-09-01", end: "2026-09-07" }, referencePeriod = { start: "2026-08-25", end: "2026-08-31" };
const plank = async (fakes: Fake[]) => buildTrainingPerformanceComparison({ source: await loadCompletedTrainingData(context(fakes)), primaryPeriod, referencePeriod }).exercises[0]!;

describe("Tiempo (segundos): the seconds, wherever the set holds them", () => {
  it("compares the seconds of the timer, not its reps", async () => {
    expect(await plank([timer("a", "2026-08-27", 30), timer("b", "2026-09-02", 45)])).toMatchObject({ status: "improved", signal: { kind: "more_time", currentValue: 45, referenceValue: 30 } });
    // More reps with less time is less time.
    expect(await plank([timer("a", "2026-08-27", 60, 1), timer("b", "2026-09-02", 40, 3)])).toMatchObject({ status: "declined", signal: { kind: "less_time", currentValue: 40, referenceValue: 60 } });
    expect(await plank([timer("a", "2026-08-27", 30), timer("b", "2026-09-02", 45, null)])).toMatchObject({ signal: { kind: "more_time", currentValue: 45 } });
  });
  it("keeps reading older sets, alone or against the timer", async () => {
    expect(await plank([older("a", "2026-08-27", 30), older("b", "2026-09-02", 45)])).toMatchObject({ signal: { kind: "more_time", currentValue: 45, referenceValue: 30 } });
    expect(await plank([older("a", "2026-08-27", 40), timer("b", "2026-09-02", 50)])).toMatchObject({ signal: { kind: "more_time", currentValue: 50, referenceValue: 40 } });
  });
  it("marks the best time and never counts seconds as kilograms", async () => {
    const source = await loadCompletedTrainingData(context([older("a", "2026-08-27", 40), timer("b", "2026-09-02", 50, 2)]));
    expect(buildTrainingExerciseMarks([{ sessionId: "s", logDate: "2026-09-02", routineId: null, routineName: "Libre", decision: "maintain", weightMode: "Tiempo (segundos)", sets: source.sets }], "Tiempo (segundos)")[0]).toMatchObject({ value: 50, unit: "s" });
    expect((trainingLoadSamples(source).get("training.load.volume") ?? []).every(sample => sample.value === 0 || sample.value === null)).toBe(true);
  });
  it("reads the records window the same way", async () => {
    const tables = rowsOf([timer("b", "2026-09-02", 50, 2)]);
    const read = { sessions: tables.workout_sessions, exercises: tables.workout_session_exercises, sets: tables.workout_sets, history: [] };
    expect((await loadTrainingRecordsData(context([], read), "2026-09-01")).sets[0]).toMatchObject({ actual_reps: 50, actual_weight_kg: null });
  });
  it("leaves every other mode as recorded", async () => {
    const source = await loadCompletedTrainingData(context([{ id: "a", date: "2026-09-02", weight: 40, reps: 8, mode: "Peso total" }, { id: "b", date: "2026-09-02", weight: null, reps: 12, mode: "Peso corporal" }]));
    expect(source.sets).toMatchObject([{ actual_reps: 8, actual_weight_kg: 40 }, { actual_reps: 12, actual_weight_kg: null }]);
  });
});

describe("Tiempo in history", () => {
  const session = (f: Fake) => ({ sessionId: f.id, logDate: f.date, completedAt: `${f.date}T11:00:00Z`, routineId: null, routineName: "Libre", decision: "maintain" as const, weightMode: f.mode ?? "Tiempo (segundos)",
    sets: [{ id: f.id, set_number: 1, target_reps: null, target_weight_kg: null, target_rir: null, actual_reps: f.reps, actual_weight_kg: f.weight, is_completed: true }] });
  it("the best session is the longest one, with its set as recorded", () => {
    const detail = buildTrainingHistoryExerciseDetail([older("a", "2026-08-20", 60), timer("b", "2026-08-27", 45, 3), timer("c", "2026-09-02", 50)].map(session));
    expect(detail.best).toMatchObject({ sessionId: "a", mark: { weightKg: null, reps: 60 } });
    expect(detail.latest).toMatchObject({ sessionId: "c", mark: { weightKg: 50, reps: 1 } });
  });
  it("the exercise list says the same best", async () => {
    const tables = rowsOf([older("a", "2026-08-20", 60), timer("b", "2026-08-27", 45, 3)]);
    const directory = buildTrainingHistoryDirectory({ catalog: [], sessions: tables.workout_sessions, sessionExercises: tables.workout_session_exercises, sets: tables.workout_sets,
      dateByDayLog: new Map([["d-a", "2026-08-20"], ["d-b", "2026-08-27"]]) } as never);
    expect(directory.exercises[0]).toMatchObject({ bestMark: { weightKg: null, reps: 60 }, lastMark: { weightKg: 45, reps: 3 } });
  });
  it("a day's volume has no kilograms from a timed exercise", () => {
    const tables = rowsOf([timer("a", "2026-09-02", 45, 3), { id: "b", date: "2026-09-02", weight: 40, reps: 10, mode: "Peso total" }]);
    expect(summarizeDailyHistorySessions({ sessions: tables.workout_sessions, exercises: tables.workout_session_exercises, sets: tables.workout_sets } as never).map(row => row.volumeKg)).toEqual([0, 400]);
  });
});
