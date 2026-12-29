import type { MobileTrainingCatalogLinkDto, MobileTrainingCatalogLinkStateDto } from "./exercise-catalog-links";
import type { MobileTrainingFavoritesDto } from "./exercise-favorites";

export const MOBILE_DAILY_METRICS_API_PATH =
  "/api/mobile/v1/daily-metrics" as const;
export const MOBILE_HOME_API_PATH = "/api/mobile/v1/home" as const;
export const MOBILE_NUTRITION_TODAY_API_PATH =
  "/api/mobile/v1/nutrition/today" as const;
export const MOBILE_NUTRITION_MEALS_API_PATH =
  "/api/mobile/v1/nutrition/meals" as const;
export const MOBILE_TRAINING_API_PATH = "/api/mobile/v1/training" as const;
export const MOBILE_TRAINING_ROUTINES_API_PATH =
  "/api/mobile/v1/training/routines" as const;
export const MOBILE_TRAINING_INITIAL_PLAN_API_PATH =
  "/api/mobile/v1/training/routines/initial-plan" as const;
export const MOBILE_TRAINING_EXERCISES_API_PATH =
  "/api/mobile/v1/training/exercises" as const;
export const MOBILE_TRAINING_SESSIONS_API_PATH =
  "/api/mobile/v1/training/sessions" as const;

export function mobileNutritionMealApiPath(id: string) {
  return `${MOBILE_NUTRITION_MEALS_API_PATH}/${encodeURIComponent(id)}` as const;
}

export function mobileTrainingRoutineApiPath(id: string) {
  return `${MOBILE_TRAINING_ROUTINES_API_PATH}/${encodeURIComponent(id)}` as const;
}

export function mobileTrainingRoutineIdentityApiPath(id: string) {
  return `${mobileTrainingRoutineApiPath(id)}/identity` as const;
}

export function mobileTrainingRoutineTemplateApiPath(id: string) {
  return `${mobileTrainingRoutineApiPath(id)}/template` as const;
}

export function mobileTrainingExerciseApiPath(id: string) {
  return `${MOBILE_TRAINING_EXERCISES_API_PATH}/${encodeURIComponent(id)}` as const;
}

export type MobileReadResult<T> =
  | { status: "ok"; data: T }
  | { status: "unavailable" };

export type MobileHomeProfileDto = {
  displayName: string | null;
};

export type MobileHomeActiveSessionDto = {
  id: string;
  name: string;
  logDate: string;
  startedAt: string;
  exercisesCompleted: number;
  totalExercises: number;
  completedSets: number;
  totalSets: number;
  progressPercent: number;
};

export type MobileHomeNutritionDto = {
  calories: number;
  calorieTarget: number | null;
  proteinG: number;
  proteinTargetG: number | null;
  mealCount: number;
  waterL: number | null;
  waterTargetL: number | null;
  energyBalanceKcal: number | null;
  // Meals of the day without that value: calories/proteinG are unknown, not 0,
  // when none has one. Additive; installed clients ignore it.
  missingMeals?: { calories: number; proteinG: number };
};

export type MobileHomeWeekDto = {
  weekStart: string;
  weekEnd: string;
  sessions: number;
  sets: number;
  minutes: number;
  // M2 fields are emitted by the current server. Optional typing keeps
  // installed/legacy v1 clients source-compatible with this additive DTO.
  routines?: Record<string, number>;
  muscleGroups?: Record<string, number>;
  trainingDays: string[];
};

export type MobileRoutineColorKey =
  | "violet"
  | "indigo"
  | "blue"
  | "cyan"
  | "green"
  | "yellow"
  | "orange"
  | "rose"
  | "sand"
  | "stone"
  | "slate"
  | "graphite";

export type MobileHomeWorkoutStartRoutineDto = {
  id: string;
  name: string;
  color: MobileRoutineColorKey | null;
  exerciseCount: number;
  setCount: number;
};

export type MobileHomeTodaySessionDto = {
  id: string;
  name: string;
  startedAt: string;
  endedAt: string;
  durationMilliseconds: number | null;
  exercisesCompleted: number;
  completedSets: number;
  status: "completed";
};

/**
 * What is known of the day, only from a declared source. "unknown" is never rest: neither a missing session nor
 * the resolver's gym source "none" says so. No source /home reads declares "planned" or "rest" today, so the
 * server does not send them; the states are reserved for when one does.
 */
export type MobileHomeDayTypeDto = {
  training: { state: "planned" | "done" | "rest" | "unknown"; source: "workout" | "override" | null };
  work: { state: "work" | "off" | "unknown"; source: "schedule" | "override" | null };
};

