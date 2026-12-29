import "server-only";

import type { RequestPerformanceContext } from "../request-performance";
import { resilientRead, type ReadResult } from "../resilient-read";
import type { AuthenticatedRequestContext } from "../supabase/server";
import {
  getInProgressSessionForUser,
  listExerciseRoutineMemberships,
  listExercises,
  listRoutines,
  listTrainingDaysInMonth,
  TrainingResourceNotFoundError,
  updateExercise,
  updateRoutine,
} from "../phase2/training";
import {
  getInitialPlanStatus,
  importInitialTrainingPlan,
} from "../phase2/training-robust";
import type { ExerciseRoutineMembership } from "../phase2/exercise-insights";
import {
  MobileApiConflictError,
  MobileApiNotFoundError,
  MobileApiValidationError,
} from "./auth";
import type {
  MobileTrainingRepsRange,
  MobileTrainingExercisesResponse,
  MobileTrainingExercisesWithFavoritesResponse,
  MobileTrainingExercisesWithLinksResponse,
  MobileTrainingExerciseMutationResponse,
  MobileTrainingExerciseStatusResponse,
  MobileTrainingInitialPlanResponse,
  MobileTrainingRoutineCreateResponse,
  MobileTrainingRoutineDuplicateResponse,
  MobileTrainingRoutineOrderResponse,
  MobileTrainingRoutineDetailResponse,
  MobileTrainingRoutineIdentityResponse,
  MobileTrainingRoutineStatusResponse,
  MobileTrainingSessionStartResponse,
} from "./contracts";
import {
  mapFavoriteRows,
  parseFavoriteState,
  parseFavoriteTarget,
  type MobileTrainingFavoritesDto,
  type MobileTrainingFavoriteStateDto,
} from "./exercise-favorites";
import {
  catalogLinkConflict,
  mapCatalogLinkRows,
  parseCatalogLinkClear,
  parseCatalogLinkSet,
  parseCatalogLinkState,
  type MobileTrainingCatalogLinksDto,
  type MobileTrainingCatalogLinkStateDto,
} from "./exercise-catalog-links";
import type { MobileSupabaseAuthenticatedContext } from "./supabase";
import {
  buildMobileTrainingExercisesResponse,
  buildMobileTrainingResponse,
  parseMobileTrainingExerciseCreate,
  parseMobileTrainingExercisePatch,
  parseMobileTrainingId,
  parseMobileTrainingRoutineCreate,
  parseMobileTrainingRoutineDuplicate,
  parseMobileTrainingRoutineDuplicateResponse,
  parseMobileTrainingRoutineOrder,
  parseMobileTrainingRoutineOrderResponse,
  parseMobileTrainingRoutinesSnapshot,
  parseMobileTrainingRoutineDetailResponse,
  parseMobileTrainingRoutineIdentity,
  parseMobileTrainingRoutineIdentityResponse,
  parseMobileTrainingRoutineStatus,
  parseMobileTrainingRoutineTemplate,
  parseMobileTrainingSessionStart,
  parseMobileTrainingSessionStartResponse,
} from "./training";

type RpcError = { code?: string; message?: string };
type IdempotentRpcRow = {
  response_status: number;
  response_body: unknown;
  replayed: boolean;
};

function authenticatedContext(
  context: MobileSupabaseAuthenticatedContext,
  requestPerformance: RequestPerformanceContext,
): AuthenticatedRequestContext {
  return {
    supabase: context.supabase,
    userId: context.userId,
    requestPerformance,
  };
}

function errorRecord(value: unknown): RpcError {
  if (typeof value !== "object" || value === null) return {};
  const record = value as Record<string, unknown>;
  return {
    code: typeof record.code === "string" ? record.code : undefined,
    message: typeof record.message === "string" ? record.message : undefined,
  };
}

function causeOf(value: unknown): unknown {
  return value instanceof Error ? value.cause : undefined;
}

