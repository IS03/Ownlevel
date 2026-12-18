import { describe, expect, it } from '@jest/globals';

import { buildCatalogIndex, normalizeSearch, searchCatalog } from './catalog-search';
import type { CatalogEntry } from './catalog-types';

function entry(overrides: Partial<CatalogEntry> & Pick<CatalogEntry, 'ref' | 'nameEs'>): CatalogEntry {
  return {
    status: 'active', aliases: [], implement: null, muscleGroup: null, primary: [], secondary: [], pattern: null,
    images: { start: null, end: null, single: null }, ...overrides,
  };
}

const names = (entries: readonly CatalogEntry[]) => entries.map((item) => item.nameEs);
const search = (entries: readonly CatalogEntry[], query: string, limit?: number) =>
  names(searchCatalog(buildCatalogIndex(entries), query, limit));

describe('normalizeSearch', () => {
  it('removes accents, case and punctuation', () => {
    expect(normalizeSearch('  Extensión de TRÍCEPS, en polea!  ')).toBe('extension de triceps en polea');
    expect(normalizeSearch('Peña')).toBe('pena');
  });
});

describe('searchCatalog ranking', () => {
  it('ranks name > alias > primary muscle > secondary muscle', () => {
    const entries = [
      entry({ ref: 'ol:press-banca-barra', nameEs: 'Press de banca', primary: ['pecho'], secondary: ['triceps'] }),
      entry({ ref: 'ol:fondos-paralelas', nameEs: 'Fondos en paralelas', primary: ['triceps'] }),
      entry({ ref: 'ol:rompecraneos', nameEs: 'Rompecráneos', aliases: ['Tríceps francés'] }),
      entry({ ref: 'ol:extension-triceps-polea', nameEs: 'Extensión de tríceps en polea', primary: ['triceps'] }),
    ];
    expect(search(entries, 'triceps')).toEqual([
      'Extensión de tríceps en polea',
      'Rompecráneos',
      'Fondos en paralelas',
      'Press de banca',
    ]);
  });

  it('a secondary-only match ranks below every primary match, also for multi-word queries', () => {
    const entries = [
      // Higher raw score (two name words) but «tríceps» only as secondary.
      entry({ ref: 'ol:press-cerrado', nameEs: 'Press cerrado', primary: ['pecho'], secondary: ['triceps'] }),
      // Lower raw score (alias words) but «tríceps» as primary.
      entry({ ref: 'ol:rompecraneos', nameEs: 'Rompecráneos', aliases: ['Press francés cerrado'], primary: ['triceps'] }),
    ];
    expect(search(entries, 'press cerrado triceps')).toEqual(['Rompecráneos', 'Press cerrado']);
    // Same shape with equal raw scores: alphabetical order alone would put «Press cerrado» first.
    const equal = [
      entry({ ref: 'ol:press-cerrado', nameEs: 'Press cerrado', primary: ['pecho'], secondary: ['triceps'] }),
      entry({ ref: 'ol:rompecraneos', nameEs: 'Rompecráneos', aliases: ['Press francés'], primary: ['triceps'] }),
    ];
    expect(search(equal, 'press triceps')).toEqual(['Rompecráneos', 'Press cerrado']);
  });

  it('a secondary-only entry stays below many primary entries', () => {
    const entries = [
      entry({ ref: 'ol:aa-press-banca', nameEs: 'Aaa press de banca', primary: ['pecho'], secondary: ['triceps'] }),
      entry({ ref: 'ol:fondos', nameEs: 'Fondos', primary: ['triceps'] }),
      entry({ ref: 'ol:patada', nameEs: 'Patada con mancuerna', primary: ['triceps'] }),
      entry({ ref: 'ol:flexion-diamante', nameEs: 'Flexión diamante', primary: ['triceps', 'pecho'] }),
    ];
    const result = search(entries, 'triceps');
    expect(result[result.length - 1]).toBe('Aaa press de banca');
    expect(result).toHaveLength(4);
  });

  it('exact name first, ahead of names that only start with the query', () => {
    const entries = [
      entry({ ref: 'ol:press-banca-inclinado', nameEs: 'Press de banca inclinado' }),
      entry({ ref: 'ol:press-banca-declinado', nameEs: 'Press de banca declinado' }),
      entry({ ref: 'ol:press-banca-barra', nameEs: 'Press de banca' }),
    ];
    expect(search(entries, 'press de banca')[0]).toBe('Press de banca');
    expect(search(entries, 'PRESS DE BANCA')[0]).toBe('Press de banca');
  });

  it('exact alias first, ahead of a name that starts with the query', () => {
    const entries = [
      entry({ ref: 'ol:remo-bajo-mancuerna', nameEs: 'Remo bajo con mancuerna' }),
      entry({ ref: 'ol:remo-sentado-polea', nameEs: 'Remo sentado en polea', aliases: ['Remo bajo'] }),
    ];
    expect(search(entries, 'remo bajo')).toEqual(['Remo sentado en polea', 'Remo bajo con mancuerna']);
  });
});

