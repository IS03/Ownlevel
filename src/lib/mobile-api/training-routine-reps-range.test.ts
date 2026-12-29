import { describe, expect, it, vi } from "vitest";
import type { MobileSupabaseAuthenticatedContext } from "./supabase";
import { parseMobileTrainingRoutineDetailResponse, parseMobileTrainingRoutineTemplate } from "./training";

vi.mock("server-only", () => ({}));
import { readMobileTrainingRoutineDetail, replaceMobileTrainingRoutineTemplate } from "./training-server";

/** #994 · Synthetic routine only. */
const routineId = "53700000-0000-4000-8000-000000000001";
const relationId = "53700000-0000-4000-8000-000000000002";
const exerciseId = "53700000-0000-4000-8000-000000000003";
const timestamp = "2026-11-24T12:00:00.000Z";
const setRow = (setNumber: number) => ({ setNumber, targetReps: 10, targetWeightKg: 60, targetRir: null, notes: null });
const targets = { nextAdjustment: "maintain", nextAdjustmentNote: null, restMinSeconds: null, restMaxSeconds: null, notes: null, sets: [setRow(1), setRow(2)] };
const rpcDetail = {
  routine: { id: routineId, name: "PUSH", color: null, isActive: true, updatedAt: timestamp, templateVersion: 4 },
  items: [{ routineExerciseId: relationId, exerciseOrder: 1, updatedAt: timestamp, targets,
    exercise: { id: exerciseId, name: "PRESS", muscleGroup: null, muscleGroupLabel: null, implement: null, weightMode: null, isActive: true } }],
};
type Relation = { id: string; target_reps_min?: number | null; target_reps_max?: number | null; routine_exercise_sets?: { set_number: number; set_kind: string }[] };
function context(version: number | null, relation: Partial<Relation> = {}) {
  const builder = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() };
  builder.select.mockReturnValue(builder); builder.eq.mockReturnValue(builder);
  builder.maybeSingle.mockResolvedValue({ data: version === null ? null : { template_version: version, routine_exercises: [{ id: relationId, ...relation }] }, error: null });
  const from = vi.fn().mockReturnValue(builder);
  const rpc = vi.fn().mockResolvedValue({ data: rpcDetail, error: null });
  return { builder, from, rpc, ctx: { userId: "owner", supabase: { rpc, from } } as unknown as MobileSupabaseAuthenticatedContext };
}

describe("#994 · rango de repeticiones en la rutina", () => {
  const parse = (extra: object) => parseMobileTrainingRoutineTemplate({ expectedTemplateVersion: 4, items: [{ routineExerciseId: relationId, exerciseId, targets: { ...targets, ...extra } }] }).items[0]!.targets;
  it("accepts a range, null and absence as three different things, and rejects the rest", () => {
    expect(parse({ repsRange: { min: 8, max: 12 } }).repsRange).toEqual({ min: 8, max: 12 });
    expect(parse({ repsRange: null }).repsRange).toBeNull();
    expect("repsRange" in parse({})).toBe(false);
    for (const invalid of [{ min: 12, max: 8 }, { min: 0, max: 8 }, { min: 8, max: 1001 }, { min: 8.5, max: 12 }, { min: 8 }, { min: 8, max: null }, { min: 8, max: 12, x: 1 }, "8-12", 8, undefined]) {
      expect(() => parse({ repsRange: invalid })).toThrow();
    }
  });
  it("without the opt-in the detail keeps its output and nothing more is read", async () => {
    const plain = context(4, { target_reps_min: 8, target_reps_max: 12 });
    expect(await readMobileTrainingRoutineDetail(routineId, plain.ctx)).toEqual(parseMobileTrainingRoutineDetailResponse(rpcDetail));
    expect(plain.from).not.toHaveBeenCalled();
  });
  it("kinds and ranges come in one query of the same template version, filtered by owner", async () => {
    const both = context(4, { target_reps_min: 8, target_reps_max: 12, routine_exercise_sets: [{ set_number: 1, set_kind: "warmup" }, { set_number: 2, set_kind: "work" }] });
    const read = (await readMobileTrainingRoutineDetail(routineId, both.ctx, true, true)).items[0]!.targets;
    expect(read.repsRange).toEqual({ min: 8, max: 12 }); expect(read.sets.map(set => set.setKind)).toEqual(["warmup", "work"]);
    expect(both.from).toHaveBeenCalledTimes(1); expect(both.builder.eq).toHaveBeenCalledWith("user_id", "owner");
    const none = context(4, { target_reps_min: null, target_reps_max: null });
    expect((await readMobileTrainingRoutineDetail(routineId, none.ctx, false, true)).items[0]!.targets.repsRange).toBeNull();
  });
  it("a client that only asks for kinds never touches the new columns", async () => {
    const kinds = context(4, { routine_exercise_sets: [{ set_number: 1, set_kind: "work" }, { set_number: 2, set_kind: "work" }] });
    expect(JSON.stringify(await readMobileTrainingRoutineDetail(routineId, kinds.ctx, true))).not.toContain("repsRange");
    expect(kinds.builder.select.mock.calls[0]![0]).not.toContain("target_reps");
  });
  it("a range of another version, or one that did not come, is never passed off as «no range»", async () => {
    await expect(readMobileTrainingRoutineDetail(routineId, context(5, { target_reps_min: 8, target_reps_max: 12 }).ctx, false, true)).rejects.toThrow();
    await expect(readMobileTrainingRoutineDetail(routineId, context(4).ctx, false, true)).rejects.toThrow();
    await expect(readMobileTrainingRoutineDetail(routineId, context(null).ctx, false, true)).rejects.toThrow();
  });
  it("saving answers with the range that was sent; an absent one is read back", async () => {
    const body = (extra: object) => ({ expectedTemplateVersion: 3, items: [{ routineExerciseId: relationId, exerciseId, targets: { ...targets, ...extra } }] });
    const sent = context(null);
    expect((await replaceMobileTrainingRoutineTemplate(routineId, body({ repsRange: { min: 8, max: 12 } }), sent.ctx, false, true)).items[0]!.targets.repsRange).toEqual({ min: 8, max: 12 });
    expect(sent.from).not.toHaveBeenCalled(); expect(sent.rpc.mock.calls[0][1].p_items[0].targets.repsRange).toEqual({ min: 8, max: 12 });
    const absent = context(4, { target_reps_min: 6, target_reps_max: 8 });
    expect((await replaceMobileTrainingRoutineTemplate(routineId, body({}), absent.ctx, false, true)).items[0]!.targets.repsRange).toEqual({ min: 6, max: 8 });
    expect("repsRange" in absent.rpc.mock.calls[0][1].p_items[0].targets).toBe(false);
  });
});
