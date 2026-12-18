import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getInProgressSessionForUser: vi.fn(),
  listExerciseRoutineMemberships: vi.fn(),
  listExercises: vi.fn(),
  listRoutineOverviews: vi.fn(),
  listRoutines: vi.fn(),
  listTrainingDaysInMonth: vi.fn(),
  updateExercise: vi.fn(),
  updateRoutine: vi.fn(),
  getInitialPlanStatus: vi.fn(),
  importInitialTrainingPlan: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("../phase2/training", () => {
  class TrainingResourceNotFoundError extends Error {}
  return { ...mocks, TrainingResourceNotFoundError };
});
vi.mock("../phase2/training-robust", () => ({
  getInitialPlanStatus: mocks.getInitialPlanStatus,
  importInitialTrainingPlan: mocks.importInitialTrainingPlan,
}));

import { handleMobileMutationRequest, MobileApiConflictError, MobileApiValidationError } from "./auth";
import {
  catalogLinkConflict,
  mapCatalogLinkRows,
  parseCatalogLinkClear,
  parseCatalogLinkSet,
  parseCatalogLinkState,
  parseCatalogLinkTarget,
  wantsCatalogLinks,
} from "./exercise-catalog-links";
import type { MobileSupabaseAuthenticatedContext } from "./supabase";
import { parseMobileTrainingExerciseCreate } from "./training";
import {
  clearMobileTrainingExerciseCatalogLink,
  createMobileTrainingExercise,
  readMobileTrainingExercises,
  setMobileTrainingExerciseCatalogLink,
} from "./training-server";

const requestPerformance = {} as never;
const exerciseId = "22222222-2222-4222-8222-222222222222";
const otherId = "33333333-3333-4333-8333-333333333333";
const exerciseRow = {
  id: exerciseId, user_id: "user-1", source_key: null, nombre: "Press", grupo_muscular: "pecho",
  muscle_group_label: null, implement: "Barra", weight_mode: null, series_sugeridas: null, reps_sugeridas: null,
  peso_sugerido: null, rir_sugerido: null, descanso_min_sugerido_segundos: null, descanso_max_sugerido_segundos: null,
  notes: null, is_active: true, created_at: "2026-09-20T12:00:00.000Z", updated_at: "2026-09-20T12:00:00.000Z",
};
const linkRow = { exercise_id: exerciseId, catalog_ref: "ol:press-banca-barra", catalog_version: 3, link_version: 2,
  linked_at: "2026-12-18T10:00:00.123456+00:00" };
const link = { exerciseId, catalogRef: "ol:press-banca-barra", catalogVersion: 3, linkVersion: 2, linkedAt: "2026-12-18T10:00:00.123Z" };

type Query = { select: ReturnType<typeof vi.fn>; not: ReturnType<typeof vi.fn>; order: ReturnType<typeof vi.fn> };
function linksTable(result: { data: unknown; error: unknown; count: number | null }) {
  const query = {} as Query;
  query.select = vi.fn(() => query);
  query.not = vi.fn(() => query);
  query.order = vi.fn(() => Promise.resolve(result));
  return { from: vi.fn(() => query), query };
}
function context(supabase: Record<string, unknown> = {}) {
  return { userId: "user-1", supabase: { rpc: vi.fn(), from: vi.fn(), ...supabase }, repository: {} } as unknown as MobileSupabaseAuthenticatedContext;
}
const createBody = (extra: Record<string, unknown> = {}) => ({
  exercise: { name: "Press de banca con barra", muscleGroup: "pecho", muscleGroupLabel: null, implement: "Barra", weightMode: null,
    suggestedSets: null, suggestedReps: null, suggestedWeight: null, suggestedRir: null,
    suggestedRestMinSeconds: null, suggestedRestMaxSeconds: null, notes: null },
  routineIds: [], idempotencyKey: "create-1", ...extra,
});

