import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("server-only", () => ({}));
vi.mock("../phase2/cordoba-date", async importOriginal => ({ ...await importOriginal<object>(), todayInCordoba: () => "2026-12-24" }));
vi.mock("@/lib/phase2/cordoba-date", async importOriginal => ({ ...await importOriginal<object>(), todayInCordoba: () => "2026-12-24" }));
vi.mock("./supabase", () => ({ authenticateMobileAccessToken: vi.fn() }));
vi.mock("@/lib/phase1/profile", () => ({ getMyProfile: vi.fn(async () => null) }));
vi.mock("@/lib/phase1/day-log", () => ({ listAllWeightHistory: vi.fn(async () => []) }));
vi.mock("@/lib/body-measurements", () => ({ listAllBodyMeasurements: vi.fn(async () => []) }));
vi.mock("@/lib/phase2/training-robust", () => ({ loadCompletedTrainingData: vi.fn(), loadTrainingRecordsData: vi.fn() }));
vi.mock("@/lib/phase2/training", () => ({ listRoutines: vi.fn(async () => []) }));
import { authenticateMobileAccessToken } from "./supabase";
import { loadCompletedTrainingData } from "@/lib/phase2/training-robust";
import { GET } from "@/app/api/mobile/v1/progress/training/route";
import { parseProgressTraining } from "./progress-contract";

/**
 * What Progreso › Músculos asks (docs/product/specs/training-p2-tu-semana.md): a Monday–Sunday week against the four closed weeks
 * before it, by the same reading Entrenamiento uses. Thursday 2026-12-24; the week began on Monday 21.
 */
type Set = { kind?: "warmup" | "work"; done?: boolean };
type Session = { date: string; start?: string; end?: string | null; group?: string | null; label?: string; status?: string; sets: Set[] };
const work = (count: number): Set[] => Array.from({ length: count }, () => ({ kind: "work" as const }));
function source(specs: Session[]) {
  const sessions: unknown[] = [], sessionExercises: unknown[] = [], sets: unknown[] = [];
  const dateByDayLog = new Map<string, string>();
  specs.forEach((spec, i) => {
    const id = `s1000000-0000-4000-8000-${String(i).padStart(12, "0")}`, block = `${id}-0`, group = spec.group === undefined ? "pecho" : spec.group;
    dateByDayLog.set(`day-${spec.date}`, spec.date);
    sessions.push({ id, user_id: "owner", day_log_id: `day-${spec.date}`, status: spec.status ?? "completed", started_at: spec.start ?? `${spec.date}T18:00:00Z`,
      ended_at: spec.end === undefined ? `${spec.date}T19:00:00Z` : spec.end, routine_id: null, routine_name_snapshot: null, session_name: null, energy_level: null, performance_level: null, pain_level: null });
    sessionExercises.push({ id: block, workout_session_id: id, exercise_id: `e1000000-0000-4000-8000-${String(i % 3).padStart(12, "0")}`, nombre_snapshot: "Ejercicio", grupo_muscular_snapshot: group,
      muscle_group_label_snapshot: spec.label ?? null, weight_mode_snapshot: "Peso total", is_completed: true, decision: "keep", decision_note: null, implement_snapshot: "Barra" });
    spec.sets.forEach((set, k) => sets.push({ id: `${block}-${k}`, workout_session_exercise_id: block, set_number: k + 1, is_completed: set.done ?? true, ...(set.kind ? { set_kind: set.kind } : {}),
      actual_reps: 8, actual_weight_kg: 60, target_reps: null, target_weight_kg: null, target_rir: null }));
  });
  return { sessions, sessionExercises, sets, dateByDayLog, configurations: new Map(), stored: new Map() } as never;
}
async function week(specs: Session[], from = "2026-12-21", to = "2026-12-24", compareFrom = "2026-11-23", compareTo = "2026-12-20") {
  vi.mocked(loadCompletedTrainingData).mockResolvedValue(source(specs));
  const response = await GET(new NextRequest(`https://www.ownlevel.fit/api/mobile/v1/progress/training?period=custom&from=${from}&to=${to}&compareFrom=${compareFrom}&compareTo=${compareTo}&inPeriod=2&story=2&times=1`,
    { headers: { authorization: "Bearer token" } }));
  expect(response.status).toBe(200);
  const data = parseProgressTraining(await response.json());
  expect(data?.story).toBeDefined();
  return { data: data!, group: (key: string) => data!.story!.muscles.find(muscle => muscle.key === key) };
}
beforeEach(() => { vi.mocked(authenticateMobileAccessToken).mockResolvedValue({ user: { id: "owner" }, supabase: {} } as never); });

