import type { MobileApiClient } from '@/api/client';
import type { RoutineDetail } from '@/api/routine-editor';
import type { TrainingHistorySession } from '@/api/training-history';

import { exerciseIdentity } from './routine-editor-model';
import { goalLabel, spokenLoad } from './session-today-model';

/** Entrenamiento 2.0, idea 5 · Preparar sesión: what the routine asks for and how long it usually takes. Nothing here writes. */
export const DURATION_SESSIONS = 5;
export const DURATION_MINIMUM = 3;

/**
 * The median of the last five eligible sessions of the routine; null with fewer than three, never a guess. Eligible: finished and not
 * discarded (the only ones the history has), of this same routine and with a known duration.
 */
export function estimatedDuration(sessions: readonly Pick<TrainingHistorySession, 'durationMilliseconds' | 'endedAt' | 'routineId'>[], routineId: string): { milliseconds: number; sessions: number } | null {
  const durations = sessions.filter(session => session.routineId === routineId && session.durationMilliseconds !== null && session.durationMilliseconds > 0)
    .sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt)).slice(0, DURATION_SESSIONS).map(session => session.durationMilliseconds!).sort((a, b) => a - b);
  if (durations.length < DURATION_MINIMUM) return null;
  const middle = durations.length / 2;
  return { milliseconds: Number.isInteger(middle) ? (durations[middle - 1]! + durations[middle]!) / 2 : durations[Math.floor(middle)]!, sessions: durations.length };
}

type Item = RoutineDetail['items'][number];
/** «3 series + 1 de calentamiento» and the confirmed plan. No plan is said as such, never as a zero. */
export function preparedExercise({ exercise, targets }: Item): { identity: string; sets: string; goal: string; spoken: string } {
  const warmups = targets.sets.filter(set => set.setKind === 'warmup').length, work = targets.sets.length - warmups;
  const sets = [`${work} ${work === 1 ? 'serie' : 'series'}`, warmups ? `${warmups} de calentamiento` : null].filter(Boolean).join(' + ');
  const goal = goalLabel(targets.sets, exercise.weightMode, targets.repsRange);
  const identity = exerciseIdentity(exercise);
  return { identity, sets, goal: goal ?? 'Sin objetivo', spoken: `${exercise.name}. ${identity ? `${identity.replaceAll(' · ', ', ')}. ` : ''}${sets.replace(' + ', ' y ')}. ${goal ? `Objetivo: ${spokenLoad(goal)}` : 'Sin objetivo'}` };
}

/** The reading the routine screen has on display travels with the tap, so opening from there asks for nothing. */
const handed = new WeakMap<MobileApiClient, RoutineDetail>();
export const handRoutine = (client: MobileApiClient, detail: RoutineDetail) => { handed.set(client, detail); };
export function handedRoutine(client: MobileApiClient | null, routineId: string): RoutineDetail | null {
  const detail = client ? handed.get(client) : undefined;
  return detail?.routine.id === routineId ? detail : null;
}
