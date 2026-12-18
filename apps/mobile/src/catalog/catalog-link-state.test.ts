import { describe, expect, it } from '@jest/globals';

import type { MobileCatalogLink } from '@/api/exercise-catalog-links';
import {
  UNKNOWN_CATALOG_LINKS,
  applyLinkState,
  applyLinksRead,
  discardLinks,
  exercisesLinkedTo,
  expectedLinkVersion,
  linkFor,
  markLinksStale,
  type CatalogLinksState,
} from './catalog-link-state';

const idA = '22222222-2222-4222-8222-222222222222';
const idB = '33333333-3333-4333-8333-333333333333';
const idC = '44444444-4444-4444-8444-444444444444';

function link(exerciseId: string, catalogRef: string, linkVersion: number): MobileCatalogLink {
  return { exerciseId, catalogRef, catalogVersion: 3, linkVersion, linkedAt: '2026-12-18T10:00:00.000Z' };
}

const ok = (links: MobileCatalogLink[]) => ({ status: 'ok', data: { links } }) as const;
const unavailable = { status: 'unavailable' } as const;

describe('applyLinksRead', () => {
  it('a confirmed read replaces what was retained', () => {
    const before: CatalogLinksState = {
      status: 'stale',
      byExercise: { [idA]: { link: link(idA, 'ol:remo-barra', 1), linkVersion: 1 } },
    };
    const next = applyLinksRead(before, ok([link(idB, 'ol:press-banca-barra', 2)]));
    expect(next).toEqual({
      status: 'ready',
      byExercise: { [idB]: { link: link(idB, 'ol:press-banca-barra', 2), linkVersion: 2 } },
    });
  });

  it('a read from unknown becomes ready, also with an empty list', () => {
    expect(applyLinksRead(UNKNOWN_CATALOG_LINKS, ok([]))).toEqual({ status: 'ready', byExercise: {} });
  });

  it('an unavailable read keeps what was confirmed and marks it stale (empty is not unavailable)', () => {
    const before: CatalogLinksState = {
      status: 'ready',
      byExercise: { [idA]: { link: link(idA, 'ol:remo-barra', 1), linkVersion: 1 } },
    };
    const next = applyLinksRead(before, unavailable);
    expect(next).toEqual({ status: 'stale', byExercise: before.byExercise });
    expect(linkFor(next, idA)).toEqual(link(idA, 'ol:remo-barra', 1));
  });

  it('an unavailable read while unknown stays unknown (never assumes "no links")', () => {
    expect(applyLinksRead(UNKNOWN_CATALOG_LINKS, unavailable)).toEqual({ status: 'unknown' });
    expect(markLinksStale(UNKNOWN_CATALOG_LINKS)).toEqual({ status: 'unknown' });
  });

  it('an unlinked entry with a known linkVersion survives a later read that does not list it', () => {
    const before: CatalogLinksState = {
      status: 'ready',
      byExercise: { [idA]: { link: null, linkVersion: 4 } },
    };
    const next = applyLinksRead(before, ok([]));
    expect(next).toEqual({ status: 'ready', byExercise: { [idA]: { link: null, linkVersion: 4 } } });
    expect(expectedLinkVersion(next, idA)).toBe(4);
  });

  it('a never-linked entry (linkVersion null) is not kept, which yields the same expected version', () => {
    const before: CatalogLinksState = { status: 'ready', byExercise: { [idA]: { link: null, linkVersion: null } } };
    const next = applyLinksRead(before, ok([]));
    expect(next).toEqual({ status: 'ready', byExercise: {} });
    expect(expectedLinkVersion(next, idA)).toBeNull();
  });

  it('a previously linked entry missing from the read has no link', () => {
    const before: CatalogLinksState = {
      status: 'ready',
      byExercise: { [idA]: { link: link(idA, 'ol:remo-barra', 2), linkVersion: 2 } },
    };
    const next = applyLinksRead(before, ok([]));
    expect(linkFor(next, idA)).toBeNull();
    expect(next.status === 'ready' && next.byExercise[idA]).toBeFalsy();
  });

  it('a listed link overrides a retained unlinked version', () => {
    const before: CatalogLinksState = { status: 'ready', byExercise: { [idA]: { link: null, linkVersion: 4 } } };
    const next = applyLinksRead(before, ok([link(idA, 'ol:remo-barra', 5)]));
    expect(expectedLinkVersion(next, idA)).toBe(5);
    expect(linkFor(next, idA)?.catalogRef).toBe('ol:remo-barra');
  });
});