function throwTrainingMutationError(
  value: unknown,
  duplicateMessage?: string,
): never {
  if (value instanceof MobileApiValidationError) throw value;
  if (value instanceof MobileApiNotFoundError) throw value;
  if (value instanceof TrainingResourceNotFoundError) {
    throw new MobileApiNotFoundError(value.message);
  }

  const direct = errorRecord(value);
  const caused = errorRecord(causeOf(value));
  const code = direct.code ?? caused.code;
  const message = direct.message ?? caused.message ?? "";
  if (
    code === "P0002"
    && (message.includes("TRAINING_EXERCISE_NOT_FOUND")
      || message.includes("TRAINING_ROUTINE_NOT_FOUND")
      || message.includes("TRAINING_ROUTINE_EXERCISE_NOT_FOUND"))
  ) {
    throw new MobileApiNotFoundError(
      message.includes("ROUTINE_EXERCISE")
        ? "Ejercicio de rutina no encontrado."
        : message.includes("ROUTINE")
        ? "Rutina no encontrada."
        : "Ejercicio no encontrado.",
    );
  }
  if (message.includes("IDEMPOTENCY_KEY_REUSED")) {
    throw new MobileApiConflictError(
      "La clave de idempotencia ya fue usada con otros datos.",
    );
  }
  // Accept the old code during rollout; permanent list CAS conflicts must not
  // enter PostgREST/hasql's serialization-failure transaction retry loop.
  if ((code === "PT409" || code === "40001") && message.includes("ROUTINE_LIST_CHANGED")) {
    throw new MobileApiConflictError(
      "La lista cambió en otro dispositivo. Recargá antes de guardar.",
      "ROUTINE_LIST_CHANGED",
    );
  }
  if (code === "40001" && message.includes("ROUTINE_TEMPLATE_CHANGED")) {
    throw new MobileApiConflictError(
      "La plantilla cambió en otro dispositivo. Recargá antes de guardar.",
      "ROUTINE_TEMPLATE_CHANGED",
    );
  }
  if (code === "40001" && message.includes("EXERCISE_CHANGED")) {
    throw new MobileApiConflictError("El ejercicio cambió en otro lugar. Recargá antes de editarlo.", "EXERCISE_CHANGED");
  }
  if (code === "40001" && message.includes("ROUTINE_CHANGED")) {
    throw new MobileApiConflictError(
      "La rutina cambió en otro dispositivo. Recargá antes de guardar.",
      "ROUTINE_CHANGED",
    );
  }
  if (code === "23505") {
    throw new MobileApiValidationError(
      duplicateMessage ?? "Ya existe un recurso con ese nombre.",
    );
  }
  if (
    message.includes("TRAINING_ROUTINE_TEMPLATE_CORRUPT") ||
    message.includes("TRAINING_SESSION_START_FAILED")
  ) {
    throw value;
  }
  if (
    code === "22P02" ||
    code === "22023" ||
    code === "23514" ||
    code === "P0001"
  ) {
    throw new MobileApiValidationError(
      message.replace(/^.*?:\s*/, "") || "Los datos no son válidos.",
    );
  }
  throw value;
}

function parseDatabaseResponse<T>(parser: (value: unknown) => T, value: unknown): T {
  try {
    return parser(value);
  } catch (error) {
    throw new Error("Invalid Mobile Training database response", { cause: error });
  }
}

function parseIdempotentRpcRow(value: unknown): IdempotentRpcRow {
  const row = Array.isArray(value) ? value[0] : value;
  if (typeof row !== "object" || row === null || Array.isArray(row)) {
    throw new Error("Invalid idempotent RPC response");
  }
  const record = row as Record<string, unknown>;
  if (
    typeof record.response_status !== "number" ||
    typeof record.response_body !== "object" ||
    record.response_body === null ||
    typeof record.replayed !== "boolean"
  ) {
    throw new Error("Invalid idempotent RPC response");
  }
  return {
    response_status: record.response_status,
    response_body: record.response_body,
    replayed: record.replayed,
  };
}

function objectBody(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Invalid training mutation response");
  }
  return value as Record<string, unknown>;
}

