import { describe, expect, it } from '@jest/globals';
import type { InfluenceSuggestedKey, ProgressInfluenceSuggested } from '@/api/progress-influence';
import { selectInfluenceHighlights } from './influence-highlights';
import { groupDifference, meanText } from './influence-model';
import { addDays } from './progress-range';

type Candidate = Parameters<typeof selectInfluenceHighlights>[1][number];
type Batch = Parameters<typeof selectInfluenceHighlights>[0];
const batch: Batch = { today: '2026-12-01', period: { preset: '30', start: '2026-11-01', end: '2026-11-30', days: 30,
  previousStart: '2026-10-02', previousEnd: '2026-10-31', bucket: 'day', includesToday: false } };
const setups: Record<InfluenceSuggestedKey, Pick<Candidate, 'area'> & { outcome: string; unit: string; lag: 0 | 1 }> = {
  sleep_sets: { area: 'Descanso', outcome: 'training.sets', unit: 'series', lag: 1 },
  carbs_sets: { area: 'Alimentación', outcome: 'training.sets', unit: 'series', lag: 1 },
  training_kcal: { area: 'Entrenamiento', outcome: 'nutrition.kcal', unit: 'kcal', lag: 0 },
  steps_sleep: { area: 'Descanso', outcome: 'metric.00000000-0000-4000-8000-000000000001', unit: 'min', lag: 0 },
  training_water: { area: 'Hábitos y métricas', outcome: 'metric.00000000-0000-4000-8000-000000000002', unit: 'L', lag: 0 },
};
function candidate(key: InfluenceSuggestedKey, pairs: number, high = 0, low = 0, evidence: 'low' | 'clear' = 'low'): Candidate {
  const meta = setups[key];
  const split = 'day.training';
  const groupDays = Array.from({ length: pairs }, (_, index) => addDays(batch.period.start, index));
  const middle = Math.floor(pairs / 2);
  return { area: meta.area, title: key, reading: {
    key, definition: { split, cut: 'yes', lag: meta.lag, outcome: meta.outcome },
    measure: { split: { key: split, label: 'Entrenamiento', unit: null, valueType: 'boolean' },
      outcome: { key: meta.outcome, label: meta.outcome, unit: meta.unit, valueType: 'decimal' } },
    current: { status: 'ok', pairs, cut: null, high: { days: groupDays.slice(middle), average: high },
      low: { days: groupDays.slice(0, middle), average: low }, difference: high - low, differencePercent: null, evidence },
    reference: null,
  } };
}
const keys = (candidates: readonly Candidate[]) =>
  selectInfluenceHighlights(batch, candidates).map(({ reading }) => reading.key);

describe('influence highlights', () => {
  it('ranks coverage, ignoring Welch evidence and the magnitude and sign of differences', () => {
    const best = candidate('training_kcal', 25, 0, 0, 'low');
    const next = candidate('training_water', 22, 2, 4, 'low');
    const extreme = candidate('carbs_sets', 16, 90, 2, 'clear');
    expect(keys([extreme, next, best])).toEqual(['training_kcal', 'training_water']);
    expect(keys([candidate('training_kcal', 25, 80, 10, 'clear'),
      candidate('training_water', 22, 1, 1, 'clear'), candidate('carbs_sets', 16, 0, 0)])).toEqual(['training_kcal', 'training_water']);
    expect(groupDifference(best.reading)).toBe('0 kcal de diferencia');
    expect(meanText(0, best.reading.measure.outcome)).toBe('0 kcal');
  });

  it('looks for distinct areas and outcomes and leaves a single item when no partner qualifies', () => {
    const sleep = candidate('sleep_sets', 29), carbs = candidate('carbs_sets', 28), steps = candidate('steps_sleep', 26);
    expect(keys([carbs, sleep])).toEqual(['sleep_sets']);
    expect(keys([sleep, steps])).toEqual(['sleep_sets']);
    expect(keys([sleep, steps, carbs])).toEqual(['carbs_sets', 'steps_sleep']);
    expect(keys([sleep, carbs, candidate('training_water', 20)])).toEqual(['sleep_sets', 'training_water']);
  });

  it('breaks ties by the fixed batch key order regardless of response order', () => {
    const list = [candidate('training_water', 22), candidate('training_kcal', 22), candidate('steps_sleep', 22)];
    expect(keys(list)).toEqual(['training_kcal', 'steps_sleep']);
    expect(keys([...list].reverse())).toEqual(keys(list));
  });

  it('ranks by closed-date coverage with each question’s lag, and excludes insufficient groups and invalid coverage', () => {
    const noGroup = candidate('steps_sleep', 24);
    const current: ProgressInfluenceSuggested['questions'][number]['current'] = {
      status: 'insufficient', pairs: 24, cut: null, high: { days: Array(24).fill('2026-11-01') },
      low: { days: [] }, needed: 14, perGroupNeeded: 5, missing: 'split',
    };
    noGroup.reading.current = current;
    expect(keys([noGroup, candidate('sleep_sets', 30)])).toEqual([]);
    expect(keys([candidate('training_kcal', 22), candidate('carbs_sets', 22), noGroup])).toEqual(['carbs_sets', 'training_kcal']);
    const [chosen] = selectInfluenceHighlights(batch, [candidate('carbs_sets', 22)]);
    expect(chosen?.coverage).toMatchObject({ pairs: 22, days: 29, end: '2026-11-29' });
  });
});
