import { describe, expect, it } from '@jest/globals';

import type { MobileCatalogLink } from '@/api/exercise-catalog-links';
import type { MobileTrainingExercise, MobileTrainingMuscleGroup } from '@/api/exercises';
import {
  catalogFilterCount,
  catalogGroupOptions,
  catalogImplementOptions,
  catalogRefFromSlug,
  catalogSlug,
  catalogSummary,
  DEFAULT_CATALOG_FILTERS,
  exploreCatalog,
  linkedCatalogRefs,
  matchesCatalogFilters,
  personalsLinkedTo,
  regionList,
  toggleFilter,
  type CatalogExploreFilters,
} from './catalog-explore-model';
import { applyLinksRead, markLinksStale, UNKNOWN_CATALOG_LINKS } from './catalog-link-state';
import { buildCatalogIndex, searchCatalog } from './catalog-search';
import type { CatalogEntry } from './catalog-types';

// Synthetic fixtures only: no curation file, no provider data, no images.
function entry(overrides: Partial<CatalogEntry> & Pick<CatalogEntry, 'ref' | 'nameEs'>): CatalogEntry {
  return {
    status: 'active', aliases: [], implement: null, muscleGroup: null, primary: [], secondary: [], pattern: null,
    images: { start: null, end: null, single: null }, ...overrides,
  };
}

const ENTRIES: readonly CatalogEntry[] = [
  entry({
    ref: 'ol:press-banca-barra', nameEs: 'Press de banca con barra', aliases: ['Pecho plano'], implement: 'Barra',
    muscleGroup: 'pecho', primary: ['pecho'], secondary: ['triceps', 'deltoides-anterior'],
  }),
  entry({
    ref: 'ol:press-banca-mancuernas', nameEs: 'Press de banca con mancuernas', implement: 'Mancuernas',
    muscleGroup: 'pecho', primary: ['pecho'], secondary: ['triceps'],
  }),
  entry({
    ref: 'ol:curl-biceps-barra', nameEs: 'Curl de bíceps con barra', implement: 'Barra', muscleGroup: 'bíceps',
    primary: ['biceps'], secondary: ['antebrazo'],
  }),
  entry({
    ref: 'ol:curl-martillo', nameEs: 'Curl martillo', aliases: ['Curl neutro'], implement: 'Mancuernas',
    muscleGroup: 'bíceps', primary: ['biceps', 'antebrazo'],
  }),
  entry({
    ref: 'ol:remo-sentado-polea', nameEs: 'Remo sentado en polea', aliases: ['Remo bajo'], implement: 'Polea',
    muscleGroup: 'espalda', primary: ['dorsal', 'espalda-media'], secondary: ['biceps'],
  }),
  entry({
    ref: 'ol:dominadas', nameEs: 'Dominadas', implement: 'Peso corporal', muscleGroup: 'espalda', primary: ['dorsal'],
    secondary: ['biceps'],
  }),
  entry({
    ref: 'ol:rompecraneos', nameEs: 'Rompecráneos', aliases: ['Extensión de tríceps acostado'], implement: 'Barra',
    muscleGroup: 'tríceps', primary: [],
  }),
  entry({
    ref: 'ol:fondos-paralelas', nameEs: 'Fondos en paralelas', implement: 'Peso corporal', muscleGroup: 'tríceps',
    primary: ['triceps'], secondary: ['pecho'],
  }),
  entry({ ref: 'ol:plancha', nameEs: 'Plancha', implement: null, muscleGroup: 'abdomen', primary: ['abdomen'] }),
  entry({ ref: 'ol:movilidad-cadera', nameEs: 'Movilidad de cadera', implement: null, muscleGroup: null, primary: ['gluteos'] }),
  entry({
    ref: 'ol:press-militar-smith', nameEs: 'Press militar en Smith', status: 'retired', implement: 'Smith',
    muscleGroup: 'hombros', primary: ['deltoides-anterior'],
  }),
];

const INDEX = buildCatalogIndex(ENTRIES);
const names = (entries: readonly CatalogEntry[]) => entries.map((item) => item.nameEs);
const filters = (groups: MobileTrainingMuscleGroup[] = [], implementList: string[] = []): CatalogExploreFilters =>
  ({ groups, implements: implementList });
const explore = (query: string, active: CatalogExploreFilters = DEFAULT_CATALOG_FILTERS) =>
  names(exploreCatalog(INDEX, query, active));