/** Last date of each main muscle group since `since`, the first day read. A group left out has no record in that time: never 0 days. */
export type MobileHomeMuscleLastDatesDto = {
  since: string;
  groups: Array<{ group: MobileTrainingMuscleGroup; lastDate: string }>;
};

export type MobileHomeResponse = {
  date: string;
  // Emitted by the current server; optional for additive v1 compatibility.
  dayType?: MobileHomeDayTypeDto;
  profile: MobileReadResult<MobileHomeProfileDto>;
  nutrition: MobileReadResult<MobileHomeNutritionDto>;
  training: {
    activeSession: MobileReadResult<MobileHomeActiveSessionDto | null>;
    // Emitted by the current server; optional for additive v1 compatibility.
    workoutStartRoutines?: MobileReadResult<MobileHomeWorkoutStartRoutineDto[]>;
    week: MobileReadResult<{
      summary: MobileHomeWeekDto;
      todaySessions: MobileHomeTodaySessionDto[];
      // Emitted by the current server; optional for additive v1 compatibility.
      muscleLastDates?: MobileHomeMuscleLastDatesDto;
    }>;
  };
};

export type MobileTrainingActiveSessionDto = {
  id: string;
  name: string;
  logDate: string;
};

export type MobileTrainingCalendarDayDto = {
  date: string;
  colors: MobileRoutineColorKey[];
};

export type MobileTrainingResponse = {
  activeSession: MobileReadResult<MobileTrainingActiveSessionDto | null>;
  calendar: MobileReadResult<{
    month: string;
    days: MobileTrainingCalendarDayDto[];
  }>;
};

export type MobileTrainingRoutineDto = {
  id: string;
  name: string;
  color: MobileRoutineColorKey | null;
  order: number;
  isActive: boolean;
  exerciseCount: number;
  setCount: number;
};

export type MobileTrainingRoutinesResponse = {
  // Read with routines in one snapshot; optional for additive v1 compatibility.
  listVersion?: MobileReadResult<number>;
  routines: MobileReadResult<MobileTrainingRoutineDto[]>;
  initialPlan: MobileReadResult<{
    imported: boolean;
    routinesFound: number;
  }>;
};

export type MobileTrainingRoutineCreatePayload = {
  name: string;
  color: MobileRoutineColorKey | null;
  idempotencyKey: string;
};

export type MobileTrainingRoutineCreateResponse = {
  routine: MobileTrainingRoutineDto;
};

export type MobileTrainingRoutineDuplicatePayload = MobileTrainingRoutineCreatePayload & {
  expectedUpdatedAt: string;
  expectedTemplateVersion: number;
};

export type MobileTrainingRoutineDuplicateResponse = MobileTrainingRoutineCreateResponse;

export type MobileTrainingRoutineOrderPayload = {
  routineIds: string[];
  expectedListVersion: number;
  idempotencyKey: string;
};

export type MobileTrainingRoutineOrderResponse = {
  routineIds: string[];
  listVersion: number;
};

export type MobileTrainingRoutineStatusPayload = {
  isActive: boolean;
};

export type MobileTrainingRoutineStatusResponse = {
  routine: {
    id: string;
    isActive: boolean;
    updatedAt: string;
  };
};

export type MobileTrainingAdjustment =
  | "maintain"
  | "increase_weight"
  | "increase_reps"
  | "custom";

export type MobileTrainingRoutineSetDto = {
  setNumber: number;
  targetReps: number | null;
  targetWeightKg: number | null;
  targetRir: number | null;
  notes: string | null;
  /** #537 · Sent by clients that know it; returned only with `setKinds=1` (installed parsers validate exact keys). */
  setKind?: "work" | "warmup";
};

/** #994 · Reference the person chose for the exercise («8–12»). It never replaces nor moves the target of a set. */
export type MobileTrainingRepsRange = { min: number; max: number };

export type MobileTrainingRoutineTargetsDto = {
  nextAdjustment: MobileTrainingAdjustment;
  nextAdjustmentNote: string | null;
  restMinSeconds: number | null;
  restMaxSeconds: number | null;
  notes: string | null;
  /** #994 · Absent when saving keeps the stored range, null clears it. Returned only with `repsRange=1`. */
  repsRange?: MobileTrainingRepsRange | null;
  sets: MobileTrainingRoutineSetDto[];
};

