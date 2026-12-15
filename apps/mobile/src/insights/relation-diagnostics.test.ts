import { describe, expect, it } from '@jest/globals';
import type { InsightsRelationDetail } from '@/api/performance-insights';
import { evaluateAssociations } from '../../../../src/lib/progress/insights-engine/associations';
import { seededRandom } from '../../../../src/lib/progress/insights-engine/stats';
import type { AssociationResult, Candidate, ObservationRow } from '../../../../src/lib/progress/insights-engine/types';
import { exploratoryChecklist } from './relation-diagnostics';

const dateAt = (day: number) => new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
const definition = { id: 'metric:synthetic:same_day', family: 'metric', window: 'same_day', subject: 'synthetic', temporalBasis: 'same_day_unordered' } as const;
const dateRows = (outcomes: number[]): ObservationRow[] =>
  outcomes.map((y, i) => ({ date: dateAt(i), y, ySensitivity: y, routineKey: null }));
const series = (values: (number | null)[]): Candidate => ({
  definition, exclusions: {}, values: new Map(values.flatMap((value, i) => value === null ? [] : [[dateAt(i), value] as const])),
});
const response = (item: AssociationResult): InsightsRelationDetail => ({
  view: 'relation', contractVersion: 'performance-insights/1', methodVersion: 'insights-engine/2',
  performanceMethodVersion: 'synthetic', today: '2027-01-01', integrity: 'valid', sourceRevision: 'synthetic',
  lane: 'strict', id: item.id, item, metrics: [], pairs: [], pairsTotal: item.pairs,
});
const evaluate = (ys: number[], xs: (number | null)[]) => evaluateAssociations(dateRows(ys), [series(xs)]).items[0]!;
const ys = Array.from({ length: 120 }, seededRandom(7));
const independent = Array.from({ length: 120 }, seededRandom(100));

describe('exploratory conditions on the published reading', () => {
  it('shows failed conditions for a weak engine result, treats null absence as unknown, and keeps a recorded zero', () => {
    const item = evaluate(ys, [0, ...independent.slice(1)]);
    expect(item).toMatchObject({ reason: 'weak_or_unstable', pairs: 120 });
    const checks = exploratoryChecklist(response(item))!;
    expect(checks.filter(check => check.status === 'fail').length).toBeGreaterThan(1);
    expect(checks.find(check => check.id === 'absence')?.status).toBe('unknown');
  });

  it('detects material selective absence even when other conditions pass', () => {
    const item = evaluate(ys, ys.map(y => y > 0.55 ? null : y));
    expect(item.reason).toBe('weak_or_unstable');
    expect(exploratoryChecklist(response(item))!.find(check => check.id === 'absence')?.status).toBe('fail');
  });

  it('keeps passed signals and ineligible reasons out of the failed-gate checklist', () => {
    const strong = evaluate(ys, ys);
    expect(strong.reason).toBe('passes_exploratory_gate');
    expect(exploratoryChecklist(response(strong))).toBeNull();
    const ineligible = [ys.slice(0, 19), ys.map(() => 0), ys.map((_, i) => i), ys.map((_, i) => i >= 50 && i < 53 ? 1 : 0)]
      .map(xs => evaluate(ys, xs));
    expect(ineligible.map(item => item.reason)).toEqual(['too_few_pairs', 'no_variation', 'no_local_variation', 'sparse_variation']);
    expect(ineligible.map(item => exploratoryChecklist(response(item)))).toEqual([null, null, null, null]);
  });

  it('uses inclusive magnitude and p limits and treats exactly 15 points of absence as material', () => {
    const item = evaluate(ys, independent);
    const patched = response({ ...item, rho: -0.25, localRho: -0.15, permutationP: 0.05,
      stability: { ...item.stability, selectiveAbsenceGap: -0.15 } });
    expect(exploratoryChecklist(patched)!.map(check => check.status)).toEqual(['pass', 'pass', 'pass', 'pass', 'fail']);
    const below = response({ ...item, rho: -0.2499999, localRho: 0.1499999, permutationP: 0.0500001,
      stability: { ...item.stability, selectiveAbsenceGap: 0.1499999 } });
    expect(exploratoryChecklist(below)!.map(check => check.status)).toEqual(['fail', 'fail', 'fail', 'fail', 'pass']);
  });

  it('separates actual zeros from missing coefficients and rejects unmatched methods', () => {
    const item = evaluate(ys, independent);
    const detail = response({ ...item, rho: null, localRho: 0, permutationP: null,
      stability: { ...item.stability, selectiveAbsenceGap: 0 } });
    expect(exploratoryChecklist(detail)!.map(check => check.status)).toEqual(['unknown', 'fail', 'unknown', 'unknown', 'pass']);
    expect(exploratoryChecklist({ ...detail, lane: 'partial' })).toBeNull();
    expect(exploratoryChecklist({ ...detail, methodVersion: 'unknown' } as unknown as InsightsRelationDetail)).toBeNull();
  });
});
