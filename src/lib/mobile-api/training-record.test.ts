import { describe, expect, it } from "vitest";
import { trainingRecord, type RecordBlock, type RecordSet } from "./training-record";

// One case per row of the definitions table in docs/product/specs/training-p2-record-en-sesion.md. Invented numbers.
const s = (load: number | null, reps: number | null): RecordSet => ({ load, reps });
const block = (sets: RecordSet[], over: Partial<RecordBlock> = {}): RecordBlock => ({ mode: "Peso total", implement: "Barra", configuration: null, sets, ...over });
const record = (now: RecordSet[], before: RecordSet[], over: Partial<RecordBlock> = {}, beforeOver = over) => trainingRecord([block(now, over)], [block(before, beforeOver)]);

describe("the record rule", () => {
  it("more weight than ever is a record, held by the first set with the best reps at that weight", () => {
    const holder = s(82.5, 6);
    expect(trainingRecord([block([s(80, 8), s(82.5, 5), holder, s(82.5, 6)])], [block([s(80, 8), s(80, 10), s(60, 15)])]))
      .toEqual({ kind: "weight", unit: "kg", mark: { load: 82.5, reps: 6 }, previous: { load: 80, reps: 10 }, set: holder });
    expect(trainingRecord([block([s(82.5, 5), holder])], [block([s(80, 8)])])!.set).toBe(holder);
  });
  it("more reps than ever with exactly the same weight is a reps record; the heaviest one leads", () => {
    expect(record([s(60, 13), s(80, 9)], [s(60, 12), s(80, 8), s(100, 1)])).toMatchObject({ kind: "reps", mark: { load: 80, reps: 9 }, previous: { load: 80, reps: 8 } });
  });
  it("with both, the weight record leads", () => {
    expect(record([s(80, 12), s(85, 1)], [s(80, 8)])).toMatchObject({ kind: "weight", mark: { load: 85, reps: 1 } });
  });
  it("matching the mark, a lighter weight never used and falling short are not records", () => {
    expect(record([s(80, 8)], [s(80, 8)])).toBeNull();
    expect(record([s(75, 20)], [s(80, 8), s(70, 10)])).toBeNull();
    expect(record([s(80, 7)], [s(80, 8)])).toBeNull();
  });
  it("the first time, or without comparable history, says nothing", () => {
    expect(trainingRecord([block([s(80, 8)])], [])).toBeNull();
    expect(record([s(80, 8)], [s(null, 8), s(0, 8), s(80, null), s(80, 0), s(Number.NaN, 8)])).toBeNull();
  });
  it("sets without reps or without weight never count", () => {
    expect(record([s(100, null), s(100, 0), s(null, 20), s(0, 20)], [s(80, 8)])).toBeNull();
  });
  it("bodyweight, time, unknown and unsupported modes never have a record", () => {
    for (const mode of ["Peso corporal", "Tiempo (segundos)", "Carga manual", "", null]) expect(record([s(90, 20)], [s(80, 8)], { mode })).toBeNull();
  });
  it("plates only compare with plates", () => {
    expect(record([s(9, 10)], [s(8, 10)], { mode: "Lingotes (no kg)" })).toMatchObject({ kind: "weight", unit: "lingotes" });
    expect(record([s(90, 10)], [s(8, 10)], { mode: "Peso total" }, { mode: "Lingotes (no kg)" })).toBeNull();
  });
  it("another implement, another variant or another weight mode is not comparable", () => {
    expect(record([s(90, 8)], [s(80, 8)], { implement: "Barra" }, { implement: "Mancuernas" })).toBeNull();
    expect(record([s(90, 8)], [s(80, 8)], { mode: "Por mancuerna" }, { mode: "Peso total" })).toBeNull();
    expect(record([s(90, 8)], [s(80, 8)], { configuration: "recorded:neutro" }, { configuration: "recorded:prono" })).toBeNull();
    expect(record([s(90, 8)], [s(80, 8)], { configuration: "recorded:neutro" }, { configuration: "not_applicable" })).toBeNull();
    expect(record([s(90, 8)], [s(80, 8)], { configuration: "recorded:neutro" })).toMatchObject({ kind: "weight" });
    expect(record([s(90, 8)], [s(80, 8)], { mode: " peso  TOTAL ", implement: " barra " }, {})).toMatchObject({ kind: "weight" });
  });
  it("1b: «sin registrar» compares with «sin registrar», never with a recorded variant, in either direction", () => {
    expect(record([s(90, 8)], [s(80, 8)], { configuration: null })).toMatchObject({ kind: "weight" });
    expect(record([s(90, 8)], [s(80, 8)], { configuration: null }, { configuration: "recorded:neutro" })).toBeNull();
    expect(record([s(90, 8)], [s(80, 8)], { configuration: "recorded:neutro" }, { configuration: null })).toBeNull();
    // Mixed history: only the part done the same way counts, on each side.
    const mixed = [block([s(100, 8)], { configuration: "recorded:neutro" }), block([s(80, 8)]), block([s(120, 8)], { implement: "Mancuernas" })];
    expect(trainingRecord([block([s(90, 8)])], mixed)).toMatchObject({ kind: "weight", previous: { load: 80, reps: 8 } });
    expect(trainingRecord([block([s(90, 8)], { configuration: "recorded:neutro" })], mixed)).toBeNull();
  });
  it("an unknown implement is never equal to another unknown one", () => {
    expect(record([s(90, 8)], [s(80, 8)], { implement: null })).toBeNull();
    expect(record([s(90, 8)], [s(80, 8)], { implement: "  " })).toBeNull();
  });
  it("two ways of doing the exercise in the same session give no record; a block with nothing done does not mix", () => {
    const now = [block([s(90, 8)]), block([s(50, 8)], { configuration: "recorded:neutro" })];
    expect(trainingRecord(now, [block([s(80, 8)])])).toBeNull();
    expect(trainingRecord([now[0]!, block([], { configuration: "recorded:neutro" })], [block([s(80, 8)])])).toMatchObject({ kind: "weight" });
    expect(trainingRecord([block([s(80, 9)]), block([s(90, 8)])], [block([s(80, 8)])])).toMatchObject({ kind: "weight", mark: { load: 90, reps: 8 } });
  });
});