export async function readMobileTraining(
  month: `${number}-${number}`,
  context: MobileSupabaseAuthenticatedContext,
  requestPerformance: RequestPerformanceContext,
) {
  const auth = authenticatedContext(context, requestPerformance);
  const performanceBase = {
    route: "/api/mobile/v1/training",
    layer: "database" as const,
    ...requestPerformance,
  };
  const [activeSession, calendar] = await Promise.all([
    resilientRead(
      { ...performanceBase, operation: "mobile.training.active-session" },
      () => getInProgressSessionForUser(auth),
    ),
    resilientRead(
      { ...performanceBase, operation: "mobile.training.calendar" },
      () => listTrainingDaysInMonth({ month }, auth),
    ),
  ]);
  return buildMobileTrainingResponse(month, { activeSession, calendar });
}

export async function readMobileTrainingRoutines(
  context: MobileSupabaseAuthenticatedContext,
  requestPerformance: RequestPerformanceContext,
) {
  const auth = authenticatedContext(context, requestPerformance);
  const performanceBase = {
    route: "/api/mobile/v1/training/routines",
    layer: "database" as const,
    ...requestPerformance,
  };
  const [snapshot, initialPlan] = await Promise.all([
    resilientRead(
      { ...performanceBase, operation: "mobile.training.routines.snapshot" },
      async () => {
        const { data, error } = await context.supabase.rpc("mobile_training_routines_snapshot");
        if (error) throw error;
        return parseDatabaseResponse(parseMobileTrainingRoutinesSnapshot, data);
      },
    ),
    resilientRead(
      { ...performanceBase, operation: "mobile.training.initial-plan.status" },
      () => getInitialPlanStatus(auth),
    ),
  ]);
  return {
    routines: snapshot.status === "ok"
      ? { status: "ok" as const, data: snapshot.data.routines }
      : { status: "unavailable" as const },
    listVersion: snapshot.status === "ok"
      ? { status: "ok" as const, data: snapshot.data.listVersion }
      : { status: "unavailable" as const },
    initialPlan,
  };
}

export async function readMobileTrainingExercises(
  context: MobileSupabaseAuthenticatedContext,
  requestPerformance: RequestPerformanceContext,
  options: { catalogLinks?: boolean; favorites?: boolean } = {},
): Promise<MobileTrainingExercisesResponse
  & Partial<Pick<MobileTrainingExercisesWithLinksResponse, "catalogLinks">>
  & Partial<Pick<MobileTrainingExercisesWithFavoritesResponse, "favorites">>> {
  const auth = authenticatedContext(context, requestPerformance);
  const performanceBase = {
    route: "/api/mobile/v1/training/exercises",
    layer: "database" as const,
    ...requestPerformance,
  };
  const [exercises, routines] = await Promise.all([
    resilientRead(
      { ...performanceBase, operation: "mobile.training.exercises.list" },
      () => listExercises({ includeArchived: true }, auth),
    ),
    resilientRead(
      { ...performanceBase, operation: "mobile.training.exercises.routines" },
      () => listRoutines({ includeArchived: false }, auth),
    ),
  ]);

  let memberships: ReadResult<Map<string, ExerciseRoutineMembership[]>>;
  if (routines.status === "ok") {
    memberships = await resilientRead(
      { ...performanceBase, operation: "mobile.training.exercises.memberships" },
      () => listExerciseRoutineMemberships(routines.data.map((routine) => routine.id), auth),
    );
  } else {
    memberships = { status: "unavailable" };
  }

  const response = buildMobileTrainingExercisesResponse({ exercises, routines, memberships });
  if (!options.catalogLinks && !options.favorites) return response;
  // F4.1 y F4.2b: claves hermanas, cada una con su propio estado. Si fallan, la biblioteca personal se muestra igual.
  const [catalogLinks, favorites] = await Promise.all([
    options.catalogLinks ? resilientRead(
      { ...performanceBase, operation: "mobile.training.exercises.catalog-links" },
      () => readCatalogLinks(context),
    ) : undefined,
    options.favorites ? resilientRead(
      { ...performanceBase, operation: "mobile.training.exercises.favorites" },
      () => readFavorites(context),
    ) : undefined,
  ]);
  return { ...response, ...(catalogLinks ? { catalogLinks } : {}), ...(favorites ? { favorites } : {}) };
}

