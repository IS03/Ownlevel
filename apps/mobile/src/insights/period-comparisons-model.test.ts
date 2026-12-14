import { describe, expect, it } from '@jest/globals';
import type { InsightsSource } from '../../../../src/lib/progress/insights-engine/types';
import { periodExploration } from '../../../../src/lib/progress/insights-engine/week-exploration';
import { createInsightsSnapshot, insightsPeriodSummary } from '../../../../src/lib/progress/insights-engine/read-model';
import type { InsightsPinnedPeriodSummary } from '@/api/performance-insights';
import { matchesPeriodAnchor, monthlyPeriodFacts, samePeriodRevision } from './period-comparisons-model';

const today = '2027-01-07';
const empty: InsightsSource = { sessions: [], exercises: [], sets: [], feelings: [], metricDefinitions: [], metricValues: [], meals: [] };
function summary(asOf: string): InsightsPinnedPeriodSummary {
  return { ...insightsPeriodSummary(createInsightsSnapshot(empty, { today: asOf, revision: 'r1', method: 2 }), []),
    view: 'period-at', asOf, today };
}

describe('period comparison data', () => {
  it('groups observations from a crossing week by date and takes medians from eligible original values', () => {
    const meals = [
      { date: '2026-10-01', calories: 0, proteinG: 20 },
      { date: '2026-10-31', calories: 100, proteinG: 30 },
      { date: '2026-10-31', calories: null, proteinG: 10 },
      { date: '2026-11-01', calories: 800, proteinG: 0 },
      { date: '2026-11-03', calories: 0, proteinG: 20 },
    ].map((meal, index) => ({
      ...meal, id: `meal-${index}`, consumedAt: null, consumedAtSource: null, rawInput: null,
      entryKind: 'meal', sourceType: 'manual', importRunId: null, carbsG: null, fatG: null,
    }));
    const observations = [
      { date: '2026-10-31', value: 80 }, { date: '2026-11-01', value: 91 }, { date: '2026-11-03', value: 81 },
    ];
    const data = periodExploration({ ...empty, meals }, observations, today, today, 'r1', 2);
    const [oct, nov, dec] = monthlyPeriodFacts(data);
    expect(oct).toMatchObject({ start: '2026-10-01', end: '2026-10-31', days: 31, daysWithMeals: 2,
      weight: { median: 80, count: 1 } });
    expect(oct?.nutrition[0]).toMatchObject({ count: 1, partial: 1, median: 0 });
    expect(oct?.nutrition[1]).toMatchObject({ count: 2, partial: 0, median: 30 });
    expect(nov?.nutrition[0]).toMatchObject({ count: 2, partial: 0, median: 400 });
    expect(nov?.nutrition[2]).toMatchObject({ count: 0, partial: 2, median: null });
    expect(nov?.weight).toEqual({ median: 86, count: 2 });
    expect(dec?.nutrition[0]).toMatchObject({ count: 0, partial: 0, median: null });
    expect(dec?.weight).toEqual({ median: null, count: 0 });
  });

  it('requires the requested civil period and the same source and method across year boundaries', () => {
    const current = summary(today);
    const previous = summary(current.period.start);
    expect(previous.period).toMatchObject({ start: '2026-07-01', end: '2026-09-30' });
    expect(matchesPeriodAnchor(previous, '2026-10-01')).toBe(true);
    expect(matchesPeriodAnchor(current, '2026-10-01')).toBe(false);
    expect(samePeriodRevision(current, previous)).toBe(true);
    expect(samePeriodRevision(current, { ...previous, sourceRevision: 'r2' })).toBe(false);
    expect(samePeriodRevision(current, { ...previous, performanceMethodVersion: 'changed' })).toBe(false);
  });
});
