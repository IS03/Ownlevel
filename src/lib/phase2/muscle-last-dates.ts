import type { MuscleGroup, WorkoutSession, WorkoutSessionExercise } from "./types";

/** Only what the rows read can say: a group missing from `groups` has no record since `since`; it is not 0 days. */
export type MuscleLastDates = { since: string; groups: Array<{ group: MuscleGroup; lastDate: string }> };

type Source = {
  sessions: ReadonlyArray<Pick<WorkoutSession, "id" | "day_log_id" | "status" | "ended_at">>;
  sessionExercises: ReadonlyArray<Pick<WorkoutSessionExercise, "workout_session_id" | "exercise_id" | "is_completed" | "grupo_muscular_snapshot">>;
  dateByDayLog: ReadonlyMap<string, string>;
};

/**
 * The last date of each main muscle group, with the rule of Progreso › Músculos (#639, buildTrainingHistoryDirectory):
 * a completed exercise of a completed session counts, and every exercise belongs to the group of its latest session.
 */
export function buildMuscleLastDates(source: Source, since: string): MuscleLastDates {
  const sessions = new Map(source.sessions.map((session) => [session.id, session]));
  const latest = new Map<string, { order: string; sessionId: string; date: string; group: MuscleGroup | null }>();
  for (const exercise of source.sessionExercises) {
    const session = sessions.get(exercise.workout_session_id);
    const date = session && source.dateByDayLog.get(session.day_log_id);
    if (!exercise.is_completed || !date || session.status !== "completed" || date < since) continue;
    const row = { order: session.ended_at ?? date, sessionId: session.id, date, group: exercise.grupo_muscular_snapshot };
    const current = latest.get(exercise.exercise_id);
    if (!current || (row.order.localeCompare(current.order) || row.sessionId.localeCompare(current.sessionId)) > 0) latest.set(exercise.exercise_id, row);
  }
  const dates = new Map<MuscleGroup, string>();
  for (const { date, group } of latest.values()) {
    if (group && date > (dates.get(group) ?? "")) dates.set(group, date);
  }
  return { since, groups: [...dates].map(([group, lastDate]) => ({ group, lastDate })).sort((a, b) => a.group.localeCompare(b.group, "es-AR")) };
}