async function readFavorites(context: MobileSupabaseAuthenticatedContext): Promise<MobileTrainingFavoritesDto> {
  // Igual que los vínculos: RLS deja ver solo lo propio y una lista truncada es «no disponible», no «sin favoritos».
  const { data, error, count } = await context.supabase
    .from("exercise_favorites")
    .select("target_kind,exercise_id,catalog_ref", { count: "exact" })
    .order("created_at")
    .order("id");
  if (error) throw error;
  if (!Array.isArray(data) || count === null || count !== data.length) {
    throw new Error("Incomplete favorites read");
  }
  return mapFavoriteRows(data);
}

async function readCatalogLinks(context: MobileSupabaseAuthenticatedContext): Promise<MobileTrainingCatalogLinksDto> {
  // RLS deja ver solo las filas propias. El recuento exacto detecta un corte por el límite de filas de
  // PostgREST: una lista truncada no es «sin vínculos», es no disponible.
  const { data, error, count } = await context.supabase
    .from("exercise_catalog_links")
    .select("exercise_id,catalog_ref,catalog_version,link_version,linked_at", { count: "exact" })
    .not("catalog_ref", "is", null)
    .order("exercise_id");
  if (error) throw error;
  if (!Array.isArray(data) || count === null || count !== data.length) {
    throw new Error("Incomplete catalog links read");
  }
  return mapCatalogLinkRows(data);
}

export async function createMobileTrainingRoutine(
  payload: unknown,
  context: MobileSupabaseAuthenticatedContext,
): Promise<MobileTrainingRoutineCreateResponse> {
  const input = parseMobileTrainingRoutineCreate(payload);
  const { data, error } = await context.supabase.rpc(
    "mobile_create_training_routine",
    {
      p_idempotency_key: input.idempotencyKey,
      p_name: input.name,
      p_color: input.color,
    },
  );
  if (error) throwTrainingMutationError(error, "Ya existe una rutina con ese nombre.");
  const result = parseIdempotentRpcRow(data);
  if (result.response_status !== 201) {
    throw new Error("Invalid routine create status");
  }
  const body = objectBody(result.response_body);
  if (typeof body.routine !== "object" || body.routine === null) {
    throw new Error("Invalid routine create body");
  }
  return result.response_body as MobileTrainingRoutineCreateResponse;
}

export async function duplicateMobileTrainingRoutine(
  routineId: unknown, payload: unknown, context: MobileSupabaseAuthenticatedContext,
): Promise<MobileTrainingRoutineDuplicateResponse> {
  const id = parseMobileTrainingId(routineId, "La rutina");
  const input = parseMobileTrainingRoutineDuplicate(payload);
  const { data, error } = await context.supabase.rpc("mobile_duplicate_training_routine", {
    p_routine_id: id, p_name: input.name, p_color: input.color, p_idempotency_key: input.idempotencyKey,
    p_expected_updated_at: input.expectedUpdatedAt, p_expected_template_version: input.expectedTemplateVersion,
  });
  if (error) throwTrainingMutationError(error, "Ya existe una rutina con ese nombre.");
  const result = parseIdempotentRpcRow(data);
  if (result.response_status !== 201) throw new Error("Invalid duplicate routine response status");
  return parseDatabaseResponse(parseMobileTrainingRoutineDuplicateResponse, result.response_body);
}

