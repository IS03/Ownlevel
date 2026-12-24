import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildMuscleLastDates } from "./muscle-last-dates";
import { buildTrainingHistoryDirectory } from "./training-history";
import { buildHomeTrainingSnapshot } from "./training-robust";

type Row = [session: string, date: string, exercise: string, group: string | null, options?: { done?: boolean; status?: string; sets?: "work" | "warmup" | "none"; ended?: string }];
const since = "2026-10-26";

function source(rows: Row[]) {
  const sessions = new Map<string, unknown>();
  const dateByDayLog = new Map<string, string>();
  const sessionExercises: unknown[] = [], sets: unknown[] = [];
  rows.forEach(([session, date, exercise, group, options = {}], index) => {
    sessions.set(session, { id: session, day_log_id: `day-${session}`, status: options.status ?? "completed", started_at: `${date}T10:00:00Z`,
      ended_at: options.ended ?? `${date}T11:00:00Z`, routine_id: null, routine_name_snapshot: null, session_name: null });
    dateByDayLog.set(`day-${session}`, date);
    sessionExercises.push({ id: `e${index}`, workout_session_id: session, exercise_id: exercise, is_completed: options.done ?? true,
      grupo_muscular_snapshot: group, muscle_group_label_snapshot: "Etiqueta propia", nombre_snapshot: exercise });
    if (options.sets !== "none") sets.push({ id: `s${index}`, workout_session_exercise_id: `e${index}`, set_number: 1, is_completed: true, set_kind: options.sets ?? "work", actual_reps: 8, actual_weight_kg: 50 });
  });
  return { sessions: [...sessions.values()], sessionExercises, sets, dateByDayLog, catalog: [] } as never as Parameters<typeof buildTrainingHistoryDirectory>[0];
}
/** What Progreso › Músculos shows (#639): the latest `lastDate` of the exercises of each group. */
function musclesScreen(data: ReturnType<typeof source>) {
  const dates: Record<string, string> = {};
  for (const { muscleGroup, lastDate } of buildTrainingHistoryDirectory(data).exercises) {
    if (muscleGroup && lastDate && lastDate > (dates[muscleGroup] ?? "")) dates[muscleGroup] = lastDate;
  }
  return dates;
}
const home = (data: ReturnType<typeof source>) => Object.fromEntries(buildMuscleLastDates(data, since).groups.map(({ group, lastDate }) => [group, lastDate]));

describe("last date of each muscle group in /home", () => {
  it.each<[string, Row[], Record<string, string>]>([
    ["the latest session of any exercise of the group", [["a", "2026-12-01", "press", "pecho"], ["b", "2026-12-20", "aperturas", "pecho"], ["b", "2026-12-20", "remo", "espalda"]], { pecho: "2026-12-20", espalda: "2026-12-20" }],
    ["an exercise left undone does not count", [["a", "2026-12-01", "press", "pecho"], ["b", "2026-12-20", "press", "pecho", { done: false }]], { pecho: "2026-12-01" }],
    ["a session in progress or discarded does not count", [["a", "2026-12-20", "press", "pecho", { status: "in_progress" }], ["b", "2026-12-21", "remo", "espalda", { status: "discarded" }]], {}],
    ["an exercise moved to another group takes its latest one", [["a", "2026-12-01", "dips", "pecho"], ["b", "2026-12-20", "dips", "tríceps"]], { tríceps: "2026-12-20" }],
    ["a completed exercise counts as in Músculos, whatever its sets", [["a", "2026-12-01", "press", "pecho", { sets: "warmup" }], ["b", "2026-12-02", "remo", "espalda", { sets: "none" }]], { pecho: "2026-12-01", espalda: "2026-12-02" }],
    ["a session corrected later keeps the order of its end", [["a", "2026-12-10", "press", "pecho", { ended: "2026-12-10T10:00:00Z" }], ["b", "2026-12-09", "press", "pecho", { ended: "2026-12-10T12:00:00Z" }]], { pecho: "2026-12-09" }],
    ["an exercise without a group is left out", [["a", "2026-12-01", "raro", null]], {}],
  ])("%s, the same as Progreso › Músculos", (_name, rows, expected) => {
    const data = source(rows);
    expect(home(data)).toEqual(expected);
    expect(home(data)).toEqual(musclesScreen(data));
  });

  it("leaves out what is older than the weeks read, and says since when", () => {
    const data = source([["a", "2026-10-25", "press", "pecho"], ["b", "2026-10-26", "remo", "espalda"]]);
    expect(buildMuscleLastDates(data, since)).toEqual({ since, groups: [{ group: "espalda", lastDate: "2026-10-26" }] });
    expect(buildMuscleLastDates(source([]), since)).toEqual({ since, groups: [] });
  });

  it("comes from the rows Home already reads, eight weeks counting the current one", () => {
    expect(buildHomeTrainingSnapshot(source([["a", "2026-12-20", "press", "pecho"]]) as never, "2026-12-23").muscleLastDates)
      .toEqual({ since: "2026-11-02", groups: [{ group: "pecho", lastDate: "2026-12-20" }] });
  });
});
