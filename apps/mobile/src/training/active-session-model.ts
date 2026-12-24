import { canonicalSessionExercisePayload, parseSessionExercisePayload, parseSessionFinishMetadata, type QuickSessionHistoryDto, type SessionFinishMetadata, type SessionExerciseDto, type SessionExercisePayloadDto, type SessionSetDto } from '@/api/active-session';
import { timeSetSeconds } from '@/api/weight-modes';

export type SessionExerciseDraft = Omit<SessionExercisePayloadDto, 'sets' | 'isCompleted'> & {
  sets: (Omit<SessionSetDto, 'actualReps' | 'actualWeightKg'> & { localId: string; actualReps: string; actualWeightKg: string })[];
};
export type StoredExerciseDraft = {
  version: 1;
  sessionId: string;
  sessionExerciseId: string;
  serverUpdatedAt: string;
  basePayload: SessionExercisePayloadDto;
  draft: SessionExerciseDraft;
  writeId: string;
  attemptPayload?: SessionExercisePayloadDto;
};
/** `startedAt`: when this rest began (#634: the Live Activity's bar). Older stored timers have none. */
export type RestDeadline = { exerciseId: string; exerciseName: string; endAt: number; startedAt?: number; sourceSet?: { localId: string; position: number } };

let rowSequence = 0;
const rowId = () => `set-${Date.now().toString(36)}-${++rowSequence}`;
export function exerciseDraft(payload: SessionExercisePayloadDto): SessionExerciseDraft {
  return { decision: payload.decision, decisionNote: payload.decisionNote, applyToRoutine: payload.applyToRoutine, notes: payload.notes,
    sets: payload.sets.map(set => ({ ...set, localId: rowId(), actualReps: set.actualReps === null ? '' : String(set.actualReps),
      actualWeightKg: set.actualWeightKg === null ? '' : String(set.actualWeightKg).replace('.', ',') })) };
}
function numeric(value: string, label: string, max: number, integer: boolean): number | null {
  const text = value.trim();
  if (!text) return null;
  // Keep unfinished comma/dot input on screen; canonical value can still save.
  if (!/^\d+(?:[.,]\d*)?$/.test(text)) throw new Error(`${label} no es válido.`);
  const number = Number(text.replace(',', '.'));
  if (!Number.isFinite(number) || number < 0 || number > max || (integer && !Number.isInteger(number))) throw new Error(`${label} debe estar entre 0 y ${max}${integer ? ' y ser entero' : ''}.`);
  if (!integer && Math.abs(number * 100 - Math.round(number * 100)) > 1e-8) throw new Error(`${label} admite hasta dos decimales.`);
  return number;
}
/** What a set admits; typing and the +/- buttons share it. */
const SET_LIMITS = { reps: 1000, load: 9999.99 } as const;
/** #814 (13): the factory step per unit. The load of an exercise can have its own (load-step.ts). */
export const SET_STEPS = { kg: { step: 2.5, unit: 'kg' }, reps: { step: 1, unit: 'rep' }, seconds: { step: 5, unit: 's' } } as const;
/**
 * The text after one tap on + or −, or null when there is nothing to change: at a limit, with a half typed value, or taking
 * from an empty field (missing is not zero). Adding to an empty field counts from zero, never from the plan.
 */
