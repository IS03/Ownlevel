/**
 * F4.1 PR 4 · Importación: curación (unicidad, referencias estables, retiradas conservadas), manifiesto y hashes,
 * módulo generado y la regla D1 (en git solo IDs, archivos, hashes, commit, versión y texto propio).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from '@jest/globals';

import { palette } from '@/design-system/brand';

import { buildBundledCatalog } from './bundled-catalog';
import { CATALOG_CURATION } from './catalog-curation';
import { normalizeSearch } from './catalog-search';
import type { CatalogCurationEntry } from './catalog-types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const pipeline = require('../../scripts/catalog/catalog-pipeline.js');
const manifest = require('../../scripts/catalog/catalog-manifest.json');

const appRoot = join(__dirname, '..', '..');
const PINNED_COMMIT = '240f80216db18050f19d9cd8402ca126476d2b96';

function entry(ref: string, overrides: Partial<CatalogCurationEntry> = {}): CatalogCurationEntry {
  return {
    ref,
    status: 'active',
    nameEs: `Nombre ${ref}`,
    aliases: [],
    implement: 'Barra',
    muscleGroup: 'pecho',
    primary: ['pecho'],
    secondary: [],
    pattern: 'empuje-horizontal',
    ...overrides,
  };
}

function manifestEntry(ref: string, sourceId: string) {
  return {
    ref,
    sourceId,
    images: [{ pose: 'single', file: `images/flat/${sourceId}-main.webp`, blob: 'a'.repeat(40) }],
  };
}

function manifestOf(entries: ReturnType<typeof manifestEntry>[], catalogVersion = 1, commit = PINNED_COMMIT) {
  return { repository: 'RepDB/exercise-dataset', commit, catalogVersion, entries };
}

describe('curación commiteada', () => {
  it('pasa todas las reglas de §3.4 y tiene el tamaño acordado', () => {
    expect(pipeline.validateCuration(CATALOG_CURATION)).toEqual([]);
    expect(CATALOG_CURATION.length).toBeGreaterThanOrEqual(145);
    expect(CATALOG_CURATION.length).toBeLessThanOrEqual(155);
  });

  it('cubre todos los grupos musculares de fuerza y los implementos habituales', () => {
    const groups = new Set(CATALOG_CURATION.map((item) => item.muscleGroup));
    for (const group of ['pecho', 'espalda', 'piernas', 'hombros', 'bíceps', 'tríceps', 'abdomen']) expect(groups).toContain(group);
    const implementsUsed = new Set(CATALOG_CURATION.map((item) => item.implement));
    for (const item of ['Barra', 'Mancuernas', 'Máquina', 'Polea', 'Peso corporal', 'Banda']) expect(implementsUsed).toContain(item);
  });

  it('el catálogo no usa «Polea con barra» (Dirección, 18/12): el agarre va en el nombre', () => {
    expect(CATALOG_CURATION.filter((item) => item.implement === 'Polea con barra')).toEqual([]);
    expect(pipeline.validateCuration([entry('ol:a', { implement: 'Polea con barra' })])).toEqual(['ol:a: implemento fuera del vocabulario']);
  });

  it('el pipeline normaliza igual que la búsqueda de la app', () => {
    const texts = CATALOG_CURATION.flatMap((item) => [item.nameEs, ...item.aliases]);
    texts.push('Ñandú  Sentadilla°', 'PRESS—Banca (45°)', '  Remo,  con barra ');
    for (const text of texts) expect(pipeline.normalizeSearch(text)).toBe(normalizeSearch(text));
  });

  it('la app arma el catálogo completo con la curación y un módulo generado', () => {
    const records = CATALOG_CURATION.map((item) => ({
      ref: item.ref,
      images: { start: null, end: null, single: { light: 'l', dark: 'd' } },
    }));
    const catalog = buildBundledCatalog(CATALOG_CURATION, { catalogVersion: manifest.catalogVersion, records });
    expect(catalog.status).toBe('ready');
    expect(catalog.entries).toHaveLength(CATALOG_CURATION.length);
  });
});

describe('§3.4 · fallas de deduplicación', () => {
  it('dos referencias con el mismo nombre normalizado', () => {
    const errors = pipeline.validateCuration([
      entry('ol:press-banca', { nameEs: 'Press de banca' }),
      entry('ol:press-banca-2', { nameEs: 'PRESS DE BANCÁ' }),
    ]);
    expect(errors.join('\n')).toContain('repite un nombre o alias de ol:press-banca');
  });

  it('un alias igual al nombre o alias de otra referencia', () => {
    expect(pipeline.validateCuration([
      entry('ol:a', { nameEs: 'Press plano', aliases: [] }),
      entry('ol:b', { nameEs: 'Press de banca', aliases: ['press plano'] }),
    ])).toHaveLength(1);
    expect(pipeline.validateCuration([
      entry('ol:a', { aliases: ['polea al pecho'] }),
      entry('ol:b', { aliases: ['Polea al pecho'] }),
    ])).toHaveLength(1);
  });

  it('un alias igual a su propio nombre', () => {
    expect(pipeline.validateCuration([entry('ol:a', { nameEs: 'Remo', aliases: ['remo'] })])).toHaveLength(1);
  });

  it('referencia repetida o con formato inválido', () => {
    expect(pipeline.validateCuration([entry('ol:a'), entry('ol:a', { nameEs: 'Otro' })]).join('\n')).toContain('referencia repetida');
    expect(pipeline.validateCuration([entry('OL:Mayus')])).toEqual(['referencia inválida: OL:Mayus']);
  });

  it('vocabularios propios y músculos coherentes', () => {
    const errors = pipeline.validateCuration([
      entry('ol:a', { primary: ['pecho'], secondary: ['pecho'] }),
      entry('ol:b', { primary: [] }),
      entry('ol:c', { implement: 'Kettlebell' as never }),
      entry('ol:d', { primary: ['pectoralis_major' as never] }),
    ]);
    expect(errors).toEqual([
      'ol:a: pecho es principal y secundario',
      'ol:b: sin músculos principales',
      'ol:c: implemento fuera del vocabulario',
      'ol:d: región desconocida pectoralis_major',
    ]);
  });

  it('dos referencias que apuntan al mismo registro de origen', () => {
    const curation = [entry('ol:a'), entry('ol:b', { nameEs: 'Otro' })];
    const errors = pipeline.validateManifest(manifestOf([manifestEntry('ol:a', 'bench-press'), manifestEntry('ol:b', 'bench-press')]), curation);
    expect(errors).toEqual(['ol:b: el registro de origen bench-press ya es de ol:a']);
  });

  it('una referencia retirada que desaparece de la curación', () => {
    const errors = pipeline.validateManifest(
      manifestOf([manifestEntry('ol:a', 'bench-press'), manifestEntry('ol:vieja', 'squat')]),
      [entry('ol:a')],
    );
    expect(errors).toEqual(['ol:vieja: está en el manifiesto y desapareció de la curación (las retiradas se conservan)']);
    const retired = pipeline.validateManifest(
      manifestOf([manifestEntry('ol:a', 'bench-press'), manifestEntry('ol:vieja', 'squat')]),
      [entry('ol:a'), entry('ol:vieja', { status: 'retired', nameEs: 'Vieja' })],
    );
    expect(retired).toEqual([]);
  });

  it('una referencia curada sin registro, archivos o poses inconsistentes', () => {
    const bad = { ...manifestEntry('ol:a', 'bench-press') };
    bad.images = [
      { pose: 'single', file: 'images/flat/otra-main.webp', blob: 'a'.repeat(40) },
      { pose: 'start', file: 'images/flat/bench-press-start.webp', blob: 'nohex' },
    ];
    const errors = pipeline.validateManifest(manifestOf([bad]), [entry('ol:a'), entry('ol:b', { nameEs: 'B' })]);
    expect(errors).toEqual([
      'ol:a: archivo inesperado images/flat/otra-main.webp',
      'ol:a: blob inválido',
      'ol:a: una pose única no se combina con inicial/final',
      'ol:b: curada sin registro en el manifiesto',
    ]);
  });
});

describe('referencias estables entre versiones', () => {
  const v1 = manifestOf([manifestEntry('ol:a', 'bench-press'), manifestEntry('ol:b', 'squat')]);

  it('una referencia publicada no desaparece ni cambia de registro', () => {
    expect(pipeline.validateManifestEvolution(v1, manifestOf([manifestEntry('ol:a', 'bench-press')], 2)))
      .toEqual(['ol:b: una referencia publicada no puede desaparecer']);
    expect(pipeline.validateManifestEvolution(v1, manifestOf([manifestEntry('ol:a', 'bench-press'), manifestEntry('ol:b', 'front-squat')], 2)))
      .toEqual(['ol:b: cambió de registro de origen (squat → front-squat)']);
  });

  it('cualquier cambio sube la versión, que nunca baja', () => {
    const added = manifestOf([...v1.entries, manifestEntry('ol:c', 'deadlift')]);
    expect(pipeline.validateManifestEvolution(v1, added)).toEqual(['las entradas o el commit cambiaron sin subir catalogVersion']);
    expect(pipeline.validateManifestEvolution(v1, { ...added, catalogVersion: 2 })).toEqual([]);
    expect(pipeline.validateManifestEvolution(v1, manifestOf(v1.entries, 1, 'b'.repeat(40)))).toHaveLength(1);
    expect(pipeline.validateManifestEvolution({ ...v1, catalogVersion: 3 }, { ...v1, catalogVersion: 2 })).toEqual(['catalogVersion bajó']);
    expect(pipeline.validateManifestEvolution(v1, v1)).toEqual([]);
    expect(pipeline.validateManifestEvolution(null, v1)).toEqual([]);
  });
});

describe('manifiesto commiteado y hashes', () => {
  it('fija la fuente: repositorio, commit 240f802 y versión 1', () => {
    expect(manifest.repository).toBe('RepDB/exercise-dataset');
    expect(manifest.commit).toBe(PINNED_COMMIT);
    expect(manifest.catalogVersion).toBe(1);
  });

  it('coincide con la curación: una referencia por ejercicio, un registro de origen por referencia', () => {
    expect(pipeline.validateManifest(manifest, CATALOG_CURATION)).toEqual([]);
    expect(manifest.entries.map((item: { ref: string }) => item.ref)).toEqual(CATALOG_CURATION.map((item) => item.ref));
  });

  it('D1: solo IDs, archivos, blob SHA, commit y versión; ningún texto del proveedor', () => {
    expect(Object.keys(manifest).sort()).toEqual(['_comment', 'catalogVersion', 'commit', 'entries', 'repository']);
    for (const item of manifest.entries) {
      expect(Object.keys(item).sort()).toEqual(['images', 'ref', 'sourceId']);
      for (const image of item.images) {
        expect(Object.keys(image).sort()).toEqual(['blob', 'file', 'pose']);
        expect(image.file).toMatch(/^images\/flat\/[a-z0-9-]+-(start|peak|main)\.webp$/);
      }
    }
  });

  it('calcula el blob SHA igual que git', () => {
    expect(pipeline.gitBlobSha(Buffer.alloc(0))).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    expect(pipeline.gitBlobSha(Buffer.from('hello\n'))).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
  });

  it('arma las imágenes desde el árbol del commit: start → inicial, peak → final, main → única', () => {
    const tree = [
      { path: 'images/flat/bench-press-start.webp', type: 'blob', sha: '1'.repeat(40) },
      { path: 'images/flat/bench-press-peak.webp', type: 'blob', sha: '2'.repeat(40) },
      { path: 'images/flat/plank-main.webp', type: 'blob', sha: '3'.repeat(40) },
      { path: 'images/flat', type: 'tree', sha: '4'.repeat(40) },
    ];
    const { entries, errors } = pipeline.resolveManifestImages(
      [{ ref: 'ol:press', sourceId: 'bench-press' }, { ref: 'ol:plancha', sourceId: 'plank' }, { ref: 'ol:nada', sourceId: 'missing' }],
      tree,
    );
    expect(entries[0].images.map((image: { pose: string }) => image.pose)).toEqual(['start', 'end']);
    expect(entries[1].images).toEqual([{ pose: 'single', file: 'images/flat/plank-main.webp', blob: '3'.repeat(40) }]);
    expect(errors).toEqual(['ol:nada: missing no tiene imágenes en el commit fijado']);
  });
});

describe('módulo generado y tono oscuro', () => {
  it('renderiza un LocalCatalogModule con require relativos que la app acepta', () => {
    const source = pipeline.renderCatalogModule({
      catalogVersion: 1,
      records: [
        { ref: 'ol:press', images: { start: { light: 'press-start.webp', dark: 'press-start-dark.webp' }, end: { light: 'press-end.webp', dark: 'press-end-dark.webp' }, single: null } },
        { ref: 'ol:plancha', images: { start: null, end: null, single: { light: 'plancha-single.webp', dark: 'plancha-single-dark.webp' } } },
      ],
    });
    expect(source).toContain('require("./images/press-start-dark.webp")');
    const required: string[] = [];
    const module = { exports: {} as unknown };
    new Function('module', 'require', source)(module, (path: string) => {
      required.push(path);
      return required.length;
    });
    expect(required).toHaveLength(6);
    const catalog = buildBundledCatalog(
      [entry('ol:press'), entry('ol:plancha', { nameEs: 'Plancha' })],
      module.exports,
    );
    expect(catalog.status).toBe('ready');
    expect(catalog.version).toBe(1);
    expect(catalog.entries[0].images.start).toEqual({ light: 1, dark: 2 });
    expect(catalog.entries[1].images.single).toEqual({ light: 5, dark: 6 });
  });

  it('toma el tono oscuro neutro de la paleta de marca (palette.dark.elevated)', () => {
    const tokens = readFileSync(join(appRoot, '..', '..', 'docs/brand/ownlevel-marca/tema/tokens.ts'), 'utf8');
    const color = pipeline.darkPaletteColor(tokens, 'elevated');
    expect(color).toBe(palette.dark.elevated.toUpperCase());
    expect(() => pipeline.darkPaletteColor('export const palette = {}', 'elevated')).toThrow();
  });

  it('la copia local sigue ignorada por git', () => {
    expect(readFileSync(join(appRoot, '.gitignore'), 'utf8').split('\n')).toContain('/assets-local/');
  });
});