const ALL_ACTIVE_ALPHABETICAL = [
  'Curl de bíceps con barra',
  'Curl martillo',
  'Dominadas',
  'Fondos en paralelas',
  'Movilidad de cadera',
  'Plancha',
  'Press de banca con barra',
  'Press de banca con mancuernas',
  'Remo sentado en polea',
  'Rompecráneos',
];

describe('exploreCatalog search and ranking', () => {
  it('matches without accents or case («biceps» finds «Bíceps»)', () => {
    expect(explore('biceps')[0]).toBe('Curl de bíceps con barra');
    expect(explore('BÍCEPS')[0]).toBe('Curl de bíceps con barra');
    expect(explore('rompecraneos')).toEqual(['Rompecráneos']);
  });

  it('matches an es-AR alias', () => {
    expect(explore('pecho plano')).toEqual(['Press de banca con barra']);
    expect(explore('remo bajo')).toEqual(['Remo sentado en polea']);
    expect(explore('curl neutro')).toEqual(['Curl martillo']);
  });

  it('matches a primary muscle by label', () => {
    expect(explore('dorsales')).toEqual(['Dominadas', 'Remo sentado en polea']);
    expect(explore('glúteos')).toEqual(['Movilidad de cadera']);
  });

  it('ranks name > primary > secondary-only («biceps»)', () => {
    expect(explore('biceps')).toEqual([
      'Curl de bíceps con barra', // name
      'Curl martillo', // primary
      'Dominadas', // secondary only (alphabetical among equals)
      'Remo sentado en polea', // secondary only
    ]);
  });

  it('ranks alias > primary > secondary-only («triceps»)', () => {
    expect(explore('triceps')).toEqual([
      'Rompecráneos', // alias
      'Fondos en paralelas', // primary
      'Press de banca con barra', // secondary only
      'Press de banca con mancuernas', // secondary only
    ]);
  });

  it('ranks alias over primary for «pecho», and secondary-only last', () => {
    expect(explore('pecho')).toEqual([
      'Press de banca con barra', // alias «Pecho plano»
      'Press de banca con mancuernas', // primary
      'Fondos en paralelas', // secondary only
    ]);
  });

  it('an empty or blank query returns every active entry in alphabetical order', () => {
    expect(explore('')).toEqual(ALL_ACTIVE_ALPHABETICAL);
    expect(explore('   ')).toEqual(ALL_ACTIVE_ALPHABETICAL);
  });

  it('never offers retired entries, also not when filtering by their group or implement', () => {
    expect(explore('press militar')).toEqual([]);
    expect(explore('')).not.toContain('Press militar en Smith');
    expect(explore('', filters(['hombros']))).toEqual([]);
    expect(explore('', filters([], ['Smith']))).toEqual([]);
  });

  it('no match is an empty list', () => {
    expect(explore('sentadilla')).toEqual([]);
  });
});

