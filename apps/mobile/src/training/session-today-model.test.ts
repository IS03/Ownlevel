import { describe, expect, it } from '@jest/globals';
import { goalLabel, repsGoalLabel, spokenLoad } from './session-today-model';

const goal = (load: number | null, reps: number | null, setKind?: 'work' | 'warmup') => ({ targetWeightKg: load, targetReps: reps, ...(setKind ? { setKind } : {}) });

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
