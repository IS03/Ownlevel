import { describe, expect, it } from '@jest/globals';
import type { QuickSessionHistoryDto, SessionSetDto } from '@/api/active-session';
import type { ConfigurationView } from '@/api/training-exercise-configuration';
import { goalLabel, lastComparable, lastTimeLabel, repsGoalLabel, spokenLoad, type SessionContexts } from './session-today-model';

const EX = '22222222-2222-4222-8222-222222222222';
const set = (load: number | null, reps: number | null, extra: Partial<SessionSetDto> = {}): SessionSetDto => ({ setNumber: 1, targetReps: null, targetWeightKg: null, targetRir: null,
  actualReps: reps, actualWeightKg: load, isCompleted: true, notes: null, ...extra });
const goal = (load: number | null, reps: number | null, setKind?: 'work' | 'warmup') => ({ targetWeightKg: load, targetReps: reps, ...(setKind ? { setKind } : {}) });
const session = (id: string, day: number, sets = [set(60, 8)]): QuickSessionHistoryDto => ({ sessionId: id, logDate: `2026-12-${day}`, completedAt: `2026-12-${day}T12:00:00Z`,
  routineId: null, routineName: 'A', decision: 'maintain', sets });

describe('Objetivo', () => {
  it.each([
    ['uniform', [goal(60, 8), goal(60, 8)], 'Peso total', '60 kg × 8'],
    ['by set', [goal(60, 8), goal(62.5, 6)], 'Peso total', '60 kg × 8 · 62,5 kg × 6'],
    ['reps only', [goal(null, 8)], 'Peso total', '8 reps'],
    ['load only', [goal(60, null)], 'Peso total', '60 kg'],
    ['a planned zero is a value', [goal(0, 8)], 'Peso total', '0 kg × 8'],
    ['bodyweight', [goal(null, 12)], 'Peso corporal', '12 reps'],
    ['time', [goal(45, 1)], 'Tiempo (segundos)', '45 s × 1'],
    ['units', [goal(5, 10)], 'Lingotes (no kg)', '5 placas × 10'],
    ['a set without a plan is said', [goal(60, 8), goal(null, null)], 'Peso total', '60 kg × 8 · 1 serie sin objetivo'],
    ['warm-ups are not the plan', [goal(20, 10, 'warmup'), goal(60, 8, 'work')], 'Peso total', '60 kg × 8'],
    ['none', [goal(null, null)], 'Peso total', null],
    ['only a warm-up', [goal(20, 10, 'warmup')], 'Peso total', null],
  ])('%s', (_name, sets, mode, expected) => { expect(goalLabel(sets, mode)).toBe(expected); });
  it('reads one number today and is ready for a range', () => {
    expect(repsGoalLabel({ min: 8, max: 8 })).toBe('8'); expect(repsGoalLabel({ min: 8, max: 10 })).toBe('8–10');
    expect(spokenLoad('60 kg × 8–10 · 62,5 kg × 6')).toBe('60 kg por 8 a 10 reps · 62,5 kg por 6 reps'); expect(spokenLoad('45 s × 1')).toBe('45 s por 1 rep');
  });
});
describe('Última vez', () => {
  it('shows every completed working set as recorded, and nothing pending or of warm-up', () => {
    const done = [set(20, 10, { setKind: 'warmup' }), set(60, 8), set(60, 8), set(60, 7), set(62.5, 6), set(70, 1, { isCompleted: false })];
    expect(lastTimeLabel(session('s', 10, done), 'Peso total')).toBe('60 kg × 8, 8, 7 · 62,5 kg × 6');
    expect(lastTimeLabel(session('s', 10, [set(null, 12), set(null, 10)]), 'Peso corporal')).toBe('12, 10 reps');
    expect(lastTimeLabel(session('s', 10, [set(0, 8)]), 'Peso total')).toBe('0 kg × 8');
    expect(spokenLoad('60 kg × 8, 8, 7 · 62,5 kg × 6')).toBe('60 kg por 8, 8, 7 reps · 62,5 kg por 6 reps');
  });
  const exercise = { exerciseId: EX, implementSnapshot: 'Barra', weightModeSnapshot: 'Peso total' };
  const history = (...rows: QuickSessionHistoryDto[]) => ({ status: 'ok' as const, data: { [EX]: rows } });
  const variant = (today: string | null, previous: { id: string; label: string; day: number } | null = null) => {
    const value = today === null ? null : { kind: 'recorded' as const, label: today, source: 'entered' as const, repeatedFrom: null };
    return { failed: false, view: { state: 'saved', value, item: { sessionExerciseId: EX, exerciseId: EX, revision: 1, value: value && { ...value, recordedPhase: 'during_session' },
      previous: previous && { sessionExerciseId: EX, sessionId: previous.id, endedAt: `2026-12-${previous.day}T12:00:00Z`, value: { kind: 'recorded', label: previous.label } } } } as ConfigurationView };
  };
  const context = (rows: Record<string, [string | null, string | null] | 'failed'>): SessionContexts => new Map(Object.entries(rows).map(([id, row]) =>
    [id, row === 'failed' ? row : new Map([[EX, { implement: row[0], weightMode: row[1] }]])]));
  const same: [string, string] = [' barra ', 'peso total'];
  const rows = history(session('new', 20), session('old', 10));
  it('takes the latest one with the same setup, whatever the spelling', () => {
    expect(lastComparable(exercise, rows, variant(null), context({ new: same }))).toMatchObject({ status: 'ready', session: { sessionId: 'new' } });
    expect(lastComparable(exercise, rows, variant('agarre neutro', { id: 'new', label: 'Agarre neutro', day: 20 }), context({ new: same }))).toMatchObject({ session: { sessionId: 'new' } });
  });
  it.each<[string, [string | null, string | null]]>([['implement', ['Mancuernas', 'Peso total']], ['unit', ['Barra', 'Lingotes (no kg)']], ['mode', ['Barra', 'Por mancuerna']], ['unknown implement', [null, 'Peso total']]])(
    'another %s does not count: it looks further back or shows none', (_name, other) => {
      expect(lastComparable(exercise, rows, variant(null), context({ new: other, old: same }))).toMatchObject({ status: 'ready', session: { sessionId: 'old' } });
      expect(lastComparable(exercise, rows, variant(null), context({ new: other, old: other }))).toEqual({ status: 'none' });
    });
  it('another variant does not count, nor a recorded one against an unknown one', () => {
    const read = context({ new: same, old: same });
    expect(lastComparable(exercise, rows, variant('Prono', { id: 'new', label: 'Neutro', day: 20 }), read)).toEqual({ status: 'none' });
    expect(lastComparable(exercise, rows, variant(null, { id: 'new', label: 'Neutro', day: 20 }), read)).toEqual({ status: 'none' });
    expect(lastComparable(exercise, rows, variant('Neutro'), read)).toEqual({ status: 'none' });
    expect(lastComparable(exercise, rows, variant('Neutro', { id: 'old', label: 'Neutro', day: 10 }), read)).toMatchObject({ session: { sessionId: 'old' } });
  });
  it('skips sessions with nothing done, and tells none, pending and failed apart', () => {
    expect(lastComparable(exercise, history(), variant(null), new Map())).toEqual({ status: 'none' });
    expect(lastComparable(exercise, history(session('new', 20, [set(20, 10, { setKind: 'warmup' })])), variant(null), new Map())).toEqual({ status: 'none' });
    expect(lastComparable(exercise, rows, variant(null), new Map())).toEqual({ status: 'pending', sessionId: 'new' });
    expect(lastComparable(exercise, rows, { view: null, failed: false }, new Map())).toEqual({ status: 'pending', sessionId: null });
    expect(lastComparable(exercise, rows, { view: null, failed: true }, new Map())).toEqual({ status: 'unavailable' });
    expect(lastComparable(exercise, rows, variant(null), context({ new: 'failed' }))).toEqual({ status: 'unavailable' });
    expect(lastComparable(exercise, { status: 'unavailable' }, variant(null), new Map())).toEqual({ status: 'unavailable' });
  });
});