export function stepSetValue(text: string, kind: keyof typeof SET_STEPS, direction: 1 | -1, step: number = SET_STEPS[kind].step): string | null {
  const integer = kind === 'reps', max = integer ? SET_LIMITS.reps : SET_LIMITS.load;
  let current: number | null;
  try { current = numeric(text, 'Valor', max, integer); } catch { return null; }
  if (current === null && direction < 0) return null;
  const next = Math.min(max, Math.max(0, Math.round(((current ?? 0) + direction * step) * 100) / 100));
  return next === current ? null : String(next).replace('.', ',');
}
export function exercisePayload(draft: SessionExerciseDraft): SessionExercisePayloadDto {
  if (!draft.sets.length || draft.sets.length > 50) throw new Error('El ejercicio admite de 1 a 50 series.');
  const sets = draft.sets.map((set, index) => {
    const actualReps = numeric(set.actualReps, `Reps de serie ${index + 1}`, SET_LIMITS.reps, true);
    if (set.isCompleted && actualReps === null) throw new Error(`Completá las reps de la serie ${index + 1}.`);
    return { setNumber: index + 1, targetReps: set.targetReps, targetWeightKg: set.targetWeightKg, targetRir: set.targetRir,
      isCompleted: set.isCompleted, notes: set.notes, actualReps, actualWeightKg: numeric(set.actualWeightKg, `Peso de serie ${index + 1}`, SET_LIMITS.load, false),
      ...(set.setKind ? { setKind: set.setKind } : {}) };
  });
  if (draft.decision === 'custom' && !draft.decisionNote.trim()) throw new Error('El recordatorio anterior necesita una nota.');
  return canonicalSessionExercisePayload({ ...draft, sets, isCompleted: sets.some(set => set.isCompleted) });
}
/** The draft cannot be sent as it is (a value half typed or missing): the user is still on it. */
export function draftIncomplete(draft: SessionExerciseDraft): boolean {
  try { exercisePayload(draft); return false; } catch { return true; }
}
export function sameExercisePayload(a: SessionExercisePayloadDto, b: SessionExercisePayloadDto): boolean {
  const ordered = (p: SessionExercisePayloadDto) => [p.isCompleted, p.decision, p.decision === 'custom' ? p.decisionNote.trim() : '', p.applyToRoutine, p.notes,
    p.sets.map(s => [s.setNumber, s.targetReps, s.targetWeightKg, s.targetRir, s.actualReps, s.actualWeightKg, s.isCompleted, s.notes || null])];
  // #537: an absent kind means «the stored one» (an older journal or server), so only two known kinds can differ.
  const kinds = a.sets.every((set, index) => !set.setKind || !b.sets[index]?.setKind || set.setKind === b.sets[index]!.setKind);
  return kinds && JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
}
/** #537 · The server knows set kinds for this exercise (it sent them): only then a kind is shown, changed or sent. */
export const knowsSetKinds = (draft: Pick<SessionExerciseDraft, 'sets'>) => draft.sets.some(set => set.setKind !== undefined);
export function toggleSetKind(draft: SessionExerciseDraft, index: number): SessionExerciseDraft {
  if (index < 0 || index >= draft.sets.length || !knowsSetKinds(draft)) return draft;
  return { ...draft, sets: draft.sets.map((set, position) => position === index ? { ...set, setKind: set.setKind === 'warmup' ? 'work' : 'warmup' } : set) };
}
/** «Serie 2 de 3» counts working sets only; a warm-up reads «Calentamiento». */
export function setOrdinal(sets: readonly Pick<SessionSetDto, 'setKind'>[], index: number): { warmup: boolean; number: number; total: number } {
  const work = sets.filter(set => set.setKind !== 'warmup').length;
  if (sets[index]?.setKind === 'warmup') return { warmup: true, number: 0, total: work };
  return { warmup: false, number: sets.slice(0, index + 1).filter(set => set.setKind !== 'warmup').length, total: work };
}
export function draftIsDirty(draft: SessionExerciseDraft, server: SessionExercisePayloadDto): boolean {
  try { return !sameExercisePayload(exercisePayload(draft), server); } catch { return true; }
}
export function appendSessionSet(draft: SessionExerciseDraft): SessionExerciseDraft {
  if (draft.sets.length >= 50) return draft;
  const last = draft.sets.at(-1);
  return { ...draft, sets: [...draft.sets, { localId: rowId(), setNumber: draft.sets.length + 1,
    targetReps: last?.targetReps ?? null, targetWeightKg: last?.targetWeightKg ?? null, targetRir: null,
    actualReps: last?.actualReps ?? '', actualWeightKg: last?.actualWeightKg ?? '', isCompleted: false, notes: null,
    // A new set is a working set; the kind is named only when the server knows kinds.
    ...(knowsSetKinds(draft) ? { setKind: 'work' as const } : {}) }] };
}
export function removeSessionSet(draft: SessionExerciseDraft, index: number): SessionExerciseDraft {
  if (draft.sets.length <= 1 || index < 0 || index >= draft.sets.length) return draft;
  return { ...draft, sets: draft.sets.filter((_, i) => i !== index).map((set, i) => ({ ...set, setNumber: i + 1 })) };
}
export function moveSessionSet(draft: SessionExerciseDraft, from: number, to: number): SessionExerciseDraft {
  if (from === to || from < 0 || to < 0 || from >= draft.sets.length || to >= draft.sets.length) return draft;
  const sets = [...draft.sets];
  const [moved] = sets.splice(from, 1); sets.splice(to, 0, moved);
  return { ...draft, sets: sets.map((set, index) => ({ ...set, setNumber: index + 1 })) };
}
export function resetSessionSet(draft: SessionExerciseDraft, index: number): SessionExerciseDraft {
  if (index < 0 || index >= draft.sets.length) return draft;
  return { ...draft, sets: draft.sets.map((set, position) => position === index
    ? { ...set, actualReps: '', actualWeightKg: '', isCompleted: false, notes: null } : set) };
}
/**
 * What completing a pending set records, as text: what is typed and, for each empty value, the plan. The Lock Screen, the tap and what
 * the row shows before it read it from here, so they cannot differ. Never history nor a suggestion.
 */
