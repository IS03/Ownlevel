import 'server-only';
import { completedWorkSet } from '../phase2/training-set-kind';
import { getWorkoutSessionDetail, listCompleteRobustExerciseHistory, listSessionExerciseConfigurations, type RobustExerciseHistoryItem } from '../phase2/training-robust';
import { buildExercisePerformance, type ExerciseReportSession } from '../phase2/exercise-insights';
import { measuredSet } from '../phase2/training-time-sets';
import type { WorkoutSessionExerciseDetail, WorkoutSet } from '../phase2/types';
import { isTimeMode } from './weight-modes';
import type { RequestPerformanceContext } from '../request-performance';
import { MobileApiNotFoundError } from './auth';
import type { MobileSupabaseAuthenticatedContext } from './supabase';
import { parseMobileTrainingId } from './training';
import { trainingRecord, type RecordMark } from './training-record';
import { HIGHLIGHT_WEIGHT_MODES, isKgWeightMode, parseSessionHighlights, type SessionHighlight, type SessionHighlightMark, type SessionHighlightsDto } from './training-session-highlights';
import { loadCompared, parseSessionSummary, type SessionExerciseComparison, type SessionSummaryDto } from './training-session-summary';

function bestMark(sets: WorkoutSet[]): SessionHighlightMark | null {
  const report: ExerciseReportSession = { sessionId: 'current', logDate: '', completedAt: null, routineId: null, routineName: '', decision: 'maintain', sets };
  const best = buildExercisePerformance([report]).bestWeight;
  return best && best.weightKg !== null && best.reps !== null ? { weightKg: best.weightKg, reps: best.reps } : null;
}
const better = (mark: SessionHighlightMark, previous: SessionHighlightMark) => mark.weightKg > previous.weightKg || mark.weightKg === previous.weightKg && mark.reps > previous.reps;
/** Better than the last time by load, then reps. What counts as a record is only `trainingRecord`'s. */
function improvementHighlight(exercise: SessionDetail['exercises'][number], history: RobustExerciseHistoryItem[]): SessionHighlight | null {
  const mode = exercise.weight_mode_snapshot, mark = bestMark(exercise.sets);
  const last = history.find(item => item.exercise.weight_mode_snapshot === mode && !onlyWarmups(item.exercise.sets));
  const previous = last && bestMark(last.exercise.sets);
  return mark && previous && better(mark, previous)
    ? { kind: 'improvement', exerciseId: exercise.exercise_id, name: exercise.nombre_snapshot, mark, previous, weightMode: mode! } : null;
}
const recordBlock = (exercise: Pick<WorkoutSessionExerciseDetail, 'id' | 'weight_mode_snapshot' | 'implement_snapshot' | 'sets'>, configurations: ReadonlyMap<string, string | null>) => ({
  mode: exercise.weight_mode_snapshot, implement: exercise.implement_snapshot, configuration: configurations.get(exercise.id) ?? null,
  sets: exercise.sets.filter(completedWorkSet).map(set => ({ load: set.actual_weight_kg, reps: set.actual_reps })) });
/** The exercise's record in this session against everything before it: earlier days, and earlier sessions of the same day. */
function recordHighlight(exercise: SessionDetail['exercises'][number], detail: SessionDetail, history: RobustExerciseHistoryItem[], configurations: ReadonlyMap<string, string | null>): SessionHighlight | null {
  const before = history.filter(item => item.logDate < detail.logDate
    || item.logDate === detail.logDate && Date.parse(item.session.ended_at!) < Date.parse(detail.session.ended_at!));
  const record = trainingRecord(detail.exercises.filter(item => item.exercise_id === exercise.exercise_id).map(item => recordBlock(item, configurations)),
    before.map(item => recordBlock(item.exercise, configurations)));
  const mark = (value: RecordMark) => ({ weightKg: value.load, reps: value.reps });
  return record && { kind: 'record', exerciseId: exercise.exercise_id, name: exercise.nombre_snapshot, mark: mark(record.mark), previous: mark(record.previous), weightMode: exercise.weight_mode_snapshot! };
}
type SessionDetail = NonNullable<Awaited<ReturnType<typeof getWorkoutSessionDetail>>>;
type Auth = { supabase: MobileSupabaseAuthenticatedContext['supabase']; userId: string; requestPerformance: RequestPerformanceContext };
const completed = (sets: WorkoutSet[]) => sets.filter(completedWorkSet);
const onlyWarmups = (sets: WorkoutSet[]) =>
  sets.some(set => set.is_completed && set.set_kind === 'warmup') && !sets.some(completedWorkSet);