describe('exploreCatalog filters', () => {
  it('AND across facets (group + implement)', () => {
    expect(explore('', filters(['pecho'], ['Barra']))).toEqual(['Press de banca con barra']);
    expect(explore('', filters(['bíceps'], ['Mancuernas']))).toEqual(['Curl martillo']);
    expect(explore('', filters(['abdomen'], ['Barra']))).toEqual([]);
  });

  it('OR within a facet (two groups)', () => {
    expect(explore('', filters(['pecho', 'bíceps']))).toEqual([
      'Curl de bíceps con barra',
      'Curl martillo',
      'Press de banca con barra',
      'Press de banca con mancuernas',
    ]);
  });

  it('OR within a facet (two implements)', () => {
    expect(explore('', filters([], ['Barra', 'Mancuernas']))).toEqual([
      'Curl de bíceps con barra',
      'Curl martillo',
      'Press de banca con barra',
      'Press de banca con mancuernas',
      'Rompecráneos',
    ]);
  });

  it('OR within each facet and AND between them', () => {
    expect(explore('', filters(['bíceps', 'tríceps'], ['Barra']))).toEqual(['Curl de bíceps con barra', 'Rompecráneos']);
    expect(explore('', filters(['bíceps', 'tríceps'], ['Barra', 'Peso corporal']))).toEqual([
      'Curl de bíceps con barra',
      'Fondos en paralelas',
      'Rompecráneos',
    ]);
  });

  it('entries with null group are excluded when the group facet is filtered', () => {
    const everyGroup = filters(['pecho', 'espalda', 'piernas', 'hombros', 'bíceps', 'tríceps', 'abdomen', 'cardio']);
    expect(explore('', everyGroup)).toEqual(ALL_ACTIVE_ALPHABETICAL.filter((name) => name !== 'Movilidad de cadera'));
    expect(explore('', DEFAULT_CATALOG_FILTERS)).toContain('Movilidad de cadera');
  });

  it('entries with null implement are excluded when the implement facet is filtered', () => {
    const everyImplement = filters([], ['Máquina', 'Mancuernas', 'Polea', 'Polea con barra', 'Barra', 'Peso corporal', 'Smith', 'Banda', 'Otro']);
    expect(explore('', everyImplement)).toEqual(
      ALL_ACTIVE_ALPHABETICAL.filter((name) => name !== 'Movilidad de cadera' && name !== 'Plancha'),
    );
  });

  it('filters keep the search order (relevance), not alphabetical', () => {
    expect(explore('biceps', filters(['espalda']))).toEqual(['Dominadas', 'Remo sentado en polea']);
    expect(explore('biceps', filters(['bíceps', 'espalda'], ['Barra', 'Polea']))).toEqual([
      'Curl de bíceps con barra',
      'Remo sentado en polea',
    ]);
    expect(explore('triceps', filters([], ['Barra']))).toEqual(['Rompecráneos', 'Press de banca con barra']);
  });

  it('matchesCatalogFilters with no filters accepts entries with null facets', () => {
    const bare = entry({ ref: 'ol:x', nameEs: 'X' });
    expect(matchesCatalogFilters(bare, DEFAULT_CATALOG_FILTERS)).toBe(true);
    expect(matchesCatalogFilters(bare, filters(['pecho']))).toBe(false);
    expect(matchesCatalogFilters(bare, filters([], ['Barra']))).toBe(false);
  });

  it('catalogFilterCount sums both facets', () => {
    expect(catalogFilterCount(DEFAULT_CATALOG_FILTERS)).toBe(0);
    expect(catalogFilterCount(filters(['pecho']))).toBe(1);
    expect(catalogFilterCount(filters(['pecho', 'bíceps'], ['Barra']))).toBe(3);
  });

  it('toggleFilter adds at the end, removes, and never mutates the input', () => {
    const start: readonly MobileTrainingMuscleGroup[] = ['pecho'];
    const added = toggleFilter(start, 'bíceps');
    expect(added).toEqual(['pecho', 'bíceps']);
    expect(toggleFilter(added, 'pecho')).toEqual(['bíceps']);
    expect(toggleFilter(toggleFilter([], 'Barra'), 'Barra')).toEqual([]);
    expect(start).toEqual(['pecho']);
  });
});

describe('the counter is the list', () => {
  const combos: [string, CatalogExploreFilters][] = [
    ['', DEFAULT_CATALOG_FILTERS],
    ['', filters(['pecho', 'bíceps'])],
    ['', filters([], ['Barra'])],
    ['biceps', DEFAULT_CATALOG_FILTERS],
    ['biceps', filters(['espalda'], ['Polea'])],
    ['triceps', filters(['pecho', 'tríceps'], ['Barra', 'Mancuernas', 'Peso corporal'])],
    ['press', filters(['hombros'])],
    ['nada que coincida', DEFAULT_CATALOG_FILTERS],
  ];

  it.each(combos)('query «%s» with filters %j: count = rows shown', (query, active) => {
    const rows = exploreCatalog(INDEX, query, active);
    const manual = searchCatalog(INDEX, query).filter(
      (item) =>
        (!active.groups.length || (item.muscleGroup !== null && active.groups.includes(item.muscleGroup)))
        && (!active.implements.length || (item.implement !== null && active.implements.includes(item.implement))),
    );
    expect(rows).toEqual(manual);
    // A count computed the same way the filter sheet does it can never drift from the list.
    expect(exploreCatalog(INDEX, query, active).length).toBe(rows.length);
    expect(new Set(rows.map((item) => item.ref)).size).toBe(rows.length);
  });

  it('duplicate refs in the input are counted once', () => {
    const index = buildCatalogIndex([...ENTRIES, entry({ ref: 'ol:dominadas', nameEs: 'Dominadas copia', muscleGroup: 'espalda' })]);
    expect(names(exploreCatalog(index, '', filters(['espalda'])))).toEqual(['Dominadas', 'Remo sentado en polea']);
  });
});

