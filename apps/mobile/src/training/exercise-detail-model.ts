import { fetchSessionDetail, type SessionSetDto } from '@/api/active-session';
import { fetchTrainingExerciseHistory, type TrainingExerciseHistorySession } from '@/api/training-history';
import type { MobileApiClient } from '@/api/client';
import type { MobileApiReadResult } from '@/api/results';
import { isTimeMode, timeSetSeconds } from '@/api/weight-modes';
import { exerciseUnavailable } from './use-exercise-library';
export type LastExerciseRead = { latest: TrainingExerciseHistorySession | null; sets: SessionSetDto[]; weightMode: string | null };
export async function fetchLastExercise(client: MobileApiClient, exerciseId: string, signal?: AbortSignal): Promise<MobileApiReadResult<LastExerciseRead>> {
  const history = await fetchTrainingExerciseHistory(client, exerciseId, 1, signal);
  if (history.status !== 'ok') return history;
  if (!history.data.latest) return { ...history, data: { latest: null, sets: [], weightMode: null } };
  const session = await fetchSessionDetail(client, history.data.latest.sessionId, signal);
  if (session.status !== 'ok') return { ...exerciseUnavailable, meta: session.meta };
  const exercise = session.data.exercises.find(item => item.exerciseId === exerciseId);
  if (!exercise || session.data.session.status !== 'completed') return { ...exerciseUnavailable, meta: session.meta };
  return { ...history, data: { latest: history.data.latest, sets: exercise.payload.sets.filter(set => set.isCompleted), weightMode: exercise.weightModeSnapshot } };
}
/** What a set did, in its mode. A recorded timed set always reads in seconds: the ones from before the timer hold them in the reps. */
export function exerciseSetLabel(set: Pick<SessionSetDto, 'actualWeightKg' | 'actualReps'>, mode: string | null): string {
  if (isTimeMode(mode) && !(set.actualWeightKg !== null && set.actualWeightKg > 0)) {
    const seconds = timeSetSeconds(set.actualReps, set.actualWeightKg);
    return seconds === null ? '—' : `${decimal(seconds)} s`;
  }
  return setLoadLabel(set.actualWeightKg, set.actualReps === null ? null : decimal(set.actualReps), mode) ?? '—';
}
const decimal = (value: number) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(value);
/** Load × reps in the unit of the mode; `reps` is already text, so it can be several sets or a range. Null when there is neither. */
export function setLoadLabel(load: number | null, reps: string | null, mode: string | null): string | null {
  const alone = reps === null ? null : `${reps} reps`;
  if (mode === 'Peso corporal') return alone;
  const unit = mode === 'Lingotes (no kg)' ? 'placas' : mode === 'Tiempo (segundos)' ? 's' : ['Peso total', 'Por mancuerna', 'Por brazo', 'Total con barra'].includes(mode ?? '') ? 'kg' : null;
  const weight = load === null ? null : `${decimal(load)}${unit ? ` ${unit}` : ''}`;
  return weight && reps !== null ? `${weight} × ${reps}` : weight ?? alone;
}