describe('discardLinks and applyLinkState', () => {
  it('discardLinks returns unknown', () => {
    expect(discardLinks()).toEqual({ status: 'unknown' });
  });

  it('applyLinkState in unknown stays unknown', () => {
    expect(applyLinkState(UNKNOWN_CATALOG_LINKS, idA, { link: link(idA, 'ol:remo-barra', 1), linkVersion: 1 }))
      .toEqual({ status: 'unknown' });
  });

  it('applyLinkState updates one row and preserves the status (ready or stale)', () => {
    const ready: CatalogLinksState = { status: 'ready', byExercise: { [idB]: { link: null, linkVersion: 2 } } };
    const nextReady = applyLinkState(ready, idA, { link: link(idA, 'ol:remo-barra', 1), linkVersion: 1 });
    expect(nextReady).toEqual({
      status: 'ready',
      byExercise: { [idB]: { link: null, linkVersion: 2 }, [idA]: { link: link(idA, 'ol:remo-barra', 1), linkVersion: 1 } },
    });
    expect(ready.status === 'ready' && ready.byExercise[idA]).toBeFalsy();
    const stale: CatalogLinksState = { status: 'stale', byExercise: {} };
    expect(applyLinkState(stale, idA, { link: null, linkVersion: 3 }).status).toBe('stale');
  });
});

describe('expectedLinkVersion and linkFor', () => {
  it('undefined when unknown, null without a row, the number with a row', () => {
    const state: CatalogLinksState = {
      status: 'ready',
      byExercise: { [idA]: { link: link(idA, 'ol:remo-barra', 6), linkVersion: 6 }, [idB]: { link: null, linkVersion: 2 } },
    };
    expect(expectedLinkVersion(UNKNOWN_CATALOG_LINKS, idA)).toBeUndefined();
    expect(expectedLinkVersion(state, idC)).toBeNull();
    expect(expectedLinkVersion(state, idA)).toBe(6);
    expect(expectedLinkVersion(state, idB)).toBe(2);
    expect(expectedLinkVersion({ status: 'stale', byExercise: state.byExercise }, idA)).toBe(6);
    expect(linkFor(UNKNOWN_CATALOG_LINKS, idA)).toBeUndefined();
    expect(linkFor(state, idB)).toBeNull();
    expect(linkFor(state, idC)).toBeNull();
  });
});

describe('exercisesLinkedTo', () => {
  it('returns several personals for one ref, sorted, ignoring others and unlinked rows', () => {
    const state: CatalogLinksState = {
      status: 'stale',
      byExercise: {
        [idC]: { link: link(idC, 'ol:press-banca-barra', 1), linkVersion: 1 },
        [idA]: { link: link(idA, 'ol:press-banca-barra', 3), linkVersion: 3 },
        [idB]: { link: link(idB, 'ol:remo-barra', 1), linkVersion: 1 },
        '55555555-5555-4555-8555-555555555555': { link: null, linkVersion: 2 },
      },
    };
    expect(exercisesLinkedTo(state, 'ol:press-banca-barra')).toEqual([idA, idC]);
    expect(exercisesLinkedTo(state, 'ol:sentadilla-barra')).toEqual([]);
    expect(exercisesLinkedTo(UNKNOWN_CATALOG_LINKS, 'ol:press-banca-barra')).toEqual([]);
  });
});