export function completionValues(set: Pick<SessionExerciseDraft['sets'][number], 'actualReps' | 'actualWeightKg' | 'targetReps' | 'targetWeightKg'>): { reps: string; weight: string } {
  const planned = (value: number | null) => value === null ? '' : String(value).replace('.', ',');
  return { reps: set.actualReps.trim() || planned(set.targetReps), weight: set.actualWeightKg.trim() || planned(set.targetWeightKg) };
}
export function setProgress(draft: SessionExerciseDraft) {
  const completed = draft.sets.filter(set => set.isCompleted).length;
  return { completed, total: draft.sets.length, complete: draft.sets.length > 0 && completed === draft.sets.length };
}
export function nextReminder(exercise: SessionExerciseDto): string | null {
  if (exercise.nextAdjustmentSnapshot === 'increase_weight') return 'Subir peso';
  if (exercise.nextAdjustmentSnapshot === 'increase_reps') return 'Subir repeticiones';
  return exercise.nextAdjustmentSnapshot === 'custom' ? exercise.nextAdjustmentNoteSnapshot?.trim() || null : null;
}
export function restSeconds(exercise: SessionExerciseDto): number | null {
  const valid = (value: number | null) => value !== null && Number.isFinite(value) && value > 0 ? value : null;
  return valid(exercise.restMaxSecondsSnapshot) ?? valid(exercise.restMinSecondsSnapshot);
}
export function restoreRestDeadline(value: unknown, exerciseIds: ReadonlySet<string>, now = Date.now()): RestDeadline | null {
  if (!value || typeof value !== 'object') return null;
  const timer = value as RestDeadline;
  return typeof timer.exerciseId === 'string' && exerciseIds.has(timer.exerciseId) && typeof timer.exerciseName === 'string' &&
    (timer.sourceSet === undefined || (!!timer.sourceSet && typeof timer.sourceSet.localId === 'string' && Number.isInteger(timer.sourceSet.position) && timer.sourceSet.position >= 0)) && typeof timer.endAt === 'number' && Number.isFinite(timer.endAt) && timer.endAt > now - 60000
    && (timer.startedAt === undefined || (typeof timer.startedAt === 'number' && Number.isFinite(timer.startedAt))) ? timer : null;
}
/**
 * #645 · The stopwatch of a set of an exercise measured in time («Tiempo (segundos)», whose load field holds seconds).
 * Absolute start like the rest deadline, so it survives locking and closing the app; `target` is the planned seconds.
 */
export const TIME_MODE = 'Tiempo (segundos)';
export type SetStopwatch = { exerciseId: string; exerciseName: string; set: { localId: string; position: number }; startedAt: number; target: number | null };
/** A stored stopwatch for one of these exercises, started no longer than three hours ago; anything else is dropped. */
export function restoreSetStopwatch(value: unknown, exerciseIds: ReadonlySet<string>, now = Date.now()): SetStopwatch | null {
  if (!value || typeof value !== 'object') return null;
  const watch = value as SetStopwatch;
  return typeof watch.exerciseId === 'string' && exerciseIds.has(watch.exerciseId) && typeof watch.exerciseName === 'string' && !!watch.set
    && typeof watch.set.localId === 'string' && Number.isInteger(watch.set.position) && watch.set.position >= 0
    && typeof watch.startedAt === 'number' && Number.isFinite(watch.startedAt) && watch.startedAt <= now && now - watch.startedAt < 3 * 3600_000
    && (watch.target === null || (typeof watch.target === 'number' && Number.isFinite(watch.target) && watch.target > 0)) ? watch : null;
}
/** Whole seconds run, at least 1: a stopped set records a real time. */
export const stopwatchSeconds = (watch: Pick<SetStopwatch, 'startedAt'>, now = Date.now()) => Math.max(1, Math.round((now - watch.startedAt) / 1000));
export function restRemaining(timer: RestDeadline, now = Date.now()): number { return Math.max(0, Math.ceil((timer.endAt - now) / 1000)); }
/**
 * The rest-end haptic (brand event `restEnd`) fires only when the countdown is seen
 * crossing zero live, not when a long-finished rest is shown again on return.
 */