describe("the week of Músculos and its four closed weeks", () => {
  it("counts Monday to Sunday: the Sunday before belongs to the reference, and the week never to its own", async () => {
    const { data, group } = await week([{ date: "2026-11-22", sets: work(9) }, { date: "2026-11-23", sets: work(2) }, { date: "2026-12-20", sets: work(3) }, { date: "2026-12-21", sets: work(4) }, { date: "2026-12-24", sets: work(1) }]);
    expect([data.period.previousStart, data.period.previousEnd]).toEqual(["2026-11-23", "2026-12-20"]);
    expect(data.summary).toMatchObject({ sessions: 2, sets: 5 });
    expect(group("pecho")).toMatchObject({ sets: 5, previousSets: 5 });
  });
  it("a closed week reads whole against its own four weeks", async () => {
    const { group } = await week([{ date: "2026-11-16", sets: work(4) }, { date: "2026-12-14", sets: work(2) }, { date: "2026-12-20", sets: work(3) }, { date: "2026-12-21", sets: work(8) }], "2026-12-14", "2026-12-20", "2026-11-16", "2026-12-13");
    expect(group("pecho")).toMatchObject({ sets: 5, previousSets: 4 });
  });
  it("a session that crosses midnight in Córdoba counts whole on its logged day", async () => {
    // Sunday 20, 23:30 to Monday 21, 00:30 in Córdoba (UTC−3).
    const { data, group } = await week([{ date: "2026-12-20", start: "2026-12-21T02:30:00Z", end: "2026-12-21T03:30:00Z", sets: work(4) }, { date: "2026-12-22", sets: work(1) }]);
    expect(data.summary.sessions).toBe(1);
    expect(group("pecho")).toMatchObject({ sets: 1, previousSets: 4 });
  });
  it("warm-ups, sets left undone and sessions not finished stay out; an old set without a kind is a work set", async () => {
    const { data, group } = await week([{ date: "2026-12-21", sets: [{ kind: "warmup" }, { kind: "warmup" }, { kind: "work" }, { kind: "work", done: false }, {}] },
      { date: "2026-12-22", status: "in_progress", sets: work(5) }]);
    expect(data.summary).toMatchObject({ sessions: 1, sets: 2 });
    expect(group("pecho")?.sets).toBe(2);
  });
  it("groups by the main group saved with the session, not by the specific muscle; without one, «Sin grupo»", async () => {
    const { group } = await week([{ date: "2026-12-21", group: "piernas", label: "Abductores", sets: work(3) }, { date: "2026-12-22", group: null, sets: work(2) }]);
    expect(group("piernas")).toMatchObject({ label: "Piernas", sets: 3 });
    expect(group("unassigned")).toMatchObject({ label: "Sin grupo", sets: 2 });
  });
  it("cardio is in the totals; two sessions on one day are two", async () => {
    const { data, group } = await week([{ date: "2026-12-21", group: "cardio", sets: work(1) }, { date: "2026-12-21", start: "2026-12-21T20:00:00Z", end: "2026-12-21T21:00:00Z", sets: work(3) }]);
    expect(data.summary).toMatchObject({ sessions: 2, trainingDays: 1, sets: 4 });
    expect(group("cardio")?.sets).toBe(1);
  });
  it("a session without a valid duration is null, not zero minutes", async () => {
    const { data } = await week([{ date: "2026-12-21", sets: work(1) }, { date: "2026-12-22", end: "2026-12-22T17:00:00Z", sets: work(1) }]);
    expect(data.story!.routines.filter(routine => routine.sessions > 0).map(routine => routine.averageMinutes)).toEqual([null]);
  });
});
