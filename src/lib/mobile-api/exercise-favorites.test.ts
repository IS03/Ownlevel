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

import { handleMobileMutationRequest, MobileApiNotFoundError, MobileApiValidationError } from "./auth";
import { mapFavoriteRows, parseFavoriteState, parseFavoriteTarget, wantsFavorites } from "./exercise-favorites";
import type { MobileSupabaseAuthenticatedContext } from "./supabase";
import {
  markMobileTrainingExerciseFavorite,
  readMobileTrainingExercises,
  unmarkMobileTrainingExerciseFavorite,
} from "./training-server";

const requestPerformance = {} as never;
const exerciseId = "22222222-2222-4222-8222-222222222222";
const exerciseRow = {
  id: exerciseId, user_id: "user-1", source_key: null, nombre: "Press", grupo_muscular: "pecho",
  muscle_group_label: null, implement: "Barra", weight_mode: null, series_sugeridas: null, reps_sugeridas: null,
  peso_sugerido: null, rir_sugerido: null, descanso_min_sugerido_segundos: null, descanso_max_sugerido_segundos: null,
  notes: null, is_active: true, created_at: "2026-09-20T12:00:00.000Z", updated_at: "2026-09-20T12:00:00.000Z",
};
const personalRow = { target_kind: "personal", exercise_id: exerciseId, catalog_ref: null };
const catalogRow = { target_kind: "catalog", exercise_id: null, catalog_ref: "ol:press-banca-barra" };

function table(result: { data: unknown; error: unknown; count: number | null }) {
  const query: Record<string, unknown> = {};
  for (const step of ["select", "not", "order"]) query[step] = vi.fn(() => query);
  query.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return vi.fn(() => query);
}
function context(supabase: Record<string, unknown> = {}) {
  return { userId: "user-1", supabase: { rpc: vi.fn(), from: vi.fn(), ...supabase }, repository: {} } as unknown as MobileSupabaseAuthenticatedContext;
}

describe("F4.2b parsers de favoritos", () => {
  it("acepta solo {kind, id} con el formato de su espacio", () => {
    expect(parseFavoriteTarget({ kind: "personal", id: exerciseId.toUpperCase() })).toEqual({ kind: "personal", id: exerciseId });
    expect(parseFavoriteTarget({ kind: "catalog", id: "ol:press" })).toEqual({ kind: "catalog", id: "ol:press" });
    for (const bad of [null, [], "x", {}, { kind: "personal" }, { kind: "personal", id: "ol:press" }, { kind: "catalog", id: exerciseId },
      { kind: "otro", id: exerciseId }, { kind: "catalog", id: "OL:press" }, { kind: "catalog", id: "ol:press", userId: "u" }]) {
      expect(() => parseFavoriteTarget(bad)).toThrow(MobileApiValidationError);
    }
  });

  it("activa la lectura solo con favorites=1", () => {
    expect(wantsFavorites(new URLSearchParams("favorites=1"))).toBe(true);
    for (const query of ["", "favorites=true", "favorites=0", "catalogLinks=1"]) expect(wantsFavorites(new URLSearchParams(query))).toBe(false);
  });

  it("separa los espacios y rechaza filas o estados mal formados", () => {
    expect(mapFavoriteRows([personalRow, catalogRow])).toEqual({ personal: [exerciseId], catalog: ["ol:press-banca-barra"] });
    expect(() => mapFavoriteRows([{ ...personalRow, exercise_id: null }])).toThrow();
    expect(() => mapFavoriteRows([{ ...catalogRow, target_kind: "otro" }])).toThrow();
    expect(() => parseFavoriteState({ kind: "personal", id: exerciseId })).toThrow();
    expect(() => parseFavoriteState(null)).toThrow();
  });
});

describe("F4.2b adaptadores de servidor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listExercises.mockResolvedValue([exerciseRow]);
    mocks.listRoutines.mockResolvedValue([]);
    mocks.listExerciseRoutineMemberships.mockResolvedValue(new Map());
  });

  it("sin el parámetro no consulta la tabla y la respuesta es la de hoy", async () => {
    const from = vi.fn();
    const plain = await readMobileTrainingExercises(context({ from }), requestPerformance);
    expect(Object.keys(plain)).toEqual(["catalog"]);
    expect(await readMobileTrainingExercises(context({ from }), requestPerformance, { favorites: false })).toEqual(plain);
    expect(from).not.toHaveBeenCalled();
  });

  it("con ?catalogLinks=1 solo, sigue sin consultar favoritos", async () => {
    const from = table({ data: [], error: null, count: 0 });
    const read = await readMobileTrainingExercises(context({ from }), requestPerformance, { catalogLinks: true });
    expect(Object.keys(read)).toEqual(["catalog", "catalogLinks"]);
    expect(from.mock.calls).toEqual([["exercise_catalog_links"]]);
  });

  it("clave hermana con estado propio: vacío, con datos, error y lista truncada", async () => {
    const read = (result: Parameters<typeof table>[0]) =>
      readMobileTrainingExercises(context({ from: table(result) }), requestPerformance, { favorites: true });
    expect((await read({ data: [], error: null, count: 0 })).favorites).toEqual({ status: "ok", data: { personal: [], catalog: [] } });
    expect((await read({ data: [personalRow, catalogRow], error: null, count: 2 })).favorites)
      .toEqual({ status: "ok", data: { personal: [exerciseId], catalog: ["ol:press-banca-barra"] } });
    for (const result of [{ data: null, error: { code: "42P01" }, count: null }, { data: [personalRow], error: null, count: 2 }]) {
      const response = await read(result);
      expect(response.favorites).toEqual({ status: "unavailable" });
      expect(response.catalog.status).toBe("ok");
    }
  });

  it("marca y desmarca por RPC; 400 sin tocar la base y 404 con un ejercicio ajeno o inexistente", async () => {
    const rpc = vi.fn(async (name: string, args: { p_kind: string; p_id: string }) =>
      ({ data: { kind: args.p_kind, id: args.p_id, favorite: name.includes("_mark_") }, error: null }));
    const target = { kind: "personal", id: exerciseId };
    expect(await markMobileTrainingExerciseFavorite(target, context({ rpc }))).toEqual({ ...target, favorite: true });
    expect(await unmarkMobileTrainingExerciseFavorite(target, context({ rpc }))).toEqual({ ...target, favorite: false });
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(["mobile_mark_training_exercise_favorite", "mobile_unmark_training_exercise_favorite"]);
    await expect(markMobileTrainingExerciseFavorite({ kind: "personal", id: "x" }, context({ rpc }))).rejects.toBeInstanceOf(MobileApiValidationError);
    expect(rpc).toHaveBeenCalledTimes(2);

    const missing = vi.fn(async () => ({ data: null, error: { code: "P0002", message: "TRAINING_EXERCISE_NOT_FOUND" } }));
    await expect(markMobileTrainingExerciseFavorite(target, context({ rpc: missing }))).rejects.toBeInstanceOf(MobileApiNotFoundError);
    const response = await handleMobileMutationRequest("Bearer token", {
      authenticate: async () => context({ rpc: missing }), mutate: (auth) => markMobileTrainingExerciseFavorite(target, auth) });
    expect(response.status).toBe(404);
  });
});
