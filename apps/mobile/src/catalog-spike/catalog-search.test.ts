import { describe, expect, it } from '@jest/globals';
import { adaptLocalCatalog, REPDB_CURATION } from './repdb-curation';
import { buildCatalogIndex, normalizeSearch, searchCatalog } from './catalog-search';
import type { LocalCatalogModule } from './catalog-types';

// Fake local copy: ids and vocabulary only, no provider text (the real copy is git-ignored).
const local: LocalCatalogModule = {
  sourceCommit: 'test', imageBytes: 0,
  records: Object.keys(REPDB_CURATION).map((id) => ({
    id, nameEn: id === 'tricep-pushdown' ? 'Cable Tricep Pushdown' : id === 'squat' ? 'Barbell Back Squat' : null,
    equipment: null as string | null, variationGroup: id as string | null,
    primaryMuscles: id === 'bench-press' ? ['pectoralis_major'] : id === 'plank' ? ['rectus_abdominis', 'mystery_muscle'] : ['quadriceps'],
    secondaryMuscles: id === 'bench-press' ? ['triceps_brachii', 'pectoralis_major'] : [],
    images: { start: null, peak: null, main: null },
  })).concat([{ id: 'not-curated', nameEn: 'Raw', equipment: null, variationGroup: null, primaryMuscles: [], secondaryMuscles: [], images: { start: null, peak: null, main: null } }]),
};
const adapted = adaptLocalCatalog(local);
const index = buildCatalogIndex(adapted.entries);
const names = (query: string) => searchCatalog(index, query).map((entry) => entry.nameEs);

describe('adaptLocalCatalog', () => {
  it('never shows an uncurated record and reports unknown muscles', () => {
    expect(adapted.entries).toHaveLength(10);
    expect(adapted.skipped).toEqual(['not-curated']);
    expect(adapted.unknownMuscles).toEqual(['mystery_muscle']);
  });
  it('drops duplicates between primary and secondary and adds OWNLEVEL corrections', () => {
    const bench = adapted.entries.find((entry) => entry.ref === 'repdb:bench-press')!;
    expect(bench.primary).toEqual(['pecho']);
    expect(bench.secondary).toEqual(['triceps']);
    expect(adapted.entries.find((entry) => entry.ref === 'repdb:plank')!.secondary).toEqual(expect.arrayContaining(['oblicuos', 'gluteos']));
  });
});

describe('searchCatalog', () => {
  it('normalizes accents, case and punctuation for es-AR', () => {
    expect(normalizeSearch('  JALÓN, al pecho ')).toBe('jalon al pecho');
    expect(names('jalon')).toEqual(['Jalón al pecho']);
    expect(names('TRÍCEPS')[0]).toBe('Extensión de tríceps en polea');
  });
  it('finds Argentine aliases and ranks an exact alias above a partial name', () => {
    expect(names('vuelos laterales')[0]).toBe('Vuelos laterales');
    expect(names('elevaciones laterales')[0]).toBe('Vuelos laterales');
    expect(names('press plano')[0]).toBe('Press de banca con barra');
    expect(names('pmr')).toEqual(['Peso muerto rumano']);
  });
  it('is plural-tolerant and requires every word', () => {
    expect(names('mancuerna')).toEqual(expect.arrayContaining(['Curl con mancuernas', 'Press inclinado con mancuernas']));
    expect(names('curl mancuernas')).toEqual(['Curl con mancuernas']);
    expect(names('curl barra')).toEqual([]);
  });
  it('maps es-AR synonyms and keeps English names last', () => {
    expect(names('cable')).toContain('Extensión de tríceps en polea');
    expect(names('pushdown')).toEqual(['Extensión de tríceps en polea']);
    expect(names('squat')[0]).toBe('Sentadilla con barra');
  });
  it('searches muscles after names', () => {
    const chest = names('pecho');
    expect(chest[0]).toBe('Jalón al pecho');
    expect(chest).toContain('Press de banca con barra');
  });
  it('returns everything alphabetically for an empty query and never offers retired entries', () => {
    expect(names('')).toHaveLength(10);
    expect(names('')[0]).toBe('Curl con mancuernas');
    const retired = buildCatalogIndex([{ ...adapted.entries[0], status: 'retired' }]);
    expect(searchCatalog(retired, '')).toEqual([]);
  });
});