describe('searchCatalog matching', () => {
  const entries = [
    entry({ ref: 'ol:curl-mancuerna', nameEs: 'Curl con mancuerna', primary: ['biceps'] }),
    entry({ ref: 'ol:remo-mancuernas', nameEs: 'Remo con mancuernas', primary: ['dorsal'] }),
    entry({ ref: 'ol:jalon-cable', nameEs: 'Jalón en cable', primary: ['dorsal'] }),
    entry({ ref: 'ol:extension-polea', nameEs: 'Extensión en polea', primary: ['triceps'] }),
    entry({ ref: 'ol:sentadilla-barra', nameEs: 'Sentadilla con barra', primary: ['cuadriceps', 'gluteos'] }),
  ];

  it('ignores accents and case', () => {
    expect(search(entries, 'JALÓN')).toEqual(['Jalón en cable']);
    expect(search(entries, 'jalon')).toEqual(['Jalón en cable']);
    expect(search(entries, 'extensión')).toEqual(['Extensión en polea']);
    expect(search(entries, 'EXTENSION')).toEqual(['Extensión en polea']);
  });

  it('tolerates plurals («mancuernas» ≈ «Mancuerna»)', () => {
    expect(search(entries, 'mancuernas')).toEqual(['Curl con mancuerna', 'Remo con mancuernas']);
    expect(search(entries, 'Mancuerna')).toEqual(['Curl con mancuerna', 'Remo con mancuernas']);
  });

  it('uses gym synonyms (polea/cable)', () => {
    expect(search(entries, 'polea').sort()).toEqual(['Extensión en polea', 'Jalón en cable']);
    expect(search(entries, 'cable').sort()).toEqual(['Extensión en polea', 'Jalón en cable']);
    expect(search(entries, 'poleas').sort()).toEqual(['Extensión en polea', 'Jalón en cable']);
  });

  it('matches muscles by label and requires every word (AND)', () => {
    expect(search(entries, 'cuádriceps')).toEqual(['Sentadilla con barra']);
    expect(search(entries, 'gluteos barra')).toEqual(['Sentadilla con barra']);
    expect(search(entries, 'remo cable')).toEqual([]);
  });

  it('matches word prefixes', () => {
    expect(search(entries, 'senta')).toEqual(['Sentadilla con barra']);
  });
});

describe('searchCatalog filtering', () => {
  const entries = [
    entry({ ref: 'ol:remo-barra', nameEs: 'Remo con barra' }),
    entry({ ref: 'ol:press-militar', nameEs: 'Press militar', status: 'retired' }),
    entry({ ref: 'ol:dominadas', nameEs: 'Dominadas' }),
    entry({ ref: 'ol:remo-barra', nameEs: 'Remo con barra duplicado' }),
    entry({ ref: 'ol:abdominales', nameEs: 'Abdominales' }),
  ];

  it('never returns retired entries, not even on exact name', () => {
    expect(search(entries, 'press militar')).toEqual([]);
    expect(search(entries, '')).not.toContain('Press militar');
  });

  it('duplicate refs in the input appear once (first wins)', () => {
    expect(search(entries, 'remo')).toEqual(['Remo con barra']);
    expect(buildCatalogIndex(entries).size).toBe(3);
  });

  it('an empty or blank query returns all active entries alphabetically', () => {
    expect(search(entries, '')).toEqual(['Abdominales', 'Dominadas', 'Remo con barra']);
    expect(search(entries, '   ¡! ')).toEqual(['Abdominales', 'Dominadas', 'Remo con barra']);
  });

  it('limit caps the results', () => {
    expect(search(entries, '', 2)).toEqual(['Abdominales', 'Dominadas']);
    const many = [
      entry({ ref: 'ol:press-banca', nameEs: 'Press de banca' }),
      entry({ ref: 'ol:press-inclinado', nameEs: 'Press inclinado' }),
      entry({ ref: 'ol:press-arnold', nameEs: 'Press Arnold' }),
    ];
    expect(search(many, 'press', 1)).toEqual(['Press Arnold']);
    expect(search(many, 'press', 0)).toEqual([]);
  });
});