export async function reorderMobileTrainingRoutines(
  payload: unknown, context: MobileSupabaseAuthenticatedContext,
): Promise<MobileTrainingRoutineOrderResponse> {
  const input = parseMobileTrainingRoutineOrder(payload);
  const { data, error } = await context.supabase.rpc("mobile_reorder_training_routines", {
    p_routine_ids: input.routineIds, p_expected_list_version: input.expectedListVersion, p_idempotency_key: input.idempotencyKey,
  });
  if (error) throwTrainingMutationError(error);
  const result = parseIdempotentRpcRow(data);
  if (result.response_status !== 200) throw new Error("Invalid reorder routine response status");
  const response = parseDatabaseResponse(parseMobileTrainingRoutineOrderResponse, result.response_body);
  if (JSON.stringify(response.routineIds) !== JSON.stringify(input.routineIds) || response.listVersion < input.expectedListVersion) {
    throw new Error("Invalid reorder routine database response");
  }
  return response;
}

/** What only some clients ask for, on top of the detail. */
type RoutineExtras = { setKinds?: boolean; repsRange?: boolean };

export async function readMobileTrainingRoutineDetail(
  id: unknown,
  context: MobileSupabaseAuthenticatedContext,
  setKinds = false,
  repsRange = false,
): Promise<MobileTrainingRoutineDetailResponse> {
  const routineId = parseMobileTrainingId(id, "La rutina");
  const { data, error } = await context.supabase.rpc(
    "mobile_training_routine_detail",
    { p_routine_id: routineId },
  );
  if (error) throwTrainingMutationError(error);
  const detail = parseDatabaseResponse(parseMobileTrainingRoutineDetailResponse, data);
  return withRoutineExtras(detail, context, { setKinds, repsRange });
}

/** #537 · Each routine set's kind. `known` are the kinds the client just sent; see `withRoutineExtras`. */
export async function withRoutineSetKinds(
  detail: MobileTrainingRoutineDetailResponse,
  context: MobileSupabaseAuthenticatedContext,
  known?: ReadonlyMap<string, "work" | "warmup">,
): Promise<MobileTrainingRoutineDetailResponse> {
  return withRoutineExtras(detail, context, { setKinds: true }, known);
}

type RoutineExtrasRow = {
  template_version: unknown;
  routine_exercises: {
    id: string; target_reps_min?: number | null; target_reps_max?: number | null;
    routine_exercise_sets?: { set_number: number; set_kind: unknown }[] | null;
  }[] | null;
};

/**
 * Set kinds (#537, `setKinds=1`) and rep ranges (#994, `repsRange=1`), only for clients that ask for them. The detail
 * function keeps its output (installed parsers validate exact keys), so they are read apart, in one query, together with
 * the template version: a value of another version is never returned (it would be saved back over the right one). The
 * known ones are what the client just sent; when nothing is missing there is nothing to read.
 */