/** Those that ended before this session, newest first. */
function earlier(history: RobustExerciseHistoryItem[], detail: SessionDetail) {
  return history.filter(item => Date.parse(item.session.ended_at!) < Date.parse(detail.session.ended_at!))
    .sort((a, b) => Date.parse(b.session.ended_at!) - Date.parse(a.session.ended_at!) || b.session.id.localeCompare(a.session.id));
}
async function completedSession(id: unknown, auth: Auth) {
  const sessionId = parseMobileTrainingId(id, 'La sesión');
  const detail = await getWorkoutSessionDetail(sessionId, auth);
  if (!detail || detail.session.status !== 'completed' || !detail.session.ended_at) throw new MobileApiNotFoundError();
  return { sessionId, detail };
}
/** Other completed sessions with each exercise: four concurrent reads, complete/paginated by the owner-scoped loader. */
async function histories(detail: SessionDetail, auth: Auth, wanted: (exercise: SessionDetail['exercises'][number]) => boolean) {
  const out = new Map<string, RobustExerciseHistoryItem[]>();
  const ids = [...new Set(detail.exercises.filter(wanted).map(exercise => exercise.exercise_id))];
  for (let offset = 0; offset < ids.length; offset += 4) {
    const rows = await Promise.all(ids.slice(offset, offset + 4).map(async id => [id, (await listCompleteRobustExerciseHistory(id, auth))
      .filter(item => item.session.id !== detail.session.id && item.session.status === 'completed' && !!item.session.ended_at)] as const));
    rows.forEach(([id, items]) => out.set(id, items));
  }
  return out;
}
/** `repRecords`: only for apps that ask. The others reject a record with the same load, so theirs reads as an improvement. */
function highlightsOf(detail: SessionDetail, history: Map<string, RobustExerciseHistoryItem[]>, configurations: ReadonlyMap<string, string | null>, repRecords: boolean): Pick<SessionHighlightsDto, 'volumeKg' | 'highlights'> {
  const weighted = detail.exercises.filter(exercise => isKgWeightMode(exercise.weight_mode_snapshot))
    .flatMap(exercise => exercise.sets.filter(set => completedWorkSet(set) && set.actual_weight_kg !== null && set.actual_reps !== null));
  const volumeKg = weighted.length ? weighted.reduce((total, set) => total + set.actual_weight_kg! * set.actual_reps!, 0) : null;
  const highlights = detail.exercises.flatMap(exercise => {
    if (!HIGHLIGHT_WEIGHT_MODES.some(mode => mode === exercise.weight_mode_snapshot) || !bestMark(exercise.sets)) return [];
    const before = history.get(exercise.exercise_id) ?? [], record = recordHighlight(exercise, detail, before, configurations);
    const item = record && (repRecords || record.mark.weightKg > record.previous.weightKg) ? record : improvementHighlight(exercise, earlier(before, detail));
    return item ? [item] : [];
  });
  // One exercise can only appear once (the same exercise twice in a session is reported by its first entry).
  const seen = new Set<string>();
  return { volumeKg, highlights: highlights.filter(item => !seen.has(item.exerciseId) && !!seen.add(item.exerciseId)) };
}
export async function readMobileSessionHighlights(id: unknown, context: MobileSupabaseAuthenticatedContext, performance: RequestPerformanceContext): Promise<SessionHighlightsDto> {
  const auth = { supabase: context.supabase, userId: context.userId, requestPerformance: performance };
  const { sessionId, detail } = await completedSession(id, auth);
  const [history, configurations] = await Promise.all([
    histories(detail, auth, exercise => HIGHLIGHT_WEIGHT_MODES.some(mode => mode === exercise.weight_mode_snapshot) && !!bestMark(exercise.sets)),
    listSessionExerciseConfigurations(auth)]);
  // Never manufacture a receipt from incomplete data.
  const dto = { sessionId, ...highlightsOf(detail, history, configurations, false) };
  if (!parseSessionHighlights(dto)) throw new Error('Invalid session highlights');
  return dto;
}

