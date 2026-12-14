import { describe, expect, it } from '@jest/globals';
import type { FeelingOutcomeSummary } from '@/api/performance-insights';
import { asideRows, priorQualityRows, summarizeFeelingOutcome } from './feelings-model';

const empty = [0, 0, 0, 0, 0];
const energy: FeelingOutcomeSummary = {
  kind: 'energy', outcomeKey: 'energyPost', priorKey: 'energyPre',
  instrument: 'energy-fatigue/1', methodVersion: 'insights-feeling-outcomes/1',
  sessions: { completed: 17, answered: 11, notRecorded: 3, unreadable: 1, otherInstrument: 2 },
  capture: { atFinish: 8, late: 1, captureUnknown: 1, beforeStart: 1 },
  source: { mobile: 10, web: 1, unknown: 0 },
  byPrior: [empty, [1, 1, 0, 2, 0], empty, [0, 0, 1, 0, 1], empty].map((posts, index) => ({ prior: index + 1, posts })),
  priorNotComparable: { posts: [0, 0, 1, 1, 0], reasons: { not_recorded: 1, unreadable: 0, capture_unknown: 0, after_first_set: 1 } },
  legacyEnergyOnly: 2,
  firstDate: '2026-10-01', lastDate: '2026-10-20',
  days: { eligible: 6, exclusions: { prior_not_recorded: 1, prior_after_first_set: 1 } },
  associations: { status: 'not_published', reason: 'validation_pending' },
};

describe('descriptive feeling outcomes', () => {
  it('counts ordinal directions from paired sessions and includes unpaired final responses only in the distribution', () => {
    const outcome = summarizeFeelingOutcome(energy);

    expect(outcome.changes).toEqual({ up: 3, same: 1, down: 2 });
    expect(outcome.pairCount).toBe(6);
    expect(outcome.transitions.map(({ prior, count }) => [prior, count])).toEqual([[2, 4], [4, 2]]);
    expect(outcome.transitions[0]?.posts[3]).toEqual({ level: 4, label: 'Alta', count: 2 });
    expect(outcome.final.map(level => level.count)).toEqual([1, 1, 2, 3, 1]);
    expect(outcome.finalCount).toBe(8);
    expect(outcome.withoutPrior).toBe(2);
    expect(energy.priorNotComparable.posts).toEqual([0, 0, 1, 1, 0]);
  });

  it('preserves final-only fatigue and uses its own response labels and denominators', () => {
    const fatigue: FeelingOutcomeSummary = {
      ...energy, kind: 'fatigue', outcomeKey: 'fatiguePost', priorKey: 'fatiguePre',
      sessions: { completed: 17, answered: 2, notRecorded: 15, unreadable: 0, otherInstrument: 0 },
      capture: { atFinish: 2, late: 0, captureUnknown: 0, beforeStart: 0 },
      source: { mobile: 2, web: 0, unknown: 0 },
      byPrior: energy.byPrior.map(({ prior }) => ({ prior, posts: empty })),
      priorNotComparable: { posts: [1, 0, 0, 0, 1], reasons: { not_recorded: 1, unreadable: 1, capture_unknown: 0, after_first_set: 0 } },
      days: { eligible: 0, exclusions: { prior_not_recorded: 1, prior_unreadable: 1 } },
      legacyEnergyOnly: null,
    };
    const outcome = summarizeFeelingOutcome(fatigue);

    expect(outcome).toMatchObject({ changes: { up: 0, same: 0, down: 0 }, pairCount: 0, finalCount: 2, withoutPrior: 2, transitions: [] });
    expect(outcome.final[0]).toEqual({ level: 1, label: 'Ninguna', count: 1 });
    expect(outcome.final[4]).toMatchObject({ level: 5, count: 1 });
  });

  it('shows exclusion causes and identifies when legacy energy overlaps missing final answers', () => {
    expect(priorQualityRows(energy).map(row => [row.key, row.value])).toEqual([['none', '1 sesión'], ['late', '1 sesión']]);
    const excluded = asideRows(energy);
    expect(excluded.map(row => row.key)).toEqual(['late', 'unknown', 'before', 'unreadable', 'instrument', 'none', 'legacy']);
    expect(excluded.find(row => row.key === 'none')?.value).toBe('3 sesiones');
    expect(excluded.find(row => row.key === 'legacy')).toMatchObject({ value: '2 sesiones', detail: expect.stringContaining('Ya incluidas') });
  });
});