async function withRoutineExtras(
  detail: MobileTrainingRoutineDetailResponse,
  context: MobileSupabaseAuthenticatedContext,
  { setKinds = false, repsRange = false }: RoutineExtras,
  knownKinds?: ReadonlyMap<string, "work" | "warmup">,
  knownRanges?: ReadonlyMap<string, MobileTrainingRepsRange | null>,
): Promise<MobileTrainingRoutineDetailResponse> {
  if (!setKinds && !repsRange) return detail;
  const keyOf = (routineExerciseId: string, setNumber: number) => `${routineExerciseId.toLowerCase()}:${setNumber}`;
  const kinds = new Map<string, unknown>(knownKinds);
  const ranges = new Map<string, MobileTrainingRepsRange | null>(knownRanges);
  const readKinds = setKinds && detail.items.some(item => item.targets.sets.some(set => !kinds.has(keyOf(item.routineExerciseId, set.setNumber))));
  const readRanges = repsRange && detail.items.some(item => !ranges.has(item.routineExerciseId.toLowerCase()));
  if (readKinds || readRanges) {
    const columns = ["id", ...(readRanges ? ["target_reps_min", "target_reps_max"] : []), ...(readKinds ? ["routine_exercise_sets(set_number, set_kind)"] : [])];
    const { data, error } = await context.supabase.from("routines")
      .select(`template_version, routine_exercises(${columns.join(", ")})`)
      .eq("id", detail.routine.id).eq("user_id", context.userId).maybeSingle();
    if (error) throw new Error("Routine set kinds or rep ranges unavailable", { cause: error });
    const row = data as unknown as RoutineExtrasRow | null;
    if (!row || Number(row.template_version) !== detail.routine.templateVersion) throw new Error("Routine set kinds or rep ranges changed during the read");
    for (const relation of row.routine_exercises ?? []) {
      const id = relation.id.toLowerCase();
      if (readRanges && !ranges.has(id)) {
        const { target_reps_min: min, target_reps_max: max } = relation;
        if (typeof min === "number" && typeof max === "number") ranges.set(id, { min, max });
        else if (min === null && max === null) ranges.set(id, null);
      }
      for (const set of relation.routine_exercise_sets ?? []) {
        const key = keyOf(relation.id, set.set_number);
        if (!kinds.has(key)) kinds.set(key, set.set_kind);
      }
    }
  }
  return {
    ...detail,
    items: detail.items.map(item => {
      const range = ranges.get(item.routineExerciseId.toLowerCase());
      if (repsRange && range === undefined) throw new Error("Routine rep range unavailable");
      return { ...item, targets: { ...item.targets, ...(repsRange ? { repsRange: range } : {}), sets: setKinds ? item.targets.sets.map(set => {
        const setKind = kinds.get(keyOf(item.routineExerciseId, set.setNumber));
        if (setKind !== "work" && setKind !== "warmup") throw new Error("Routine set kind unavailable");
        return { ...set, setKind };
      }) : item.targets.sets } };
    }),
  };
}

export async function updateMobileTrainingRoutineIdentity(
  id: unknown,
  payload: unknown,
  context: MobileSupabaseAuthenticatedContext,
): Promise<MobileTrainingRoutineIdentityResponse> {
  const routineId = parseMobileTrainingId(id, "La rutina");
  const input = parseMobileTrainingRoutineIdentity(payload);
  const { data, error } = await context.supabase.rpc(
    "mobile_update_training_routine_identity",
    {
      p_routine_id: routineId,
      p_name: input.name,
      p_color: input.color,
      p_expected_updated_at: input.expectedUpdatedAt,
    },
  );
  if (error) {
    throwTrainingMutationError(error, "Ya existe una rutina con ese nombre.");
  }
  return parseDatabaseResponse(parseMobileTrainingRoutineIdentityResponse, data);
}

export async function replaceMobileTrainingRoutineTemplate(
  id: unknown,
  payload: unknown,
  context: MobileSupabaseAuthenticatedContext,
  setKinds = false,
  repsRange = false,
): Promise<MobileTrainingRoutineDetailResponse> {
  const routineId = parseMobileTrainingId(id, "La rutina");
  const input = parseMobileTrainingRoutineTemplate(payload);
  const { data, error } = await context.supabase.rpc(
    "mobile_replace_training_routine_template",
    {
      p_routine_id: routineId,
      p_expected_template_version: input.expectedTemplateVersion,
      p_items: input.items,
    },
  );
  if (error) throwTrainingMutationError(error);
  const detail = parseDatabaseResponse(parseMobileTrainingRoutineDetailResponse, data);
  if (!setKinds && !repsRange) return detail;
  // The routine was just written with the kinds and ranges that were sent: they answer without another read.
  const sent = new Map<string, "work" | "warmup">();
  const sentRanges = new Map<string, MobileTrainingRepsRange | null>();
  for (const item of input.items) {
    const relation = item.routineExerciseId ?? detail.items.find(row => row.exercise.id.toLowerCase() === item.exerciseId.toLowerCase())?.routineExerciseId;
    if (!relation) continue;
    if (item.targets.repsRange !== undefined) sentRanges.set(relation.toLowerCase(), item.targets.repsRange);
    for (const set of item.targets.sets) if (set.setKind) sent.set(`${relation.toLowerCase()}:${set.setNumber}`, set.setKind);
  }
  return withRoutineExtras(detail, context, { setKinds, repsRange }, sent, sentRanges);
}

