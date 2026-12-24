// The only record rule: Progreso, Home, the finish summary and the active session use this one. Pure, shared with Expo.
// Definitions: docs/product/specs/training-p2-record-en-sesion.md. It informs what happened; it never suggests a load.
import { normalizeWeightMode, weightModeStrategy } from "./weight-modes";

export type RecordSet = { load: number | null; reps: number | null };
export type RecordMark = { load: number; reps: number };
/**
 * One exercise of one session, or one aggregate of older history. `sets` holds completed work sets only: the caller leaves
 * out warm-ups and unfinished sets. `configuration` is `configurationIdentity`; null is "sin registrar".
 */
export type RecordBlock<S extends RecordSet = RecordSet> = {
  mode: string | null; implement: string | null | undefined; configuration: string | null; sets: readonly S[];
};
export type TrainingRecord<S extends RecordSet = RecordSet> = {
  /** weight: more than ever. reps: more than ever with exactly that weight. With both, the weight one. */
  kind: "weight" | "reps"; unit: "kg" | "lingotes"; mark: RecordMark; previous: RecordMark;
  /** The set that holds it: the first one with the mark. */
  set: S;
};

const positive = (value: number | null) => value !== null && Number.isFinite(value) && value > 0;
const normalizeImplement = (value: string | null | undefined) => normalizeWeightMode(value?.normalize("NFC"));
const counts = (strategy: string, set: RecordSet) => positive(set.reps) && (strategy !== "load_reps" && strategy !== "unit_reps" || positive(set.load));

/**
 * How an exercise was done, for records and best marks: two of them are comparable only when equal. Null, never comparable,
 * without a weight mode or an implement. PO decision 1b (24/12/2026): a variant "sin registrar" equals another one, never a
 * recorded variant.
 */
export function recordExecution(block: Omit<RecordBlock, "sets">): string | null {
  const mode = normalizeWeightMode(block.mode), implement = normalizeImplement(block.implement);
  return mode && implement ? JSON.stringify([mode, implement, block.configuration]) : null;
}

/** The execution of a block, or null when it has no set that counts. */
function execution(block: RecordBlock) {
  const strategy = weightModeStrategy(normalizeWeightMode(block.mode));
  return block.sets.some(set => counts(strategy, set)) ? { strategy, key: recordExecution(block) } : null;
}

/**
 * The record of `current` (the blocks of one exercise in a session or a period) against everything `earlier`, or null.
 * Only what was done the same way compares (`recordExecution`), and two ways within `current` give no record. No earlier
 * comparable mark: null, never a first-time record.
 */
export function trainingRecord<S extends RecordSet>(current: readonly RecordBlock<S>[], earlier: readonly RecordBlock[]): TrainingRecord<S> | null {
  const done = current.flatMap(block => { const how = execution(block); return how ? [{ block, how }] : []; });
  const how = done[0]?.how;
  if (!how?.key || how.strategy !== "load_reps" && how.strategy !== "unit_reps" || done.some(item => item.how.key !== how.key)) return null;

  const repsByLoad = new Map<number, number>();
  for (const block of earlier) {
    if (execution(block)?.key !== how.key) continue;
    for (const set of block.sets) if (counts(how.strategy, set)) repsByLoad.set(set.load!, Math.max(repsByLoad.get(set.load!) ?? 0, set.reps!));
  }
  if (!repsByLoad.size) return null;

  const sets = done.flatMap(item => item.block.sets.filter(set => counts(how.strategy, set)));
  const top = (items: S[]) => items.reduce<S | null>((best, set) => best === null || set.load! > best.load! || set.load === best.load && set.reps! > best.reps! ? set : best, null);
  const unit = how.strategy === "unit_reps" ? "lingotes" : "kg";
  const heaviest = top(sets)!, historic = Math.max(...repsByLoad.keys());
  if (heaviest.load! > historic) return { kind: "weight", unit, set: heaviest,
    mark: { load: heaviest.load!, reps: heaviest.reps! }, previous: { load: historic, reps: repsByLoad.get(historic)! } };
  const reps = top(sets.filter(set => repsByLoad.has(set.load!) && set.reps! > repsByLoad.get(set.load!)!));
  return reps && { kind: "reps", unit, set: reps,
    mark: { load: reps.load!, reps: reps.reps! }, previous: { load: reps.load!, reps: repsByLoad.get(reps.load!)! } };
}
