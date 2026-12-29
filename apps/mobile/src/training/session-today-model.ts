import type { SessionSetDto } from '@/api/active-session';
import type { RepsRange } from '@/api/routine-editor';
import { TIME_MODE } from './active-session-model';
import { setLoadLabel } from './exercise-detail-model';

export const repsGoalLabel = ({ min, max }: RepsRange) => min === max ? String(min) : `${min}–${max}`;

/**
 * The plan of the working sets, null when none has one. It gives no number of sets: a set added today copies the plan of the last
 * one, so a count would pass it off as planned. Sets without a plan are said, never filled in.
 *
 * #994: the range of the exercise reads in place of the reps when every working set asks for the same number inside it («60 kg × 8–12»).
 * With different numbers, or one outside, both are said: neither is corrected.
 */
export function goalLabel(sets: readonly Pick<SessionSetDto, 'targetReps' | 'targetWeightKg' | 'setKind'>[], mode: string | null, repsRange?: RepsRange | null): string | null {
  const work = sets.filter(set => set.setKind !== 'warmup'), range = usableRange(repsRange, mode);
  const inPlace = range !== null && work.every(set => set.targetReps === work[0]!.targetReps && (set.targetReps === null || (set.targetReps >= range.min && set.targetReps <= range.max)));
  const labels = work.map(set => setLoadLabel(set.targetWeightKg, inPlace ? repsGoalLabel(range) : set.targetReps === null ? null : String(set.targetReps), mode));
  const planned = labels.filter(label => label !== null), without = labels.length - planned.length;
  if (!planned.length) return null;
  const shown = planned.filter((label, index) => label !== planned[index - 1]).join(' · ');
  return [shown, ...(without ? [`${without === 1 ? '1 serie' : `${without} series`} sin objetivo`] : []), ...(range && !inPlace ? [`rango ${repsGoalLabel(range)}`] : [])].join(' · ');
}
/** A range is only for sets counted in reps. One stored before a change of weight mode is kept and not shown. */
export const usableRange = (range: RepsRange | null | undefined, mode: string | null): RepsRange | null => mode === TIME_MODE ? null : range ?? null;
/** For VoiceOver: «×» and the dash of a range are read as words. */
export const spokenLoad = (label: string) => label.replace(/ × (\d[\d, –]*\d|\d)/g, (_match, reps: string) => ` por ${reps} ${reps === '1' ? 'rep' : 'reps'}`).replace(/(\d)–(\d)/g, '$1 a $2');