export async function startMobileTrainingSession(
  payload: unknown,
  context: MobileSupabaseAuthenticatedContext,
): Promise<{ status: 201 | 409; body: MobileTrainingSessionStartResponse }> {
  const input = parseMobileTrainingSessionStart(payload);
  const { data, error } = await context.supabase.rpc(
    input.templateTargetsOnly ? "mobile_start_training_session_from_template" : "mobile_start_training_session",
    {
      p_idempotency_key: input.idempotencyKey,
      p_routine_id: input.routineId,
    },
  );
  if (error) throwTrainingMutationError(error);
  const result = parseIdempotentRpcRow(data);
  if (result.response_status !== 201 && result.response_status !== 409) {
    throw new Error("Invalid training session start status");
  }
  const body = parseDatabaseResponse(
    parseMobileTrainingSessionStartResponse,
    result.response_body,
  );
  if (
    (result.response_status === 201 && body.status !== "started") ||
    (result.response_status === 409 && body.status !== "active")
  ) {
    throw new Error("Mismatched training session start response");
  }
  return { status: result.response_status, body };
}

export async function setMobileTrainingRoutineStatus(
  id: unknown,
  payload: unknown,
  context: MobileSupabaseAuthenticatedContext,
  requestPerformance: RequestPerformanceContext,
): Promise<MobileTrainingRoutineStatusResponse> {
  const routineId = parseMobileTrainingId(id, "La rutina");
  const input = parseMobileTrainingRoutineStatus(payload);
  try {
    const routine = await updateRoutine(
      { id: routineId, is_active: input.isActive },
      authenticatedContext(context, requestPerformance),
    );
    return {
      routine: {
        id: routine.id,
        isActive: routine.is_active,
        updatedAt: routine.updated_at,
      },
    };
  } catch (error) {
    throwTrainingMutationError(error);
  }
}

export async function importMobileInitialTrainingPlan(
  context: MobileSupabaseAuthenticatedContext,
  requestPerformance: RequestPerformanceContext,
): Promise<MobileTrainingInitialPlanResponse> {
  try {
    return await importInitialTrainingPlan(
      authenticatedContext(context, requestPerformance),
    );
  } catch (error) {
    throwTrainingMutationError(error);
  }
}

export async function createMobileTrainingExercise(
  payload: unknown,
  context: MobileSupabaseAuthenticatedContext,
): Promise<MobileTrainingExerciseMutationResponse> {
  const input = parseMobileTrainingExerciseCreate(payload);
  const { data, error } = input.catalogLink
    ? await context.supabase.rpc("mobile_create_training_exercise_linked", {
      p_idempotency_key: input.idempotencyKey,
      p_exercise: input.publicExercise,
      p_routine_ids: input.routineIds,
      p_catalog_link: input.catalogLink,
    })
    : await context.supabase.rpc(
      "mobile_create_training_exercise",
      {
        p_idempotency_key: input.idempotencyKey,
        p_exercise: input.publicExercise,
        p_routine_ids: input.routineIds,
      },
    );
  if (error) {
    const conflict = input.catalogLink ? catalogLinkConflict(error) : undefined;
    if (conflict) throw conflict;
    throwTrainingMutationError(error, "Ya existe un ejercicio con ese nombre.");
  }
  const result = parseIdempotentRpcRow(data);
  if (result.response_status !== 201) {
    throw new Error("Invalid exercise create status");
  }
  const body = objectBody(result.response_body);
  if (typeof body.exercise !== "object" || body.exercise === null) {
    throw new Error("Invalid exercise create body");
  }
  return result.response_body as MobileTrainingExerciseMutationResponse;
}

