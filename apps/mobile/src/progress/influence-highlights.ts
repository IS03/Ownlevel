import { INFLUENCE_SUGGESTED_KEYS, type ProgressInfluenceSuggested } from '@/api/progress-influence';
import { influenceCoverage } from './influence-model';
import type { INFLUENCE_AREAS } from './influence-catalog';

type Suggestion = ProgressInfluenceSuggested['questions'][number];
type Candidate = {
  area: typeof INFLUENCE_AREAS[number];
  title: string;
  reading: Suggestion;
};

/** The batch already enforces 14 paired dates and 5 per group for an OK reading. */
export function selectInfluenceHighlights(batch: Pick<ProgressInfluenceSuggested, 'period' | 'today'>, candidates: readonly Candidate[]) {
  const ranked = candidates.flatMap(candidate => {
    const { reading } = candidate;
    if (reading.current.status !== 'ok') return [];
    const coverage = influenceCoverage(reading, batch.period, batch.today);
    if (coverage.fraction === null) return [];
    return [{ ...candidate, result: reading.current, coverage: { ...coverage, fraction: coverage.fraction } }];
  }).sort((a, b) =>
    b.coverage.fraction - a.coverage.fraction
    || b.coverage.pairs - a.coverage.pairs
    || INFLUENCE_SUGGESTED_KEYS.indexOf(a.reading.key) - INFLUENCE_SUGGESTED_KEYS.indexOf(b.reading.key));

  for (const [index, first] of ranked.entries()) {
    const second = ranked.slice(index + 1).find(candidate => candidate.area !== first.area
      && candidate.reading.definition.outcome !== first.reading.definition.outcome);
    if (second) return [first, second];
  }
  return ranked.slice(0, 1);
}