describe('filter options', () => {
  const sample = [
    entry({ ref: 'ol:a', nameEs: 'A', muscleGroup: 'cardio', implement: 'Banda' }),
    entry({ ref: 'ol:b', nameEs: 'B', muscleGroup: 'pecho', implement: 'Máquina' }),
    entry({ ref: 'ol:c', nameEs: 'C', muscleGroup: 'abdomen', implement: null }),
    entry({ ref: 'ol:d', nameEs: 'D', muscleGroup: null, implement: 'Barra' }),
    entry({ ref: 'ol:e', nameEs: 'E', muscleGroup: 'pecho', implement: 'Kettlebell' }),
  ];

  it('catalogGroupOptions lists only used groups, in the personal library order', () => {
    expect(catalogGroupOptions(sample)).toEqual([
      { value: 'pecho', label: 'Pecho' },
      { value: 'abdomen', label: 'Abdomen' },
      { value: 'cardio', label: 'Cardio' },
    ]);
    expect(catalogGroupOptions([])).toEqual([]);
  });

  it('catalogImplementOptions lists only used implements of the vocabulary, in its order', () => {
    expect(catalogImplementOptions(sample)).toEqual(['Máquina', 'Barra', 'Banda']);
    expect(catalogImplementOptions([])).toEqual([]);
  });

  it('a group or implement used only by retired entries is not offered (it would always give 0)', () => {
    const retiredOnly = [...sample, entry({ ref: 'ol:f', nameEs: 'F', status: 'retired', muscleGroup: 'hombros', implement: 'Smith' })];
    expect(catalogGroupOptions(retiredOnly).map((option) => option.value)).not.toContain('hombros');
    expect(catalogImplementOptions(retiredOnly)).not.toContain('Smith');
  });
});

describe('row text', () => {
  it('catalogSummary joins group label and implement, skipping what is missing', () => {
    expect(catalogSummary({ muscleGroup: 'pecho', implement: 'Barra' })).toBe('Pecho · Barra');
    expect(catalogSummary({ muscleGroup: 'bíceps', implement: null })).toBe('Bíceps');
    expect(catalogSummary({ muscleGroup: null, implement: 'Polea' })).toBe('Polea');
    expect(catalogSummary({ muscleGroup: null, implement: null })).toBe('');
  });

  it('regionList uses the region labels in order', () => {
    expect(regionList(['biceps', 'deltoides-anterior', 'espalda-media'])).toBe('Bíceps, Hombro anterior, Espalda media');
    expect(regionList(['pecho'])).toBe('Pecho');
    expect(regionList([])).toBe('');
  });
});