export type MobileTrainingRoutineDetailResponse = {
  routine: {
    id: string;
    name: string;
    color: MobileRoutineColorKey | null;
    isActive: boolean;
    updatedAt: string;
    templateVersion: number;
  };
  items: Array<{
    routineExerciseId: string;
    exerciseOrder: number;
    exercise: {
      id: string;
      name: string;
      muscleGroup: MobileTrainingMuscleGroup | null;
      muscleGroupLabel: string | null;
      implement: string | null;
      weightMode: string | null;
      isActive: boolean;
    };
    updatedAt: string;
    targets: MobileTrainingRoutineTargetsDto;
  }>;
};

export type MobileTrainingRoutineIdentityPayload = {
  name: string;
  color: MobileRoutineColorKey | null;
  expectedUpdatedAt: string;
};

export type MobileTrainingRoutineIdentityResponse = {
  routine: MobileTrainingRoutineDetailResponse["routine"];
};

export type MobileTrainingRoutineTemplatePayload = {
  expectedTemplateVersion: number;
  items: Array<{
    routineExerciseId: string | null;
    exerciseId: string;
    targets: MobileTrainingRoutineTargetsDto;
  }>;
};

export type MobileTrainingSessionDto = {
  id: string;
  routineId: string | null;
  name: string;
  logDate: string;
  startedAt: string;
};

export type MobileTrainingSessionStartPayload = {
  templateTargetsOnly?: true;
  routineId: string | null;
  idempotencyKey: string;
};

export type MobileTrainingSessionStartedResponse = {
  status: "started";
  session: MobileTrainingSessionDto;
};

export type MobileTrainingSessionActiveResponse = {
  status: "active";
  code: "ACTIVE_SESSION_EXISTS";
  session: MobileTrainingSessionDto;
};

export type MobileTrainingSessionConflictResponse = {
  status: "conflict";
  code: "IDEMPOTENCY_KEY_REUSED";
  message: string;
};

export type MobileTrainingSessionStartResponse =
  | MobileTrainingSessionStartedResponse
  | MobileTrainingSessionActiveResponse;

export type MobileTrainingSessionStartHttpResponse =
  | MobileTrainingSessionStartResponse
  | MobileTrainingSessionConflictResponse;

export type MobileTrainingInitialPlanResponse = {
  routines: number;
  exercises: number;
};

export type MobileTrainingMuscleGroup =
  | "pecho"
  | "espalda"
  | "piernas"
  | "hombros"
  | "bíceps"
  | "tríceps"
  | "abdomen"
  | "cardio";

export type MobileTrainingExerciseMutationDto = {
  name: string;
  muscleGroup: MobileTrainingMuscleGroup | null;
  muscleGroupLabel: string | null;
  implement: string | null;
  weightMode: string | null;
  suggestedSets: number | null;
  suggestedReps: number | null;
  suggestedWeight: number | null;
  suggestedRir: number | null;
  suggestedRestMinSeconds: number | null;
  suggestedRestMaxSeconds: number | null;
  notes: string | null;
};

export type MobileTrainingExerciseDto = MobileTrainingExerciseMutationDto & {
  id: string;
  isActive: boolean;
  routineIds: string[];
  updatedAt: string;
};

export type MobileTrainingActiveRoutineDto = {
  id: string;
  name: string;
  color: MobileRoutineColorKey | null;
};

export type MobileTrainingExercisesResponse = {
  catalog: MobileReadResult<{
    exercises: MobileTrainingExerciseDto[];
    routines: MobileTrainingActiveRoutineDto[];
  }>;
};

/** Con `?catalogLinks=1` (F4.1). Sin el parámetro la respuesta no trae esta clave. */
export type MobileTrainingExercisesWithLinksResponse = MobileTrainingExercisesResponse & {
  catalogLinks: MobileReadResult<{ links: MobileTrainingCatalogLinkDto[] }>;
};

/** Con `?favorites=1` (F4.2b). Sin el parámetro la respuesta no trae esta clave. */
export type MobileTrainingExercisesWithFavoritesResponse = MobileTrainingExercisesResponse & {
  favorites: MobileReadResult<MobileTrainingFavoritesDto>;
};

export type MobileTrainingExerciseCreatePayload = {
  exercise: MobileTrainingExerciseMutationDto;
  routineIds: [] | [string];
  idempotencyKey: string;
};

export type MobileTrainingExerciseMutationResponse = {
  exercise: MobileTrainingExerciseDto;
  warning?: string;
  /** Solo al crear con `catalogLink` (F4.1). */
  catalogLink?: MobileTrainingCatalogLinkDto;
};

