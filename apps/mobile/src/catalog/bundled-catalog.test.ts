import { describe, expect, it } from '@jest/globals';

import localCatalogStub from './local-catalog-stub';
import { MISSING_CATALOG, buildBundledCatalog, catalogByRef } from './bundled-catalog';
import { getBundledCatalog } from './bundled-catalog-source';
import type { CatalogCurationEntry, CatalogImages } from './catalog-types';

function curation(overrides: Partial<CatalogCurationEntry> & Pick<CatalogCurationEntry, 'ref' | 'nameEs'>): CatalogCurationEntry {
  return {
    status: 'active', aliases: [], implement: null, muscleGroup: null, primary: [], secondary: [], pattern: null, ...overrides,
  };
}

const NO_IMAGES: CatalogImages = { start: null, end: null, single: null };
const benchImages: CatalogImages = { start: { light: 1, dark: 2 }, end: { light: 3, dark: null }, single: null };
const plankImages: CatalogImages = { start: null, end: null, single: { light: 4, dark: 5 } };

const bench = curation({ ref: 'ol:press-banca-barra', nameEs: 'Press de banca', primary: ['pecho'], secondary: ['triceps'] });
const plank = curation({ ref: 'ol:plancha', nameEs: 'Plancha', primary: ['abdomen'] });

describe('buildBundledCatalog', () => {
  it('the committed stub yields missing with zero entries', () => {
    expect(buildBundledCatalog([bench, plank], localCatalogStub)).toEqual({ status: 'missing', version: null, entries: [] });
    expect(buildBundledCatalog([bench], { catalogVersion: null, records: [{ ref: bench.ref, images: benchImages }] }))
      .toBe(MISSING_CATALOG);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'catalog'],
    ['no records', { catalogVersion: 3 }],
    ['records not an array', { catalogVersion: 3, records: {} }],
    ['catalogVersion 0', { catalogVersion: 0, records: [] }],
    ['catalogVersion 1.5', { catalogVersion: 1.5, records: [] }],
    ['catalogVersion as string', { catalogVersion: '3', records: [] }],
    ['catalogVersion negative', { catalogVersion: -2, records: [] }],
  ])('a malformed module (%s) yields missing', (_label, module) => {
    expect(buildBundledCatalog([bench], module)).toEqual(MISSING_CATALOG);
  });

  it('joins curation with local images when ready, in curation order', () => {
    const result = buildBundledCatalog([bench, plank], {
      catalogVersion: 4,
      records: [{ ref: plank.ref, images: plankImages }, { ref: bench.ref, images: benchImages }],
    });
    expect(result).toEqual({
      status: 'ready',
      version: 4,
      entries: [{ ...bench, images: benchImages }, { ...plank, images: plankImages }],
    });
  });

  it('a ready catalog with no curation has zero entries but keeps its version', () => {
    expect(buildBundledCatalog([], { catalogVersion: 2, records: [{ ref: bench.ref, images: benchImages }] }))
      .toEqual({ status: 'ready', version: 2, entries: [] });
  });

  it('duplicate curation refs: the first wins', () => {
    const duplicate = curation({ ref: bench.ref, nameEs: 'Press de banca (otra)' });
    const result = buildBundledCatalog([bench, duplicate], { catalogVersion: 1, records: [] });
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]?.nameEs).toBe('Press de banca');
  });

  it('duplicate curation refs: the first valid one wins', () => {
    const invalidFirst = curation({ ref: bench.ref, nameEs: '   ' });
    const duplicate = curation({ ref: bench.ref, nameEs: 'Press de banca (otra)' });
    const result = buildBundledCatalog([invalidFirst, duplicate, bench], { catalogVersion: 1, records: [] });
    expect(result.entries.map((item) => item.nameEs)).toEqual(['Press de banca (otra)']);
  });

  it('a local record without curation is ignored', () => {
    const result = buildBundledCatalog([bench], {
      catalogVersion: 1,
      records: [{ ref: bench.ref, images: benchImages }, { ref: 'ol:sin-curacion', images: plankImages }],
    });
    expect(result.entries.map((item) => item.ref)).toEqual([bench.ref]);
  });

  it('a curated entry without a record gets null images', () => {
    const result = buildBundledCatalog([bench, plank], { catalogVersion: 1, records: [{ ref: bench.ref, images: benchImages }] });
    expect(result.entries.find((item) => item.ref === plank.ref)?.images).toEqual(NO_IMAGES);
  });

  it('a record with malformed images is ignored (entry offered without material); duplicate records keep the first', () => {
    const result = buildBundledCatalog([bench, plank], {
      catalogVersion: 1,
      records: [
        { ref: bench.ref, images: 'imagen' },
        { ref: plank.ref, images: plankImages },
        { ref: plank.ref, images: benchImages },
        { ref: 42, images: benchImages },
        null,
      ],
    });
    expect(result.entries.find((item) => item.ref === bench.ref)?.images).toEqual(NO_IMAGES);
    expect(result.entries.find((item) => item.ref === plank.ref)?.images).toEqual(plankImages);
  });

  it('invalid curation entries are skipped (bad ref, unknown muscle region, blank name)', () => {
    const badRef = curation({ ref: 'press-banca', nameEs: 'Sin prefijo' });
    const upperRef = curation({ ref: 'ol:Press', nameEs: 'Mayúsculas' });
    const badRegion = { ...curation({ ref: 'ol:region-rara', nameEs: 'Región rara' }), primary: ['hombro'] } as unknown as CatalogCurationEntry;
    const badSecondary = { ...curation({ ref: 'ol:secundario-raro', nameEs: 'Secundario raro' }), secondary: ['cuello'] } as unknown as CatalogCurationEntry;
    const blankName = curation({ ref: 'ol:sin-nombre', nameEs: '   ' });
    const badStatus = { ...curation({ ref: 'ol:estado-raro', nameEs: 'Estado raro' }), status: 'draft' } as unknown as CatalogCurationEntry;
    const result = buildBundledCatalog([badRef, upperRef, badRegion, badSecondary, blankName, badStatus, bench], { catalogVersion: 1, records: [] });
    expect(result.entries.map((item) => item.ref)).toEqual([bench.ref]);
  });

  it('retired entries are kept (old links stay readable) and indexed by ref', () => {
    const retired = curation({ ref: 'ol:press-viejo', nameEs: 'Press viejo', status: 'retired' });
    const result = buildBundledCatalog([bench, retired], { catalogVersion: 1, records: [] });
    expect(result.entries.map((item) => item.ref)).toEqual([bench.ref, retired.ref]);
    expect(catalogByRef(result).get(retired.ref)?.status).toBe('retired');
    expect(catalogByRef(MISSING_CATALOG).size).toBe(0);
  });
});

describe('getBundledCatalog', () => {
  it('under Jest resolves the stub and returns missing without throwing', () => {
    expect(() => getBundledCatalog()).not.toThrow();
    expect(getBundledCatalog()).toEqual({ status: 'missing', version: null, entries: [] });
    expect(getBundledCatalog()).toBe(getBundledCatalog());
  });
});
