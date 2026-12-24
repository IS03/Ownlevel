import { describe, expect, it } from '@jest/globals';
import { exerciseSetLabel } from './exercise-detail-model';
import { historyLoadLabel } from './active-session-model';
import { repsOverWeights, timedSessions } from './history-model';
import { setsLine } from './session-revisit-model';
import { liveProgress } from './session-progress-model';

const TIME = 'Tiempo (segundos)';
const set = (actualWeightKg: number | null, actualReps: number | null) => ({ actualWeightKg, actualReps });
describe('Tiempo: a recorded set always reads in seconds', () => {
  it('labels both shapes, and leaves the other modes alone', () => {
    expect([set(45, 1), set(45, null), set(null, 45), set(0, 45), set(null, null)].map(row => exerciseSetLabel(row, TIME))).toEqual(['45 s × 1', '45 s', '45 s', '45 s', '—']);
    expect(exerciseSetLabel(set(null, 45), 'Peso corporal')).toBe('45 reps');
    expect([set(45, 2), set(null, 45), set(null, null)].map(row => historyLoadLabel(row, TIME))).toEqual(['45 s × 2', '45 s', 'Sin carga ni reps registradas']);
    expect(historyLoadLabel(set(45, 2), 'Peso total')).toBe('45 kg × 2');
    expect(setsLine([{ ...set(null, 45), isCompleted: true }, { ...set(0, 40), isCompleted: true }], TIME)).toBe('45 · 40 s');
  });
  it('charts the seconds of the best set in one band', () => {
    const rows = timedSessions([{ sessionId: 'b', logDate: '2026-09-02', mark: { weightKg: 50, reps: 1 }, sets: [{ weightKg: 50, reps: 1 }] }, { sessionId: 'a', logDate: '2026-08-27', mark: { weightKg: null, reps: 40 } }], TIME);
    const { points, bands } = repsOverWeights(rows);
    expect(points.map(point => point.reps)).toEqual([40, 50]);
    expect(bands).toHaveLength(1);
    expect(rows[0]!.sets).toEqual([{ weightKg: null, reps: 50 }]);
    expect(timedSessions([{ mark: { weightKg: 50, reps: 1 } }], 'Peso total')).toEqual([{ mark: { weightKg: 50, reps: 1 } }]);
  });
  it('a plan with only its reps is not a time', () => {
    expect(liveProgress([{ id: 'x', name: 'Plancha', weightMode: TIME, sets: [{ isCompleted: false, targetReps: 1, targetWeightKg: null, actualReps: null, actualWeightKg: null }] }])?.next?.load).toBe('1 reps');
  });
});