export type MobileTrainingExerciseUpdatePayload = {
  operation: "update";
  exercise: MobileTrainingExerciseMutationDto;
  routineIds: string[];
};

export type MobileTrainingExerciseStatusPayload = {
  operation: "set_status";
  isActive: boolean;
};

export type MobileTrainingExerciseStatusResponse = {
  exercise: {
    id: string;
    isActive: boolean;
    updatedAt: string;
  };
};

export type MobileNutritionSummaryDto = {
  calories: number;
  calorieTarget: number | null;
  proteinG: number;
  proteinTargetG: number | null;
  carbsG: number;
  fatG: number;
  mealCount: number;
  waterL: number | null;
  waterTargetL: number | null;
  energyBalanceKcal: number | null;
};

export type MobileMealDto = {
  id: string;
  title: string | null;
  description: string | null;
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  consumedAt: string;
  updatedAt: string;
};

export type MobileNutritionTodayResponse = {
  date: string;
  summary: MobileReadResult<MobileNutritionSummaryDto>;
  meals: MobileReadResult<MobileMealDto[]>;
};

export type MobileMealMutationPayload = {
  title: string;
  description: string;
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  idempotencyKey?: string;
};

export type MobileMealMutationResponse = {
  meal: MobileMealDto;
};

export type MobileMealDeleteResponse = {
  deleted: true;
};

export type MobileMetricValueType = "integer" | "decimal" | "duration";

export type MobileDailyMetricDto = {
  id: string;
  key: string | null;
  label: string;
  unit: string | null;
  valueType: MobileMetricValueType;
  value: number;
};

export type MobileDailyMetricsResponse = {
  date: string;
  metrics: MobileDailyMetricDto[];
};

export type MobileApiErrorCode =
  | "UNAUTHORIZED"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "IDEMPOTENCY_KEY_REUSED"
  | "ACTIVE_SESSION_EXISTS"
  | "ROUTINE_LIST_CHANGED"
  | "PROGRESS_VIEW_CHANGED"
  | "PROGRESS_VIEW_LIST_CHANGED"
  | "ROUTINE_CHANGED"
      | "EXERCISE_CHANGED"
  | "ROUTINE_TEMPLATE_CHANGED"
  | "SESSION_EXERCISE_CHANGED"
  | "SESSION_CHANGED"
    | "FEELINGS_CHANGED"
    | "CONFIGURATION_CHANGED"
    | "REPEATED_CONFIGURATION_MISMATCH"
    | "FEELINGS_RECEIPT_VERSION_UNAVAILABLE"
  | "SESSION_CLOSED"
  | "SESSION_EXERCISE_REMOVED"
  | "SESSION_EXERCISE_ALREADY_EXISTS"
  | "NO_COMPLETED_SETS"
  | "SESSION_NOT_COMPLETED"
  | "SESSION_DISCARDED"
  | "SUPPLEMENT_CHANGED"
  | "SUPPLEMENT_DAY_CHANGED"
  | "SUPPLEMENT_EVENT_CHANGED"
  | "SUPPLEMENT_CONTEXT_CHANGED"
  | "SUPPLEMENT_NUTRITION_CHANGED"
  | "SUPPLEMENT_SCHEDULE_DAY_OBSERVED"
  | "SUPPLEMENT_DELETED"
  | "CATALOG_LINK_CHANGED"
  | "EXERCISE_ARCHIVED"
  | "EXERCISE_NAME_TAKEN"
  | "DATA_UNAVAILABLE";

export type MobileApiErrorResponse = {
  error: MobileApiErrorCode;
  message?: string;
  /** CATALOG_LINK_CHANGED (F4.1): estado del vínculo en el servidor. */
  current?: MobileTrainingCatalogLinkStateDto;
  /** EXERCISE_NAME_TAKEN (F4.1): el ejercicio propio que ya tiene ese nombre. */
  existingExerciseId?: string;
};

export type {
  SessionDetailDto, SessionExerciseDto, SessionExercisePayloadDto, SessionExerciseSyncDto,
  SessionSetDto, SessionMetadataDto, QuickSessionHistoryDto, SessionStructuralDto,
  SessionExerciseOrderInput, SessionExerciseOrderDto,
  SessionFinishMetadataDto, SessionFinishInput, SessionFinishedDto, SessionCorrectionSetDto, SessionCorrectionInput,
  SessionCorrectedDto, SessionDiscardedDto, TrainingHistorySessionDto, TrainingHistoryResponse, TrainingDayResponse,
  TrainingWeekdaySessionsResponse,
} from "./training-session";
