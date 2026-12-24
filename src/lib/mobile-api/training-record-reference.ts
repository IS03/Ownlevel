// The marks an active session compares against, for `trainingRecord` on the phone. Pure, shared with Expo.
import { configurationIdentity } from "./training-exercise-configuration-contract";
import type { RecordBlock, RecordMark } from "./training-record";
import { normalizeWeightMode, weightModeStrategy } from "./weight-modes";

/** The best reps per load of one way of doing the exercise. `configuration` null is "sin registrar". */
export type RecordReferenceBlock = {
  weightMode: string; implement: string; configuration: { kind: "recorded"; label: string } | { kind: "not_applicable"; label: null } | null; sets: RecordMark[];
};
/**
 * Per exercise of the session, every implement and variant: changing today's variant needs no other read. An empty list
 * is «no history»; `unavailable` is a failed read, and a missing exercise was not read. None of them shows a record.
 */
export type SessionRecordReference = { status: "ok"; data: Record<string, RecordReferenceBlock[]> } | { status: "unavailable" };
type HistoryRow = { exercise_id: string; weight_mode_snapshot: string | null; implement_snapshot?: string | null;
  configuration_kind?: string | null; configuration_label?: string | null; load: number; reps: number };

const comparesLoad = (mode: string | null) => ["load_reps", "unit_reps"].includes(weightModeStrategy(normalizeWeightMode(mode)));
function configuration(kind: unknown, label: unknown): RecordReferenceBlock["configuration"] | undefined {
  if (kind === null || kind === undefined) return null;
  if (kind === "not_applicable") return { kind, label: null };
  return kind === "recorded" && typeof label === "string" && label.trim() ? { kind, label } : undefined;
}

export function recordReferenceData(exerciseIds: readonly string[], rows: readonly HistoryRow[]): Record<string, RecordReferenceBlock[]> {
  const data: Record<string, RecordReferenceBlock[]> = Object.fromEntries(exerciseIds.map(id => [id, []]));
  const blocks = new Map<string, RecordReferenceBlock>();
  for (const row of rows) {
    const own = data[row.exercise_id], how = configuration(row.configuration_kind, row.configuration_label);
    if (!own || how === undefined || !row.weight_mode_snapshot || !row.implement_snapshot || !comparesLoad(row.weight_mode_snapshot)) continue;
    const key = JSON.stringify([row.exercise_id, row.weight_mode_snapshot, row.implement_snapshot, how]);
    let block = blocks.get(key);
    if (!block) { block = { weightMode: row.weight_mode_snapshot, implement: row.implement_snapshot, configuration: how, sets: [] }; blocks.set(key, block); own.push(block); }
    block.sets.push({ load: row.load, reps: row.reps });
  }
  return data;
}

const isRecord = (value: unknown, keys: readonly string[]): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => key in (value as object));
function parseBlock(value: unknown): RecordReferenceBlock | undefined {
  if (!isRecord(value, ["weightMode", "implement", "configuration", "sets"]) || typeof value.weightMode !== "string" || typeof value.implement !== "string"
    || !Array.isArray(value.sets) || value.configuration !== null && !isRecord(value.configuration, ["kind", "label"])) return undefined;
  const how = value.configuration as { kind: unknown; label: unknown } | null, stored = how === null ? null : how.kind === null ? undefined : configuration(how.kind, how.label);
  if (stored === undefined || !value.sets.every(set => isRecord(set, ["load", "reps"]) && typeof set.load === "number" && Number.isFinite(set.load) && set.load > 0
    && Number.isSafeInteger(set.reps) && (set.reps as number) > 0)) return undefined;
  return { weightMode: value.weightMode, implement: value.implement, configuration: stored, sets: value.sets as RecordMark[] };
}
/** An answer that cannot be read whole is `unavailable`: a missing mark would invent a record. */
export function parseRecordReference(value: unknown): SessionRecordReference {
  if (!isRecord(value, ["status", "data"]) || value.status !== "ok" || !value.data || typeof value.data !== "object" || Array.isArray(value.data)) return { status: "unavailable" };
  const data: Record<string, RecordReferenceBlock[]> = {};
  for (const [id, rows] of Object.entries(value.data)) {
    const blocks = Array.isArray(rows) ? rows.map(parseBlock) : [undefined];
    if (blocks.includes(undefined)) return { status: "unavailable" };
    data[id] = blocks as RecordReferenceBlock[];
  }
  return { status: "ok", data };
}

/** The reference as the rule reads it. */
export const referenceBlocks = (blocks: readonly RecordReferenceBlock[]): RecordBlock[] =>
  blocks.map(block => ({ mode: block.weightMode, implement: block.implement, configuration: configurationIdentity(block.configuration), sets: block.sets }));