describe("F4.1 parsers del vínculo", () => {
  it("acepta solo referencias propias ol:<slug> y versiones enteras positivas", () => {
    expect(parseCatalogLinkTarget({ catalogRef: "ol:press-banca-barra", catalogVersion: 3 }))
      .toEqual({ catalogRef: "ol:press-banca-barra", catalogVersion: 3 });
    for (const catalogRef of ["press", "OL:press", "ol:", "ol:-press", `ol:${"a".repeat(81)}`, "ol:press_banca", 7]) {
      expect(() => parseCatalogLinkTarget({ catalogRef, catalogVersion: 1 })).toThrow(MobileApiValidationError);
    }
    for (const catalogVersion of [0, -1, 1.5, "3", null, 2_147_483_648]) {
      expect(() => parseCatalogLinkTarget({ catalogRef: "ol:x", catalogVersion })).toThrow(MobileApiValidationError);
    }
    expect(() => parseCatalogLinkTarget({ catalogRef: "ol:x", catalogVersion: 1, userId: "u" })).toThrow(MobileApiValidationError);
  });

  it("exige expectedLinkVersion explícito (número o null) en PUT y DELETE", () => {
    expect(parseCatalogLinkSet({ catalogRef: "ol:x", catalogVersion: 1, expectedLinkVersion: null }).expectedLinkVersion).toBeNull();
    expect(parseCatalogLinkSet({ catalogRef: "ol:x", catalogVersion: 1, expectedLinkVersion: 4 }).expectedLinkVersion).toBe(4);
    expect(() => parseCatalogLinkSet({ catalogRef: "ol:x", catalogVersion: 1 })).toThrow(MobileApiValidationError);
    expect(parseCatalogLinkClear({ expectedLinkVersion: 2 })).toEqual({ expectedLinkVersion: 2 });
    expect(() => parseCatalogLinkClear({})).toThrow(MobileApiValidationError);
    expect(() => parseCatalogLinkClear({ expectedLinkVersion: 0 })).toThrow(MobileApiValidationError);
  });

  it("activa la lectura solo con catalogLinks=1", () => {
    expect(wantsCatalogLinks(new URLSearchParams("catalogLinks=1"))).toBe(true);
    for (const query of ["", "catalogLinks=true", "catalogLinks=0", "catalogLinks="]) {
      expect(wantsCatalogLinks(new URLSearchParams(query))).toBe(false);
    }
  });

  it("POST sin catalogLink sigue igual; con catalogLink valida la referencia y el largo de la clave", () => {
    expect(parseMobileTrainingExerciseCreate(createBody())).not.toHaveProperty("catalogLink");
    expect(parseMobileTrainingExerciseCreate(createBody({ catalogLink: { catalogRef: "ol:x", catalogVersion: 2 } })).catalogLink)
      .toEqual({ catalogRef: "ol:x", catalogVersion: 2 });
    expect(() => parseMobileTrainingExerciseCreate(createBody({ catalogLink: { catalogRef: "x", catalogVersion: 2 } })))
      .toThrow(MobileApiValidationError);
    expect(() => parseMobileTrainingExerciseCreate(createBody({ idempotencyKey: "k".repeat(101), catalogLink: { catalogRef: "ol:x", catalogVersion: 2 } })))
      .toThrow(MobileApiValidationError);
    expect(parseMobileTrainingExerciseCreate(createBody({ idempotencyKey: "k".repeat(128) })).idempotencyKey).toHaveLength(128);
  });

  it("normaliza filas y estados, y rechaza respuestas mal formadas", () => {
    expect(mapCatalogLinkRows([linkRow])).toEqual({ links: [link] });
    expect(parseCatalogLinkState({ link: null, linkVersion: null })).toEqual({ link: null, linkVersion: null });
    expect(() => parseCatalogLinkState({ link: { ...link, catalogRef: "bad" }, linkVersion: 2 })).toThrow();
    expect(() => mapCatalogLinkRows([{ ...linkRow, linked_at: "nope" }])).toThrow();
  });

  it("traduce los conflictos PT409 y deja el resto a la traducción común", () => {
    const changed = catalogLinkConflict({ code: "PT409", message: "CATALOG_LINK_CHANGED",
      details: JSON.stringify({ link: { ...link, linkedAt: "2026-12-18T10:00:00.123Z" }, linkVersion: 2 }) });
    expect(changed).toBeInstanceOf(MobileApiConflictError);
    expect(changed).toMatchObject({ code: "CATALOG_LINK_CHANGED", details: { current: { link, linkVersion: 2 } } });
    expect(catalogLinkConflict({ code: "PT409", message: "CATALOG_LINK_CHANGED", details: "{bad" })?.details).toBeUndefined();
    expect(catalogLinkConflict({ code: "PT409", message: "EXERCISE_ARCHIVED" })?.code).toBe("EXERCISE_ARCHIVED");
    expect(catalogLinkConflict({ code: "PT409", message: "EXERCISE_NAME_TAKEN", details: JSON.stringify({ existingExerciseId: otherId }) })?.details)
      .toEqual({ existingExerciseId: otherId });
    expect(catalogLinkConflict({ code: "P0002", message: "TRAINING_EXERCISE_NOT_FOUND" })).toBeUndefined();
    expect(catalogLinkConflict({ code: "PT409", message: "ROUTINE_LIST_CHANGED" })).toBeUndefined();
  });
});