/** Best set: by load then reps for load modes, by reps otherwise. */
function best(sets: WorkoutSet[], byLoad: boolean): { load: number; reps: number } | null {
  const done = completed(sets).filter(set => set.actual_reps !== null && set.actual_reps > 0 && (!byLoad || set.actual_weight_kg !== null));
  if (!done.length) return null;
  return done.map(set => ({ load: byLoad ? set.actual_weight_kg! : 0, reps: set.actual_reps! }))
    .reduce((left, right) => right.load > left.load || right.load === left.load && right.reps > left.reps ? right : left);
}
/** Load × reps of the completed sets with both values, or total reps when the mode compares reps. */
function volume(sets: WorkoutSet[], byLoad: boolean) {
  return completed(sets).reduce((sum, set) => set.actual_reps === null ? sum : byLoad ? set.actual_weight_kg === null ? sum : sum + set.actual_weight_kg * set.actual_reps : sum + set.actual_reps, 0);
}
/** How one exercise of the session went against the last time it was done before it. */
export function exerciseComparison(exercise: SessionDetail['exercises'][number], before: RobustExerciseHistoryItem[]): SessionExerciseComparison {
  const base = { sessionExerciseId: exercise.id, exerciseId: exercise.exercise_id };
  const last = before.find(item => !onlyWarmups(item.exercise.sets));
  if (!last) return { ...base, status: 'first', change: null, previous: null };
  const previous = { sessionId: last.session.id, endedAt: last.session.ended_at!,
    sets: completed(last.exercise.sets).sort((a, b) => a.set_number - b.set_number).map(set => ({ weightKg: set.actual_weight_kg, reps: set.actual_reps })) };
  if (last.exercise.weight_mode_snapshot !== exercise.weight_mode_snapshot) return { ...base, status: 'not_comparable', change: null, previous: null };
  const byLoad = loadCompared(exercise.weight_mode_snapshot);
  // A timed exercise compares whole seconds in the reps' place, wherever each set holds them.
  const timed = (sets: WorkoutSet[]) => isTimeMode(exercise.weight_mode_snapshot) ? sets.map(set => { const row = measuredSet(set, exercise.weight_mode_snapshot); return { ...row, actual_reps: row.actual_reps === null ? null : Math.round(row.actual_reps) }; }) : sets;
  const current = timed(exercise.sets), reference = timed(last.exercise.sets), now = best(current, byLoad), then = best(reference, byLoad);
  if (!now || !then) return { ...base, status: 'not_comparable', change: null, previous };
  if (now.load !== then.load) return { ...base, status: now.load > then.load ? 'improved' : 'declined', change: { kind: 'weight', amount: Math.round((now.load - then.load) * 100) / 100 }, previous };
  if (now.reps !== then.reps) return { ...base, status: now.reps > then.reps ? 'improved' : 'declined', change: { kind: 'reps', amount: now.reps - then.reps }, previous };
  // Same best set: the rest of the work decides, so a top set held while the others dropped is not "the same".
  const total = Math.round((volume(current, byLoad) - volume(reference, byLoad)) * 100) / 100;
  if (total !== 0) return { ...base, status: total > 0 ? 'improved' : 'declined', change: { kind: 'volume', amount: total }, previous };
  return { ...base, status: 'same', change: null, previous };
}
/** One read for "Entrenamiento guardado" and the completed session: highlights + per-exercise comparison. */
export async function readMobileSessionSummary(id: unknown, context: MobileSupabaseAuthenticatedContext, performance: RequestPerformanceContext, repRecords = false): Promise<SessionSummaryDto> {
  const auth = { supabase: context.supabase, userId: context.userId, requestPerformance: performance };
  const { sessionId, detail } = await completedSession(id, auth);
  const [history, configurations] = await Promise.all([histories(detail, auth, () => true), listSessionExerciseConfigurations(auth)]);
  const dto: SessionSummaryDto = { sessionId, ...highlightsOf(detail, history, configurations, repRecords),
    exercises: detail.exercises.map(exercise => exerciseComparison(exercise, earlier(history.get(exercise.exercise_id) ?? [], detail))) };
  if (!parseSessionSummary(dto, repRecords)) throw new Error('Invalid session summary');
  return dto;
}
