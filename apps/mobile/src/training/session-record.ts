import type { SessionExerciseDto } from '@/api/active-session';
import { configurationIdentity } from '../../../../src/lib/mobile-api/training-exercise-configuration-contract';
import { trainingRecord } from '../../../../src/lib/mobile-api/training-record';
import { referenceBlocks, type RecordReferenceBlock } from '../../../../src/lib/mobile-api/training-record-reference';
import type { SessionExerciseDraft } from './active-session-model';
import { exerciseSetLabel } from './exercise-detail-model';

/** The set that holds today's record so far, and the mark it beat. */
export type SessionRecord = { localId: string; before: string; spoken: string };
/** Today's variant as shown; `undefined` while it is not known, which is not «sin registrar». */
export type SessionVariant = { kind: string; label: string | null } | null | undefined;

/** Unfinished typing («82,») still reads; anything else is not a value and does not count. */
const typed = (value: string) => /^\d+(?:[.,]\d*)?$/.test(value.trim()) ? Number(value.trim().replace(',', '.')) : null;
const amount = (value: number, one: string, many: string) => `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(value)} ${value === 1 ? one : many}`;

/**
 * #931 · The provisional record of one exercise, from what is on screen, saved or not. The finish summary has the last word.
 * Without the earlier marks or without knowing today's variant there is no record, never a guessed one. Nothing is stored.
 */
export function sessionRecord(exercise: Pick<SessionExerciseDto, 'weightModeSnapshot' | 'implementSnapshot'>, sets: SessionExerciseDraft['sets'],
  variant: SessionVariant, earlier: readonly RecordReferenceBlock[] | undefined): SessionRecord | null {
  if (!earlier?.length || variant === undefined) return null;
  const record = trainingRecord([{ mode: exercise.weightModeSnapshot, implement: exercise.implementSnapshot, configuration: configurationIdentity(variant),
    sets: sets.filter(set => set.isCompleted && set.setKind !== 'warmup').map(set => ({ localId: set.localId, load: typed(set.actualWeightKg), reps: typed(set.actualReps) })) }],
  referenceBlocks(earlier));
  if (!record) return null;
  const { load, reps } = record.previous;
  return { localId: record.set.localId, before: `Antes: ${exerciseSetLabel({ actualWeightKg: load, actualReps: reps }, exercise.weightModeSnapshot)}`,
    spoken: `Antes, ${record.unit === 'kg' ? amount(load, 'kilo', 'kilos') : amount(load, 'placa', 'placas')} por ${reps}.` };
}
