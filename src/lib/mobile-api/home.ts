import type { HomeActiveSessionSummary } from "@/lib/home-dashboard";
import type { Profile } from "@/lib/phase1/profile";
import type { MuscleLastDates } from "@/lib/phase2/muscle-last-dates";
import type {
  CompletedSessionSummary,
  WeeklyTrainingSummary,
} from "@/lib/phase2/types";
import type { WorkoutStartRoutine } from "@/lib/phase2/workout-start";
import type { ReadResult } from "@/lib/resilient-read";
import { handleMobileAuthenticatedRequest } from "./auth";
import type {
  MobileApiErrorResponse,
  MobileHomeDayTypeDto,
  MobileHomeResponse,
  MobileReadResult,
} from "./contracts";

export type MobileHomeNutritionSource = {
  dayLog: {
    total_calories_consumed: number | null;
    total_protein_g: number | null;
    gym_override: true | null;
  };
  mealCount: number;
  missingMeals: { calories: number; proteinG: number };
  context: {
    work: { effective: boolean | null; source: "schedule" | "override" | null };
    gym: { effective: boolean; source: "workout" | "override" | "none" };
    targets: {
      calories: number | null;
      proteinG: number | null;
      waterL: number | null;
    };
    consumption: { waterL: number | null };
    metrics: { energyBalanceKcal: number | null };
  };
};

export type MobileHomeTrainingSource = {
  currentWeek: WeeklyTrainingSummary;
  todaySessions: CompletedSessionSummary[];
  muscleLastDates: MuscleLastDates;
};

export type MobileHomeSources = {
  profile: ReadResult<Profile | null>;
  nutrition: ReadResult<MobileHomeNutritionSource>;
  activeSession: ReadResult<HomeActiveSessionSummary | null>;
  workoutStartRoutines: ReadResult<WorkoutStartRoutine[]>;
  training: ReadResult<MobileHomeTrainingSource>;
};

function mapReadResult<T, U>(
  result: ReadResult<T>,
  transform: (data: T) => U,
): MobileReadResult<U> {
  return result.status === "ok"
    ? { status: "ok", data: transform(result.data) }
    : { status: "unavailable" };
}

/**
 * The day's type from the snapshots resolve_nutrition_context left in day_logs, a row /home already reads.
 * gym_override means "I trained and could not record it": it is something done, never a plan. The resolver labels it
 * "workout" as well, so the source says "workout" only when nothing else explains the day or a session of today does.
 */
export function buildMobileHomeDayType(
  nutrition: MobileHomeSources["nutrition"],
  training: MobileHomeSources["training"],
): MobileHomeDayTypeDto {
  const dayType: MobileHomeDayTypeDto = {
    training: { state: "unknown", source: null },
    work: { state: "unknown", source: null },
  };
  if (nutrition.status !== "ok") return dayType;

  const { gym, work } = nutrition.data.context;
  if (gym.effective && gym.source !== "none") {
    const declared = nutrition.data.dayLog.gym_override === true;
    const hasSession = training.status === "ok" && training.data.todaySessions.length > 0;
    dayType.training = {
      state: "done",
      source: declared && !hasSession ? "override" : gym.source,
    };
  }
  if (work.effective !== null && work.source !== null) {
    dayType.work = { state: work.effective ? "work" : "off", source: work.source };
  }
  return dayType;
}

export class MobileHomeUnavailableError extends Error {
  constructor() {
    super("Mobile Home unavailable");
    this.name = "MobileHomeUnavailableError";
  }
}

export function buildMobileHomeResponse(
  date: string,
  sources: MobileHomeSources,
): MobileHomeResponse {
  const allProductSourcesUnavailable =
    sources.nutrition.status === "unavailable" &&
    sources.activeSession.status === "unavailable" &&
    sources.workoutStartRoutines.status === "unavailable" &&
    sources.training.status === "unavailable";

  if (allProductSourcesUnavailable) {
    throw new MobileHomeUnavailableError();
  }

  return {
    date,
    dayType: buildMobileHomeDayType(sources.nutrition, sources.training),
    profile: mapReadResult(sources.profile, (profile) => ({
      displayName: profile?.display_name?.trim() || null,
    })),
    nutrition: mapReadResult(sources.nutrition, ({ dayLog, mealCount, missingMeals, context }) => ({
      calories: dayLog.total_calories_consumed ?? 0,
      calorieTarget: context.targets.calories,
      proteinG: dayLog.total_protein_g ?? 0,
      proteinTargetG: context.targets.proteinG,
      mealCount,
      waterL: context.consumption.waterL,
      waterTargetL: context.targets.waterL,
      energyBalanceKcal: context.metrics.energyBalanceKcal,
      missingMeals: {
        calories: missingMeals.calories,
        proteinG: missingMeals.proteinG,
      },
    })),
    training: {
      activeSession: mapReadResult(sources.activeSession, (session) =>
        session
          ? {
              id: session.id,
              name: session.name,
              logDate: session.logDate,
              startedAt: session.startedAt,
              exercisesCompleted: session.exercisesCompleted,
              totalExercises: session.totalExercises,
              completedSets: session.completedSets,
              totalSets: session.totalSets,
              progressPercent: session.progressPercent,
            }
          : null,
      ),
      workoutStartRoutines: mapReadResult(
        sources.workoutStartRoutines,
        (routines) =>
          routines.map((routine) => ({
            id: routine.id,
            name: routine.name,
            color: routine.color,
            exerciseCount: routine.exerciseCount,
            setCount: routine.setCount,
          })),
      ),
      week: mapReadResult(sources.training, ({ currentWeek, todaySessions, muscleLastDates }) => ({
        summary: {
          weekStart: currentWeek.weekStart,
          weekEnd: currentWeek.weekEnd,
          sessions: currentWeek.sessions,
          sets: currentWeek.sets,
          minutes: currentWeek.minutes,
          routines: currentWeek.routines,
          muscleGroups: currentWeek.muscleGroups,
          trainingDays: currentWeek.trainingDays,
        },
        todaySessions: todaySessions.map((session) => ({
          id: session.id,
          name: session.routineName,
          startedAt: session.startedAt,
          endedAt: session.endedAt,
          durationMilliseconds: session.durationMilliseconds,
          exercisesCompleted: session.exercisesCompleted,
          completedSets: session.completedSets,
          status: "completed" as const,
        })),
        muscleLastDates,
      })),
    },
  };
}

export type MobileHomeHandlerResult =
  | { status: 200; body: MobileHomeResponse }
  | { status: 400 | 401 | 503; body: MobileApiErrorResponse };

export async function handleMobileHomeRequest<TContext>(
  authorization: string | null,
  dependencies: {
    authenticate: (accessToken: string) => Promise<TContext>;
    read: (context: TContext) => Promise<MobileHomeResponse>;
  },
): Promise<MobileHomeHandlerResult> {
  return handleMobileAuthenticatedRequest(authorization, dependencies);
}