export const REST_END_HAPTIC_WINDOW_MS = 3000;
export function shouldSignalRestEnd(previousSeconds: number | null, seconds: number, timer: RestDeadline, now: number): boolean {
  return previousSeconds !== null && previousSeconds > 0 && seconds === 0 && now - timer.endAt < REST_END_HAPTIC_WINDOW_MS;
}
export function durationLabel(milliseconds: number): string {
  const minutes = Math.max(0, Math.floor(milliseconds / 60000));
  return minutes === 0 ? '<1 min' : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}
export function compactActual(value: number | null): string { return value === null ? '—' : String(value).replace('.', ','); }
export function historySetLabel(set: SessionSetDto): string {
  const parts = [set.actualReps === null ? null : `${set.actualReps} reps`,
    set.actualWeightKg === null ? null : `${compactActual(set.actualWeightKg)} kg`].filter(Boolean);
  return `${set.setKind === 'warmup' ? 'Calentamiento: ' : ''}${parts.join(' · ') || 'Sin carga ni reps registradas'}`;
}
export function historyLoadLabel(set: Pick<SessionSetDto, 'actualWeightKg' | 'actualReps'>, mode: string | null = null): string {
  if (mode === TIME_MODE && (set.actualWeightKg !== null || set.actualReps !== null)) {
    const seconds = `${compactActual(timeSetSeconds(set.actualReps, set.actualWeightKg)!)} s`;
    return set.actualWeightKg && set.actualReps !== null ? `${seconds} × ${set.actualReps}` : seconds;
  }
  if (set.actualWeightKg !== null && set.actualReps !== null) return `${compactActual(set.actualWeightKg)} kg × ${set.actualReps}`;
  if (set.actualWeightKg !== null) return `${compactActual(set.actualWeightKg)} kg`;
  if (set.actualReps !== null) return `${set.actualReps} reps`;
  return 'Sin carga ni reps registradas';
}
export function compactHistoryDate(date: string): string {
  const [year, month, day] = date.split('-');
  const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  return `${day} ${months[Number(month) - 1]} ${year}`;
}
export function quickSessions(rows: readonly QuickSessionHistoryDto[]) { return rows.slice(0, 6); }
/** One display row of the quick history: consecutive completed sets with the same actuals and kind. */
export type QuickHistoryRow = {
  from: number; to: number; count: number;
  actualWeightKg: number | null; actualReps: number | null; setKind?: SessionSetDto['setKind']; note: string | null;
};
const setNote = (set: SessionSetDto) => set.notes?.trim() || null;
/**
 * Completed sets only, in order. Presentation grouping, never data: a set with a note, a gap in the original numbering,
 * or a difference in actual kg, actual reps or kind starts a new row; null stays distinct from 0.
 */
export function quickHistoryRows(sets: readonly SessionSetDto[]): QuickHistoryRow[] {
  const rows: QuickHistoryRow[] = [];
  for (const set of sets) {
    if (!set.isCompleted) continue;
    const note = setNote(set), last = rows[rows.length - 1];
    if (last && !last.note && !note && last.to + 1 === set.setNumber && last.actualWeightKg === set.actualWeightKg &&
      last.actualReps === set.actualReps && last.setKind === set.setKind) {
      last.to = set.setNumber; last.count += 1; continue;
    }
    rows.push({ from: set.setNumber, to: set.setNumber, count: 1, actualWeightKg: set.actualWeightKg, actualReps: set.actualReps, setKind: set.setKind, note });
  }
  return rows;
}
/** Rows shown before «Ver N series más»: long sessions (more than six rows) start with five. */
export const QUICK_HISTORY_FOLDED_ROWS = 5;
export function quickHistoryFold(rows: readonly QuickHistoryRow[], expanded: boolean): { shown: readonly QuickHistoryRow[]; hiddenSets: number } {
  if (expanded || rows.length <= 6) return { shown: rows, hiddenSets: 0 };
  return { shown: rows.slice(0, QUICK_HISTORY_FOLDED_ROWS), hiddenSets: rows.slice(QUICK_HISTORY_FOLDED_ROWS).reduce((total, row) => total + row.count, 0) };
}
export function parseStoredExerciseDraft(value: unknown, sessionId: string, id: string): StoredExerciseDraft | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as StoredExerciseDraft;
  if (record.version !== 1 || record.sessionId !== sessionId || record.sessionExerciseId !== id || typeof record.serverUpdatedAt !== 'string' ||
    typeof record.writeId !== 'string' || !parseSessionExercisePayload(record.basePayload)) return null;
  if (record.attemptPayload && !parseSessionExercisePayload(record.attemptPayload)) return null;
  const draft = record.draft;
  if (!draft || typeof draft.notes !== 'string' || typeof draft.decisionNote !== 'string' || typeof draft.applyToRoutine !== 'boolean' ||
    !['maintain', 'increase_weight', 'increase_reps', 'custom'].includes(draft.decision) || !Array.isArray(draft.sets) || !draft.sets.length || draft.sets.length > 50) return null;
  // Preserve invalid/partial numeric text, but validate immutable targets and flags.
  if (!draft.sets.every((set, index) => typeof set.actualReps === 'string' && typeof set.actualWeightKg === 'string' &&
    !!parseSessionExercisePayload({ isCompleted: set.isCompleted, decision: 'maintain', decisionNote: '', applyToRoutine: false, notes: '',
      sets: [{ setNumber: 1, targetReps: set.targetReps, targetWeightKg: set.targetWeightKg, targetRir: set.targetRir,
        isCompleted: set.isCompleted, notes: set.notes, actualReps: null, actualWeightKg: null }] }) && set.setNumber === index + 1)) return null;
  if (!draft.sets.every(set => set.setKind === undefined || set.setKind === 'work' || set.setKind === 'warmup')) return null;
  // Older journals had no row identity. Adopt one locally without changing the API payload.
  const sets = draft.sets.map(set => ({ ...set, localId: typeof set.localId === 'string' && set.localId ? set.localId : rowId() }));
  if (new Set(sets.map(set => set.localId)).size !== sets.length) return null;
  return { ...record, draft: { ...draft, sets } };
}

