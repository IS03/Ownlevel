import type { QuickSessionHistoryDto, SessionDetailDto, SessionExerciseDto, SessionSetDto } from '@/api/active-session';
import type { ConfigurationView } from '@/api/training-exercise-configuration';
import { configurationIdentity } from '../../../../src/lib/mobile-api/training-exercise-configuration-contract';
import { normalizeWeightMode } from '../../../../src/lib/mobile-api/weight-modes';
import { quickSessions } from './active-session-model';
import { setLoadLabel } from './exercise-detail-model';

/**
 * Entrenamiento 2.0 D1 · «Para hoy»: what was planned, what was done last time and what is suggested, never mixed. Nothing here
 * writes: a value reaches today's sets only through the fields, the tap or «Usar».
 */

/** One number today. A range (D3) only has to give a different `max`: the label already reads «8–10». */
type RepsGoal = { min: number; max: number };
const repsGoal = (reps: number | null): RepsGoal | null => reps === null ? null : { min: reps, max: reps };
export const repsGoalLabel = ({ min, max }: RepsGoal) => min === max ? String(min) : `${min}–${max}`;

/**
 * The plan of the working sets, null when none has one. It gives no number of sets: a set added today copies the plan of the last
 * one, so a count would pass it off as planned. Sets without a plan are said, never filled in.
 */
export function goalLabel(sets: readonly Pick<SessionSetDto, 'targetReps' | 'targetWeightKg' | 'setKind'>[], mode: string | null): string | null {
  const work = sets.filter(set => set.setKind !== 'warmup');
  const labels = work.map(set => { const reps = repsGoal(set.targetReps); return setLoadLabel(set.targetWeightKg, reps && repsGoalLabel(reps), mode); });
  const planned = labels.filter(label => label !== null), without = labels.length - planned.length;
  if (!planned.length) return null;
  const shown = planned.filter((label, index) => label !== planned[index - 1]).join(' · ');
  return without ? `${shown} · ${without === 1 ? '1 serie' : `${without} series`} sin objetivo` : shown;
}
const workDone = (session: QuickSessionHistoryDto) => session.sets.filter(set => set.isCompleted && set.setKind !== 'warmup');
/** Every completed working set, as recorded: «60 kg × 8, 8, 7 · 62,5 kg × 6». */
export function lastTimeLabel(session: QuickSessionHistoryDto, mode: string | null): string | null {
  const groups: { weight: number | null; reps: number[] }[] = [];
  for (const set of workDone(session)) {
    const last = groups.at(-1);
    if (last && last.weight === set.actualWeightKg && last.reps.length && set.actualReps !== null) last.reps.push(set.actualReps);
    else groups.push({ weight: set.actualWeightKg, reps: set.actualReps === null ? [] : [set.actualReps] });
  }
  return groups.map(group => setLoadLabel(group.weight, group.reps.length ? group.reps.join(', ') : null, mode)).filter(label => label !== null).join(' · ') || null;
}
/** For VoiceOver: «×» and the dash of a range are read as words. */
export const spokenLoad = (label: string) => label.replace(/ × (\d[\d, –]*\d|\d)/g, (_match, reps: string) => ` por ${reps} ${reps === '1' ? 'rep' : 'reps'}`).replace(/(\d)–(\d)/g, '$1 a $2');

/** How an exercise was set up in an earlier session, as frozen in that session. */
export type ExerciseContext = { implement: string | null; weightMode: string | null };
/** Per earlier session: its exercises by id, or that its read failed. */
export type SessionContexts = ReadonlyMap<string, ReadonlyMap<string, ExerciseContext> | 'failed'>;
export type LastTime = { status: 'ready'; session: QuickSessionHistoryDto } | { status: 'none' } | { status: 'unavailable' }
  /** `sessionId`: the one whose frozen setup is still to be read; null while the variants are. */
  | { status: 'pending'; sessionId: string | null };

const implementOf = (value: string | null) => value?.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-AR') || null;
/**
 * The variant of an earlier session: null is «not recorded», undefined is «cannot be told». The server names the latest session with
 * a recorded variant, so anything after it has none, and nothing is known of the ones before it.
 */
function earlierVariant(item: NonNullable<ConfigurationView['item']>, session: QuickSessionHistoryDto): string | null | undefined {
  const known = item.previous;
  if (!known) return null;
  if (known.sessionId === session.sessionId.toLowerCase()) return configurationIdentity(known.value);
  return session.completedAt !== null && Date.parse(session.completedAt) > Date.parse(known.endedAt) ? null : undefined;
}
/**
 * The latest session that compares with today's exercise: same variant, implement and weight mode (which fixes the unit), the rule
 * of the server's load patterns (#537): two variants not recorded are the same unknown, a recorded one only matches itself.
 * The exercise id is not enough, because its implement and mode can be edited. What cannot be told is never shown as comparable.
 */
export function lastComparable(exercise: Pick<SessionExerciseDto, 'exerciseId' | 'implementSnapshot' | 'weightModeSnapshot'>, history: SessionDetailDto['quickHistory'],
  variant: { view: ConfigurationView | null; failed: boolean }, contexts: SessionContexts): LastTime {
  if (history.status !== 'ok') return { status: 'unavailable' };
  const candidates = quickSessions(history.data[exercise.exerciseId] ?? []).filter(session => workDone(session).length > 0);
  if (!candidates.length) return { status: 'none' };
  const item = variant.view?.item;
  if (!item) return variant.failed ? { status: 'unavailable' } : { status: 'pending', sessionId: null };
  const today = configurationIdentity(variant.view!.value);
  for (const session of candidates) {
    const earlier = earlierVariant(item, session);
    if (earlier === undefined) return { status: 'none' };
    if (earlier !== today) continue;
    const context = contexts.get(session.sessionId);
    if (!context) return { status: 'pending', sessionId: session.sessionId };
    if (context === 'failed') return { status: 'unavailable' };
    const then = context.get(exercise.exerciseId);
    if (then && implementOf(then.implement) === implementOf(exercise.implementSnapshot)
      && normalizeWeightMode(then.weightMode) === normalizeWeightMode(exercise.weightModeSnapshot)) return { status: 'ready', session };
  }
  return { status: 'none' };
}
