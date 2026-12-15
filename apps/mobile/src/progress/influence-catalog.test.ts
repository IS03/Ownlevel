import { describe, expect, it } from '@jest/globals';
import { METRIC_SYSTEM_IDENTITY, metricDefinitionActions, type MetricDefinition, type MetricSystemKey } from '@/api/metric-definitions';
import { INFLUENCE_SUGGESTED_KEYS, validInfluenceDefinition, type InfluenceReading } from '@/api/progress-influence';
import { calculateInfluence, influenceDates, weightChangeByDate } from '../../../../src/lib/mobile-api/progress-influence-model';
import { influenceCatalog } from './influence-catalog';
import { groupDifference, influenceCoverage, insufficientText, meanText } from './influence-model';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function metric(n: number, systemKey: MetricSystemKey | null, isActive = true, customName = 'Energía'): MetricDefinition {
  const identity = systemKey ? METRIC_SYSTEM_IDENTITY[systemKey] : { name: customName, unit: 'puntos', valueType: 'integer' as const };
  return { id: uuid(n), systemKey, isActive, ...identity, target: null, sortOrder: n, hasHistory: false,
    updatedAt: '2026-11-01T03:00:00Z', actions: metricDefinitionActions({ systemKey, isActive, hasHistory: false }) };
}
const defs = [metric(1, 'sleep'), metric(2, 'steps'), metric(3, 'water'), metric(4, 'mate'), metric(5, null)];
const byId = (entries = defs) => new Map(influenceCatalog(entries).map(row => [row.id, row]));

describe('I1 catalog against the manual contract', () => {
  it.each<[string, string, 'yes' | 'median', 0 | 1, string]>([
    ['sleep_sets', `metric.${uuid(1)}`, 'median', 1, 'training.sets'],
    ['carbs_sets', 'nutrition.carbs', 'median', 1, 'training.sets'],
    ['training_kcal', 'day.training', 'yes', 0, 'nutrition.kcal'],
    ['steps_sleep', `metric.${uuid(2)}`, 'median', 0, `metric.${uuid(1)}`],
    ['training_water', 'day.training', 'yes', 0, `metric.${uuid(3)}`],
    ['training-protein', 'day.training', 'yes', 0, 'nutrition.protein'],
    ['training-next-kcal', 'day.training', 'yes', 1, 'nutrition.kcal'],
    ['sleep-strength', `metric.${uuid(1)}`, 'median', 1, 'strength.own'],
    ['carbs-strength', 'nutrition.carbs', 'median', 0, 'strength.own'],
    ['work-minutes', 'day.work', 'yes', 0, 'training.minutes'],
    ['kcal-weight', 'nutrition.kcal', 'median', 0, 'body.weight_change'],
    ['work-steps', 'day.work', 'yes', 0, `metric.${uuid(2)}`],
    ['work-mate', 'day.work', 'yes', 0, `metric.${uuid(4)}`],
    ['work-next-sleep', 'day.work', 'yes', 1, `metric.${uuid(1)}`],
    ['protein-next-sets', 'nutrition.protein', 'median', 1, 'training.sets'],
    ['sleep-kcal', `metric.${uuid(1)}`, 'median', 0, 'nutrition.kcal'],
    [`training-metric-${uuid(5)}`, 'day.training', 'yes', 0, `metric.${uuid(5)}`],
    ['training-fat', 'day.training', 'yes', 0, 'nutrition.fat'],
    ['training-carbs', 'day.training', 'yes', 0, 'nutrition.carbs'],
    ['work-water', 'day.work', 'yes', 0, `metric.${uuid(3)}`],
  ])('resolves %s with the approved measures, cut and lag', (id, split, cut, lag, outcome) => {
    const item = byId().get(id);
    expect(item?.status).toBe('ready');
    if (item?.status !== 'ready') return;
    expect(item.definition).toEqual({ split, cut, lag, outcome });
    expect(validInfluenceDefinition(item.definition)).toBe(true);
  });

  it('preserves suggested keys and distinguishes archived, ambiguous and merely same-name metrics', () => {
    const entries = byId([metric(1, 'sleep', false), metric(3, 'water'), metric(4, 'water'), metric(6, null, true, 'Pasos'), metric(7, null, false)]);
    expect([...entries.values()].flatMap(row => row.suggested ? [row.suggested] : [])).toEqual(INFLUENCE_SUGGESTED_KEYS);
    expect(entries.get('steps_sleep')).toMatchObject({ status: 'requires_metric', detail: expect.stringContaining('Sueño') });
    expect(entries.get('work-steps')).toMatchObject({ status: 'unverified' });
    expect(entries.get('training_water')).toMatchObject({ status: 'unverified' });
    expect(entries.has(`training-metric-${uuid(7)}`)).toBe(false);
    expect(entries.get(`training-metric-${uuid(6)}`)).toMatchObject({ status: 'ready', definition: { outcome: `metric.${uuid(6)}` } });
  });
});

describe('descriptive answers', () => {
  const range = { start: '2026-11-01', end: '2026-11-20' };
  const dates = influenceDates(range);
  const base: InfluenceReading = {
    definition: { split: 'day.training', cut: 'yes', lag: 1, outcome: 'training.sets' },
    measure: { split: { key: 'day.training', label: 'Día de entrenamiento', unit: null, valueType: 'boolean' },
      outcome: { key: 'training.sets', label: 'Series', unit: 'series', valueType: 'integer' } },
    current: { status: 'insufficient', pairs: 0, needed: 14, perGroupNeeded: 5, missing: 'outcome', cut: null, high: { days: [] }, low: { days: [] } },
    reference: null,
  };

  it('counts calendar dates whose lag and outcome window have closed, while zero still pairs', () => {
    const split = new Map(dates.map((date, i) => [date, i % 2 === 0]));
    const outcome = new Map(dates.slice(3).map(date => [date, 0]));
    const current = calculateInfluence(range, range.end, base.definition, split, outcome);
    expect(current.pairs).toBe(16);
    expect(influenceCoverage({ ...base, current }, range, range.end)).toMatchObject({ days: 18, pairs: 16, end: '2026-11-18' });
    expect(groupDifference({ ...base, current })).toBe('0 series de diferencia');
    const weight = { ...base, definition: { ...base.definition, outcome: 'body.weight_change' } };
    expect(influenceCoverage(weight, range, range.end)).toMatchObject({ days: 11, pairs: 0, end: '2026-11-11' });
    expect(influenceCoverage(weight, { start: '2026-11-14', end: range.end }, range.end).days).toBe(0);
  });

  it('keeps tied group thresholds separate from pair coverage', () => {
    const definition = { split: 'nutrition.protein', cut: 'median', lag: 0, outcome: 'training.sets' } as const;
    const fixed = new Map(dates.map(date => [date, 0]));
    const current = calculateInfluence(range, range.end, definition, fixed, fixed);
    expect(current).toMatchObject({ status: 'insufficient', pairs: 19, cut: 0, low: { days: [] } });
    if (current.status === 'insufficient') expect(insufficientText(current)).toBe('Ya hay 19 días con ambos datos. Hacen falta al menos 5 en cada grupo.');
    expect(meanText(0.5, base.measure.outcome)).toBe('0,5 series');
  });

  it('verifies the weekly median direction and the closed tail against the existing engine', () => {
    const weights = dates.map((date, i) => ({ date, weight: 65 + i }));
    const result = weightChangeByDate(weights, range, range.end);
    expect(result.get('2026-11-07')).toBe(7);
    expect(result.get('2026-11-12')).toBe(7);
    expect(result.has('2026-11-13')).toBe(false);
  });
});