// M3.4-2 — session summary entered before finishing (Web parity: energy and
// performance 1–5, pain 0–10, notes). Unanswered stays null; 0 pain is real.
export type SessionSummaryDraft = { energyLevel: number | null; performanceLevel: number | null; painLevel: number | null; notes: string };
export const emptySessionSummary: SessionSummaryDraft = { energyLevel: null, performanceLevel: null, painLevel: null, notes: '' };
export const SUMMARY_SCALES = { energyLevel: [1, 5], performanceLevel: [1, 5], painLevel: [0, 10] } as const;
export function finishMetadata(draft: SessionSummaryDraft): SessionFinishMetadata {
  // Storage keeps '' as NULL; canonicalize so a retry sends the identical payload.
  return { energyLevel: draft.energyLevel, performanceLevel: draft.performanceLevel, painLevel: draft.painLevel,
    notes: draft.notes === '' ? null : draft.notes };
}
export function summaryIsValid(draft: SessionSummaryDraft): boolean {
  return parseSessionFinishMetadata(finishMetadata(draft)) !== undefined;
}
export function parseStoredSummary(value: unknown): SessionSummaryDraft | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.notes !== 'string') return null;
  const parsed = parseSessionFinishMetadata({ energyLevel: raw.energyLevel, performanceLevel: raw.performanceLevel, painLevel: raw.painLevel, notes: raw.notes });
  return parsed ? { energyLevel: parsed.energyLevel, performanceLevel: parsed.performanceLevel, painLevel: parsed.painLevel, notes: raw.notes } : null;
}
/** Shared kg/reps text parser (same limits and messages as the active session). */
export const parseDraftNumber = numeric;

/** Copy completed historical sets into today's draft, carrying today's objectives by position. */
export function draftUsingHistory(draft: SessionExerciseDraft, history: QuickSessionHistoryDto): SessionExerciseDraft {
  const completed = history.sets.filter(set => set.isCompleted);
  if (completed.length < 1 || completed.length > 50) throw new Error('No podemos usar estas series. Elegí otra sesión.');
  const copied = exerciseDraft({ ...draft, isCompleted: false, sets: completed.map((set, index) => ({
    setNumber: index + 1, targetReps: draft.sets[index]?.targetReps ?? null, targetWeightKg: draft.sets[index]?.targetWeightKg ?? null,
    targetRir: draft.sets[index]?.targetRir ?? null, actualReps: set.actualReps, actualWeightKg: set.actualWeightKg, isCompleted: false, notes: null,
    // Copied sets keep their kind (a warm-up stays one) when the server knows kinds.
    ...(knowsSetKinds(draft) ? { setKind: set.setKind ?? 'work' } : {}),
  })) });
  return { ...draft, sets: copied.sets };
}
export function quickHistoryDate(date: string, year = new Date().getFullYear()): string {
  return new Intl.DateTimeFormat('es-AR', { weekday: 'short', day: 'numeric', month: 'short', ...(Number(date.slice(0, 4)) === year ? {} : { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
}
