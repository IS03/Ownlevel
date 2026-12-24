import type { SessionSetDto } from '@/api/active-session';
import { setLoadLabel } from './exercise-detail-model';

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
/** For VoiceOver: «×» and the dash of a range are read as words. */
export const spokenLoad = (label: string) => label.replace(/ × (\d[\d, –]*\d|\d)/g, (_match, reps: string) => ` por ${reps} ${reps === '1' ? 'rep' : 'reps'}`).replace(/(\d)–(\d)/g, '$1 a $2');
