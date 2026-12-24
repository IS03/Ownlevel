import { isTimeMode, timeSetSeconds } from "../mobile-api/weight-modes";
import type { WorkoutSet } from "./types";

type Measured = Pick<WorkoutSet, "actual_reps" | "actual_weight_kg">;
/** PostgREST may send a numeric as text; the seconds are compared as numbers. */
const number = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/** A set of a timed exercise as every analysis reads it: the seconds in the reps, no weight. Any other mode, as recorded. */
export function measuredSet<T extends Measured>(set: T, mode: string | null | undefined): T {
  return isTimeMode(mode) ? { ...set, actual_reps: timeSetSeconds(number(set.actual_reps), number(set.actual_weight_kg)), actual_weight_kg: null } : set;
}

/** The same for a flat read, where each set points at its exercise. For analysis only: never for a form that saves back. */
export function measuredSets<T extends Measured & Pick<WorkoutSet, "workout_session_exercise_id">>(
  exercises: readonly { id: string; weight_mode_snapshot?: string | null }[], sets: T[],
): T[] {
  const timed = new Map(exercises.flatMap((exercise) => isTimeMode(exercise.weight_mode_snapshot) ? [[exercise.id, exercise.weight_mode_snapshot] as const] : []));
  return timed.size ? sets.map((set) => measuredSet(set, timed.get(set.workout_session_exercise_id))) : sets;
}
