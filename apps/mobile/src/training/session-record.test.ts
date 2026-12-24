import { describe, expect, it } from '@jest/globals';
import type { RecordReferenceBlock } from '../../../../src/lib/mobile-api/training-record-reference';
import type { SessionExerciseDraft } from './active-session-model';
import { sessionRecord, type SessionVariant } from './session-record';

type Set = SessionExerciseDraft['sets'][number];
const set = (localId: string, actualWeightKg: string, actualReps: string, more: Partial<Set> = {}): Set => ({ localId, setNumber: 1, targetReps: null, targetWeightKg: null, targetRir: null,
  notes: null, isCompleted: true, setKind: 'work', actualWeightKg, actualReps, ...more });
const block = (sets: [number, number][], more: Partial<RecordReferenceBlock> = {}): RecordReferenceBlock => ({ weightMode: 'Peso total', implement: 'Barra', configuration: null,
  sets: sets.map(([load, reps]) => ({ load, reps })), ...more });
const read = (sets: Set[], earlier: RecordReferenceBlock[] | undefined = [block([[80, 8], [70, 12]])], variant: SessionVariant = null, mode = 'Peso total', implement: string | null = 'Barra') =>
  sessionRecord({ weightModeSnapshot: mode, implementSnapshot: implement }, sets, variant, earlier);

describe('#931 · the record of the session, from what is on screen', () => {
  it('one trophy per exercise, on the set that leads, with the mark it beat', () => {
    expect(read([set('a', '80', '8'), set('b', '82,5', '6'), set('c', '85', '3')])).toEqual({ localId: 'c', before: 'Antes: 80 kg × 8', spoken: 'Antes, 80 kilos por 8.' });
    expect(read([set('a', '80', '9'), set('b', '70', '13')])).toMatchObject({ localId: 'a', before: 'Antes: 80 kg × 8' });
    expect(read([set('a', '70', '13')])).toMatchObject({ localId: 'a', before: 'Antes: 70 kg × 12', spoken: 'Antes, 70 kilos por 12.' });
  });
  it('goes away with whatever stops holding it', () => {
    const before = [set('a', '80', '8'), set('b', '85', '5')];
    expect(read(before)?.localId).toBe('b');
    expect(read([before[0], { ...before[1], isCompleted: false }])).toBeNull();
    expect(read([before[0], { ...before[1], setKind: 'warmup' }])).toBeNull();
    expect(read([before[0], { ...before[1], actualWeightKg: '80' }])).toBeNull();
    expect(read([before[0]])).toBeNull();
    expect(read([before[0], { ...before[1], actualReps: '' }])).toBeNull();
    expect(read([before[0], { ...before[1], actualWeightKg: '8x' }])).toBeNull();
  });
  it('follows the variant: unrecorded only against unrecorded, and unknown is not unrecorded', () => {
    const earlier = [block([[80, 8]]), block([[60, 8]], { configuration: { kind: 'recorded', label: 'Agarre cerrado' } })];
    const today = [set('a', '65', '8')];
    expect(read(today, earlier, null)).toBeNull();
    expect(read(today, earlier, { kind: 'recorded', label: 'agarre cerrado' })?.before).toBe('Antes: 60 kg × 8');
    expect(read(today, earlier, { kind: 'recorded', label: 'Otro' })).toBeNull();
    expect(sessionRecord({ weightModeSnapshot: 'Peso total', implementSnapshot: 'Barra' }, [set('a', '100', '8')], undefined, earlier)).toBeNull();
  });
  it('never invents one: no reference, no history, another implement or mode, unknown implement, bodyweight and time', () => {
    const today = [set('a', '100', '10')];
    expect(sessionRecord({ weightModeSnapshot: 'Peso total', implementSnapshot: 'Barra' }, today, null, undefined)).toBeNull();
    expect(read(today, [])).toBeNull();
    expect(read(today, [block([[80, 8]], { implement: 'Mancuernas' })])).toBeNull();
    expect(read(today, undefined, null, 'Por brazo')).toBeNull();
    expect(read(today, undefined, null, 'Peso total', null)).toBeNull();
    for (const mode of ['Peso corporal', 'Tiempo (segundos)']) expect(read(today, [block([[80, 8]], { weightMode: mode })], null, mode)).toBeNull();
  });
  it('plates compare with plates and read as plates', () => {
    expect(read([set('a', '9', '10')], [block([[8, 12]], { weightMode: 'Lingotes (no kg)' })], null, 'Lingotes (no kg)')).toEqual({ localId: 'a', before: 'Antes: 8 placas × 12', spoken: 'Antes, 8 placas por 12.' });
  });
});