export async function setMobileTrainingExerciseCatalogLink(
  id: unknown,
  payload: unknown,
  context: MobileSupabaseAuthenticatedContext,
): Promise<MobileTrainingCatalogLinkStateDto> {
  const exerciseId = parseMobileTrainingId(id, "El ejercicio");
  const input = parseCatalogLinkSet(payload);
  const { data, error } = await context.supabase.rpc("mobile_set_training_exercise_catalog_link", {
    p_exercise_id: exerciseId,
    p_catalog_ref: input.catalogRef,
    p_catalog_version: input.catalogVersion,
    p_expected_link_version: input.expectedLinkVersion,
  });
  if (error) {
    const conflict = catalogLinkConflict(error);
    if (conflict) throw conflict;
    throwTrainingMutationError(error);
  }
  return parseDatabaseResponse(parseCatalogLinkState, data);
}

export async function clearMobileTrainingExerciseCatalogLink(
  id: unknown,
  payload: unknown,
  context: MobileSupabaseAuthenticatedContext,
): Promise<MobileTrainingCatalogLinkStateDto> {
  const exerciseId = parseMobileTrainingId(id, "El ejercicio");
  const input = parseCatalogLinkClear(payload);
  const { data, error } = await context.supabase.rpc("mobile_clear_training_exercise_catalog_link", {
    p_exercise_id: exerciseId,
    p_expected_link_version: input.expectedLinkVersion,
  });
  if (error) {
    const conflict = catalogLinkConflict(error);
    if (conflict) throw conflict;
    throwTrainingMutationError(error);
  }
  return parseDatabaseResponse(parseCatalogLinkState, data);
}

async function writeFavorite(
  rpc: "mobile_mark_training_exercise_favorite" | "mobile_unmark_training_exercise_favorite",
  payload: unknown,
  context: MobileSupabaseAuthenticatedContext,
): Promise<MobileTrainingFavoriteStateDto> {
  const target = parseFavoriteTarget(payload);
  const { data, error } = await context.supabase.rpc(rpc, { p_kind: target.kind, p_id: target.id });
  if (error) throwTrainingMutationError(error);
  return parseDatabaseResponse(parseFavoriteState, data);
}

/** Idempotentes por estado: repetir la misma escritura responde lo mismo. */
export function markMobileTrainingExerciseFavorite(payload: unknown, context: MobileSupabaseAuthenticatedContext) {
  return writeFavorite("mobile_mark_training_exercise_favorite", payload, context);
}

export function unmarkMobileTrainingExerciseFavorite(payload: unknown, context: MobileSupabaseAuthenticatedContext) {
  return writeFavorite("mobile_unmark_training_exercise_favorite", payload, context);
}

export async function patchMobileTrainingExercise(
  id: unknown,
  payload: unknown,
  context: MobileSupabaseAuthenticatedContext,
  requestPerformance: RequestPerformanceContext,
): Promise<MobileTrainingExerciseMutationResponse | MobileTrainingExerciseStatusResponse> {
  const exerciseId = parseMobileTrainingId(id, "El ejercicio");
  const input = parseMobileTrainingExercisePatch(payload);
  const auth = authenticatedContext(context, requestPerformance);
  try {
    if (input.operation === "set_status") {
      const exercise = await updateExercise(
        { id: exerciseId, is_active: input.isActive },
        auth,
      );
      return {
        exercise: {
          id: exercise.id,
          isActive: exercise.is_active,
          updatedAt: exercise.updated_at,
        },
      };
    }

    const { data, error } = await context.supabase.rpc(
      input.operation === "update_identity" ? "mobile_update_training_exercise_identity" : "mobile_update_training_exercise",
      {
        p_exercise_id: exerciseId,
        p_exercise: input.publicExercise,
        ...(input.operation === "update_identity" ? { p_expected_updated_at: input.expectedUpdatedAt } : { p_routine_ids: input.routineIds }),
      },
    );
    if (error) {
      throwTrainingMutationError(
        error,
        "Ya existe un ejercicio con ese nombre.",
      );
    }
    const body = objectBody(data);
    if (typeof body.exercise !== "object" || body.exercise === null) {
      throw new Error("Invalid exercise update body");
    }
    return data as MobileTrainingExerciseMutationResponse;
  } catch (error) {
    throwTrainingMutationError(error, "Ya existe un ejercicio con ese nombre.");
  }
}
