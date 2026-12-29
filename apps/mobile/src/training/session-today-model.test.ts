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
  it('reads a range and says it with words', () => {
    expect(repsGoalLabel({ min: 8, max: 8 })).toBe('8'); expect(repsGoalLabel({ min: 8, max: 10 })).toBe('8–10');
    expect(spokenLoad('60 kg × 8–10 · 62,5 kg × 6')).toBe('60 kg por 8 a 10 reps · 62,5 kg por 6 reps'); expect(spokenLoad('45 s × 1')).toBe('45 s por 1 rep');
  });
});

describe('#994 · rango', () => {
  const range = { min: 8, max: 12 };
  it.each([
    ['in place of the same number', [goal(60, 9), goal(60, 9)], 'Peso total', '60 kg × 8–12'],
    ['loads by set stay', [goal(60, 9), goal(62.5, 9)], 'Peso total', '60 kg × 8–12 · 62,5 kg × 8–12'],
    ['without a number', [goal(60, null)], 'Peso total', '60 kg × 8–12'],
    ['alone', [goal(null, null)], 'Peso total', '8–12 reps'],
    ['a target outside it is said, not corrected', [goal(60, 14)], 'Peso total', '60 kg × 14 · rango 8–12'],
    ['different numbers are not flattened', [goal(60, 12), goal(60, 8)], 'Peso total', '60 kg × 12 · 60 kg × 8 · rango 8–12'],
    ['a warm-up does not count', [goal(20, 15, 'warmup'), goal(60, 9, 'work')], 'Peso total', '60 kg × 8–12'],
    ['time has no range', [goal(45, 1)], 'Tiempo (segundos)', '45 s × 1'],
    ['only a warm-up', [goal(20, 10, 'warmup')], 'Peso total', null],
  ])('%s', (_name, sets, mode, expected) => { expect(goalLabel(sets, mode, range)).toBe(expected); });
  it('without a range everything reads as before', () => { for (const none of [null, undefined]) expect(goalLabel([goal(60, 8)], 'Peso total', none)).toBe('60 kg × 8'); });
  it('VoiceOver reads the range of the pending set', () => { expect(spokenLoad('Serie 1 de 3 · 8–12 reps')).toBe('Serie 1 de 3 · 8 a 12 reps'); });
});