describe("F4.1 adaptadores de servidor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listExercises.mockResolvedValue([exerciseRow]);
    mocks.listRoutines.mockResolvedValue([]);
    mocks.listExerciseRoutineMemberships.mockResolvedValue(new Map());
  });

  it("clientes viejos: sin opt-in la respuesta es idéntica a la de hoy y no lee la tabla", async () => {
    const table = linksTable({ data: [linkRow], error: null, count: 1 });
    const before = await readMobileTrainingExercises(context(), requestPerformance);
    const withoutOptIn = await readMobileTrainingExercises(context({ from: table.from }), requestPerformance, { catalogLinks: false });
    expect(withoutOptIn).toEqual(before);
    expect(Object.keys(withoutOptIn)).toEqual(["catalog"]);
    expect(table.from).not.toHaveBeenCalled();
  });

  it("con opt-in agrega catalogLinks como clave hermana, solo con vínculos vigentes", async () => {
    const table = linksTable({ data: [linkRow], error: null, count: 1 });
    const result = await readMobileTrainingExercises(context({ from: table.from }), requestPerformance, { catalogLinks: true });
    expect(result).toMatchObject({ catalog: { status: "ok" }, catalogLinks: { status: "ok", data: { links: [link] } } });
    expect(table.from).toHaveBeenCalledWith("exercise_catalog_links");
    expect(table.query.not).toHaveBeenCalledWith("catalog_ref", "is", null);
  });

  it("vacío ≠ no disponible: sin vínculos es ok con lista vacía; un error o una lista truncada es unavailable", async () => {
    const empty = linksTable({ data: [], error: null, count: 0 });
    expect((await readMobileTrainingExercises(context({ from: empty.from }), requestPerformance, { catalogLinks: true })).catalogLinks)
      .toEqual({ status: "ok", data: { links: [] } });
    const failed = linksTable({ data: null, error: new Error("down"), count: null });
    const failedResult = await readMobileTrainingExercises(context({ from: failed.from }), requestPerformance, { catalogLinks: true });
    expect(failedResult.catalogLinks).toEqual({ status: "unavailable" });
    expect(failedResult.catalog.status).toBe("ok");
    const truncated = linksTable({ data: [linkRow], error: null, count: 2 });
    expect((await readMobileTrainingExercises(context({ from: truncated.from }), requestPerformance, { catalogLinks: true })).catalogLinks)
      .toEqual({ status: "unavailable" });
  });

  it("POST sin catalogLink llama a la RPC actual con los mismos argumentos de siempre", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ response_status: 201, response_body: { exercise: { id: exerciseId } }, replayed: false }], error: null });
    await createMobileTrainingExercise(createBody(), context({ rpc }));
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0][0]).toBe("mobile_create_training_exercise");
    expect(Object.keys(rpc.mock.calls[0][1])).toEqual(["p_idempotency_key", "p_exercise", "p_routine_ids"]);
  });

  it("POST con catalogLink usa la RPC atómica y traduce el nombre ocupado a 409 con el existente", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ response_status: 201,
      response_body: { exercise: { id: exerciseId }, catalogLink: link }, replayed: false }], error: null });
    const body = createBody({ catalogLink: { catalogRef: "ol:press-banca-barra", catalogVersion: 3 } });
    expect(await createMobileTrainingExercise(body, context({ rpc }))).toMatchObject({ catalogLink: link });
    expect(rpc).toHaveBeenCalledWith("mobile_create_training_exercise_linked", expect.objectContaining({
      p_catalog_link: { catalogRef: "ol:press-banca-barra", catalogVersion: 3 } }));
    const taken = vi.fn().mockResolvedValue({ data: null, error: { code: "PT409", message: "EXERCISE_NAME_TAKEN",
      details: JSON.stringify({ existingExerciseId: otherId }) } });
    const result = await handleMobileMutationRequest("Bearer token", {
      authenticate: async () => context({ rpc: taken }), mutate: (auth) => createMobileTrainingExercise(body, auth) });
    expect(result).toEqual({ status: 409, body: { error: "EXERCISE_NAME_TAKEN", message: "Ya tenés un ejercicio con ese nombre.", existingExerciseId: otherId } });
  });

  it("el nombre ocupado sin catalogLink conserva la respuesta 400 de hoy", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: "23505", message: "Ya existe un ejercicio con ese nombre." } });
    const result = await handleMobileMutationRequest("Bearer token", {
      authenticate: async () => context({ rpc }), mutate: (auth) => createMobileTrainingExercise(createBody(), auth) });
    expect(result).toEqual({ status: 400, body: { error: "VALIDATION_ERROR", message: "Ya existe un ejercicio con ese nombre." } });
  });

  it("PUT y DELETE: estado validado, 409 con el estado actual, 404 uniforme y sin userId del cliente", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { link, linkVersion: 2 }, error: null });
    expect(await setMobileTrainingExerciseCatalogLink(exerciseId,
      { catalogRef: "ol:press-banca-barra", catalogVersion: 3, expectedLinkVersion: 1 }, context({ rpc }))).toEqual({ link, linkVersion: 2 });
    expect(rpc).toHaveBeenCalledWith("mobile_set_training_exercise_catalog_link",
      { p_exercise_id: exerciseId, p_catalog_ref: "ol:press-banca-barra", p_catalog_version: 3, p_expected_link_version: 1 });

    const conflict = vi.fn().mockResolvedValue({ data: null, error: { code: "PT409", message: "CATALOG_LINK_CHANGED",
      details: JSON.stringify({ link: null, linkVersion: 3 }) } });
    expect(await handleMobileMutationRequest("Bearer token", { authenticate: async () => context({ rpc: conflict }),
      mutate: (auth) => clearMobileTrainingExerciseCatalogLink(exerciseId, { expectedLinkVersion: 2 }, auth) }))
      .toEqual({ status: 409, body: { error: "CATALOG_LINK_CHANGED", message: "El vínculo cambió en otro lugar. Revisalo antes de cambiarlo.",
        current: { link: null, linkVersion: 3 } } });

    const missing = vi.fn().mockResolvedValue({ data: null, error: { code: "P0002", message: "TRAINING_EXERCISE_NOT_FOUND" } });
    expect((await handleMobileMutationRequest("Bearer token", { authenticate: async () => context({ rpc: missing }),
      mutate: (auth) => clearMobileTrainingExerciseCatalogLink(exerciseId, { expectedLinkVersion: 2 }, auth) })).status).toBe(404);

    expect((await handleMobileMutationRequest("Bearer token", { authenticate: async () => context({ rpc }),
      mutate: (auth) => setMobileTrainingExerciseCatalogLink(exerciseId,
        { catalogRef: "ol:x", catalogVersion: 1, expectedLinkVersion: null, userId: "other" }, auth) })).status).toBe(400);
    expect((await handleMobileMutationRequest(null, { authenticate: async () => context({ rpc }),
      mutate: (auth) => setMobileTrainingExerciseCatalogLink(exerciseId, {}, auth) })).status).toBe(401);
  });

  it("una respuesta de la base mal formada no se reenvía al cliente (503)", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { link: { exerciseId: "x" }, linkVersion: 1 }, error: null });
    expect((await handleMobileMutationRequest("Bearer token", { authenticate: async () => context({ rpc }),
      mutate: (auth) => setMobileTrainingExerciseCatalogLink(exerciseId,
        { catalogRef: "ol:x", catalogVersion: 1, expectedLinkVersion: null }, auth) })).status).toBe(503);
  });
});
