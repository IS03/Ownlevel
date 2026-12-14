import type { InsightsPinnedPeriodSummary, PeriodExploration } from '@/api/performance-insights';
import { daysBetween, addDays } from '@/progress/progress-range';
import { median } from '../../../../src/lib/progress/body-evolution/weekly';
import { isNewBodyWeight } from '../../../../src/lib/mobile-api/body-contract';
import { periodOf } from '../../../../src/lib/progress/insights-engine/period-range';
import { PERIOD_NUTRIENTS } from './period-model';

type Summary = InsightsPinnedPeriodSummary;
type PeriodReading = Summary | PeriodExploration;

export function matchesPeriodAnchor(reading: PeriodReading, asOf: string) {
  const expected = periodOf(asOf);
  return reading.asOf === asOf && reading.period.start === expected.start && reading.period.end === expected.end
    && reading.period.days === expected.days;
}

export function samePeriodRevision(a: Summary, b: PeriodReading) {
  return a.sourceRevision === b.sourceRevision && a.methodVersion === b.methodVersion
    && a.performanceMethodVersion === b.performanceMethodVersion && a.periodMethodVersion === b.periodMethodVersion
    && a.contractVersion === b.contractVersion;
}

/** Weeks are transport only. Date-grained observations are the source of every monthly result. */
export function monthlyPeriodFacts(data: PeriodExploration) {
  const rows = data.weeks.flatMap(week => week.days);
  return data.period.months.map((month, index) => {
    const start = `${month}-01`;
    const next = data.period.months[index + 1];
    const end = next ? addDays(`${next}-01`, -1) : data.period.end;
    const observations = rows.filter(row => row.date >= start && row.date <= end);
    const recorded = observations.flatMap(row => row.nutrition && row.nutrition.activeMeals > 0 ? [row.nutrition] : []);
    const knownWeights = observations.flatMap(({ weight }) => weight.state === 'recorded' && isNewBodyWeight(weight.value) ? [weight.value] : []);
    const nutrition = PERIOD_NUTRIENTS.map(([key, label, unit]) => {
      const known = recorded.filter(day => day[key].missing === 0).map(day => day[key].recorded);
      return { key, label, unit, count: known.length, partial: recorded.length - known.length, median: known.length ? median(known) : null };
    });
    return {
      month, start, end, days: daysBetween(start, end),
      trainingDays: observations.filter(day => day.training !== null).length,
      sessions: observations.reduce((n, day) => n + (day.training?.sessions ?? 0), 0),
      strict: observations.reduce((counts, day) => ({
        comparable: counts.comparable + (day.training?.counts.comparable ?? 0),
        total: counts.total + (day.training?.counts.total ?? 0),
      }), { comparable: 0, total: 0 }),
      partial: observations.reduce((counts, day) => ({
        comparable: counts.comparable + (day.partial?.counts.comparable ?? 0),
        total: counts.total + (day.partial?.counts.total ?? 0),
      }), { comparable: 0, total: 0 }),
      daysWithMeals: recorded.length, nutrition,
      weight: { median: knownWeights.length ? median(knownWeights) : null, count: knownWeights.length },
    };
  });
}