describe('links to personal exercises', () => {
  const ID = {
    pressPlano: '11111111-1111-4111-8111-111111111111',
    bancaBarra: '22222222-2222-4222-8222-222222222222',
    enfasis: '33333333-3333-4333-8333-333333333333',
    curlViejo: '44444444-4444-4444-8444-444444444444',
    sinVinculo: '55555555-5555-4555-8555-555555555555',
    ajeno: '66666666-6666-4666-8666-666666666666',
  };

  function personal(id: string, name: string, isActive: boolean): MobileTrainingExercise {
    return {
      id, name, isActive, muscleGroup: null, muscleGroupLabel: null, implement: null, weightMode: null,
      suggestedSets: null, suggestedReps: null, suggestedWeight: null, suggestedRir: null,
      suggestedRestMinSeconds: null, suggestedRestMaxSeconds: null, notes: null, routineIds: [],
      updatedAt: '2026-12-01T10:00:00Z',
    };
  }

  function link(exerciseId: string, catalogRef: string): MobileCatalogLink {
    return { exerciseId, catalogRef, catalogVersion: 1, linkVersion: 1, linkedAt: '2026-12-01T10:00:00Z' };
  }

  const PERSONALS = [
    personal(ID.pressPlano, 'Press plano', true),
    personal(ID.bancaBarra, 'Banca con barra', true),
    personal(ID.enfasis, 'Énfasis en pecho', false),
    personal(ID.curlViejo, 'Curl viejo', false),
    personal(ID.sinVinculo, 'Sentadilla', true),
  ];

  const READY = applyLinksRead(UNKNOWN_CATALOG_LINKS, {
    status: 'ok',
    data: {
      links: [
        link(ID.pressPlano, 'ol:press-banca-barra'),
        link(ID.bancaBarra, 'ol:press-banca-barra'),
        link(ID.enfasis, 'ol:press-banca-barra'),
        link(ID.curlViejo, 'ol:curl-biceps-barra'),
        // A link whose personal exercise is not in the list: never counted.
        link(ID.ajeno, 'ol:dominadas'),
      ],
    },
  });
  const STALE = markLinksStale(READY);

  it('fixtures produce ready and stale states', () => {
    expect(READY.status).toBe('ready');
    expect(STALE.status).toBe('stale');
  });

  it('linkedCatalogRefs: unknown never infers a link', () => {
    expect(linkedCatalogRefs(UNKNOWN_CATALOG_LINKS, PERSONALS).size).toBe(0);
    const unavailable = applyLinksRead(UNKNOWN_CATALOG_LINKS, { status: 'unavailable' });
    expect(unavailable.status).toBe('unknown');
    expect(linkedCatalogRefs(unavailable, PERSONALS).size).toBe(0);
  });

  it('linkedCatalogRefs: ready and stale mark refs of active personals only', () => {
    for (const state of [READY, STALE]) {
      expect([...linkedCatalogRefs(state, PERSONALS)]).toEqual(['ol:press-banca-barra']);
    }
  });

  it('linkedCatalogRefs: a linked archived personal is not counted', () => {
    expect(linkedCatalogRefs(READY, PERSONALS).has('ol:curl-biceps-barra')).toBe(false);
    expect(linkedCatalogRefs(READY, [personal(ID.curlViejo, 'Curl viejo', true)]).has('ol:curl-biceps-barra')).toBe(true);
    expect(linkedCatalogRefs(READY, PERSONALS).has('ol:dominadas')).toBe(false);
  });

  it('linkedCatalogRefs: a confirmed read with no links marks nothing', () => {
    const empty = applyLinksRead(UNKNOWN_CATALOG_LINKS, { status: 'ok', data: { links: [] } });
    expect(linkedCatalogRefs(empty, PERSONALS).size).toBe(0);
  });

  it('personalsLinkedTo returns active and archived linked personals, sorted by name (es-AR)', () => {
    for (const state of [READY, STALE]) {
      expect(personalsLinkedTo(state, PERSONALS, 'ol:press-banca-barra').map((item) => item.name)).toEqual([
        'Banca con barra',
        'Énfasis en pecho',
        'Press plano',
      ]);
      expect(personalsLinkedTo(state, PERSONALS, 'ol:curl-biceps-barra').map((item) => item.name)).toEqual(['Curl viejo']);
    }
  });

  it('personalsLinkedTo is empty on unknown and for refs nobody links', () => {
    expect(personalsLinkedTo(UNKNOWN_CATALOG_LINKS, PERSONALS, 'ol:press-banca-barra')).toEqual([]);
    expect(personalsLinkedTo(READY, PERSONALS, 'ol:plancha')).toEqual([]);
    expect(personalsLinkedTo(READY, PERSONALS, 'ol:dominadas')).toEqual([]);
  });

  it('personalsLinkedTo does not mutate the personals list', () => {
    const before = PERSONALS.map((item) => item.id);
    personalsLinkedTo(READY, PERSONALS, 'ol:press-banca-barra');
    expect(PERSONALS.map((item) => item.id)).toEqual(before);
  });
});

describe('route slug ↔ catalog ref', () => {
  it('round trips', () => {
    expect(catalogRefFromSlug('press-banca-barra')).toBe('ol:press-banca-barra');
    expect(catalogSlug('ol:press-banca-barra')).toBe('press-banca-barra');
    for (const ref of ['ol:press-banca-barra', 'ol:dominadas', 'ol:0-sentadilla-90']) {
      expect(catalogRefFromSlug(catalogSlug(ref))).toBe(ref);
    }
  });

  it('accepts up to 80 characters', () => {
    const slug = `a${'b'.repeat(79)}`;
    expect(catalogRefFromSlug(slug)).toBe(`ol:${slug}`);
    expect(catalogRefFromSlug(`${slug}c`)).toBeNull();
  });

  it('rejects uppercase, empty, colon, leading dash, spaces and undefined', () => {
    expect(catalogRefFromSlug('Press-banca')).toBeNull();
    expect(catalogRefFromSlug('')).toBeNull();
    expect(catalogRefFromSlug('ol:press-banca')).toBeNull();
    expect(catalogRefFromSlug('-press')).toBeNull();
    expect(catalogRefFromSlug('press banca')).toBeNull();
    expect(catalogRefFromSlug('press_banca')).toBeNull();
    expect(catalogRefFromSlug(undefined)).toBeNull();
  });

  it('catalogSlug leaves a ref without the prefix as is', () => {
    expect(catalogSlug('press-banca-barra')).toBe('press-banca-barra');
  });
});
