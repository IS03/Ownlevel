/**
 * F4.1 PR 4 · Control de build del catálogo (contrato §3.7), probado en seco: sin compilar nada. Cubre la decisión,
 * la lectura de la copia local y que `ios:daily` la corra antes de preparar o compilar.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from '@jest/globals';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { catalogBuildDecision, readCatalogMeta } = require('../../scripts/catalog/catalog-build-check.js');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { F4_CATALOG_ENABLED } = require('../config/catalog-feature.js');

const READY = { status: 'ready', catalogVersion: 1, count: 150 };
const STUB = { status: 'stub' };

describe('catalogBuildDecision', () => {
  it('Release con F4 activo y catálogo en stub: falla y dice cómo seguir', () => {
    const decision = catalogBuildDecision({ configuration: 'Release', f4Enabled: true, meta: STUB });
    expect(decision.ok).toBe(false);
    expect(decision.message).toContain('stub (sin copia local)');
    expect(decision.message).toContain('npm run catalog:import');
  });

  it('Release con F4 activo y catálogo inválido: también falla', () => {
    const decision = catalogBuildDecision({ configuration: 'Release', f4Enabled: true, meta: { status: 'invalid', reason: 'x' } });
    expect(decision.ok).toBe(false);
  });

  it('imprime versión y recuento cuando el catálogo está empaquetado', () => {
    expect(catalogBuildDecision({ configuration: 'Release', f4Enabled: true, meta: READY })).toEqual({
      ok: true,
      message: 'Catálogo F4: versión 1, 150 ejercicios; F4 activo; Release.',
    });
  });

  it('con F4 inactivo o en Debug el stub no bloquea, pero se informa', () => {
    expect(catalogBuildDecision({ configuration: 'Release', f4Enabled: false, meta: STUB })).toEqual({
      ok: true,
      message: 'Catálogo F4: stub (sin copia local); F4 inactivo; Release.',
    });
    expect(catalogBuildDecision({ configuration: 'Debug', f4Enabled: true, meta: STUB }).ok).toBe(true);
  });
});

describe('readCatalogMeta', () => {
  let root: string | undefined;
  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });
  function appWith(files: Record<string, string>): string {
    root = mkdtempSync(join(tmpdir(), 'ownlevel-catalog-check-'));
    mkdirSync(join(root, 'assets-local', 'catalog'), { recursive: true });
    for (const [name, content] of Object.entries(files)) writeFileSync(join(root, 'assets-local', 'catalog', name), content);
    return root;
  }

  it('sin index.js es el stub', () => {
    expect(readCatalogMeta(appWith({}))).toEqual({ status: 'stub' });
  });

  it('con index.js y meta válida devuelve versión y recuento', () => {
    const app = appWith({ 'index.js': 'module.exports = {}', 'catalog-meta.json': JSON.stringify({ catalogVersion: 2, count: 151 }) });
    expect(readCatalogMeta(app)).toEqual({ status: 'ready', catalogVersion: 2, count: 151 });
  });

  it('meta ausente, ilegible o con valores inválidos es inválida', () => {
    expect(readCatalogMeta(appWith({ 'index.js': '' })).status).toBe('invalid');
    rmSync(root!, { recursive: true, force: true });
    expect(readCatalogMeta(appWith({ 'index.js': '', 'catalog-meta.json': '{' })).status).toBe('invalid');
    rmSync(root!, { recursive: true, force: true });
    expect(readCatalogMeta(appWith({ 'index.js': '', 'catalog-meta.json': '{"catalogVersion":0,"count":3}' })).status).toBe('invalid');
  });
});

describe('integración con ios:daily', () => {
  const script = readFileSync(join(__dirname, '..', '..', 'scripts', 'ios-daily.mjs'), 'utf8');

  it('corre el control antes de preparar o compilar, siempre como Release', () => {
    expect(script).toContain("catalogBuildDecision({ configuration: 'Release', f4Enabled: F4_CATALOG_ENABLED, meta: readCatalogMeta(root) })");
    const check = script.indexOf("if (action === 'prepare' || action === 'build') catalogCheck();");
    const prepare = script.indexOf("if (action === 'prepare' || action === 'build') prepare();");
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(prepare);
  });

  it('F4 sigue apagado hasta F4.2', () => {
    expect(F4_CATALOG_ENABLED).toBe(false);
  });
});
