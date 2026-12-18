/**
 * F4.1 · Control de build del catálogo (contrato §3.7). Lo llama `scripts/ios-daily.mjs` antes de compilar:
 * imprime la versión y el recuento del catálogo que va a empaquetar Metro y, en Release, falla si F4 está activo y
 * el catálogo es el stub. Así nunca se distribuye por accidente una build con F4 y sin catálogo.
 *
 * Lee `assets-local/catalog/catalog-meta.json`, que escribe el script de importación junto al `index.js` (el
 * `index.js` hace `require` de imágenes y no se puede cargar en Node).
 */
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

/** @returns {{ status: 'stub' } | { status: 'invalid', reason: string } | { status: 'ready', catalogVersion: number, count: number }} */
function readCatalogMeta(appRoot) {
  const index = join(appRoot, 'assets-local', 'catalog', 'index.js');
  const metaPath = join(appRoot, 'assets-local', 'catalog', 'catalog-meta.json');
  if (!existsSync(index)) return { status: 'stub' };
  if (!existsSync(metaPath)) return { status: 'invalid', reason: 'falta catalog-meta.json junto al index.js' };
  let meta;
  try {
    meta = JSON.parse(readFileSync(metaPath, 'utf8'));
  } catch {
    return { status: 'invalid', reason: 'catalog-meta.json ilegible' };
  }
  if (!Number.isInteger(meta.catalogVersion) || meta.catalogVersion < 1 || !Number.isInteger(meta.count) || meta.count < 1) {
    return { status: 'invalid', reason: 'versión o recuento inválidos en catalog-meta.json' };
  }
  return { status: 'ready', catalogVersion: meta.catalogVersion, count: meta.count };
}

/** Decisión pura: qué imprimir y si la build puede seguir. */
function catalogBuildDecision({ configuration, f4Enabled, meta }) {
  const description = meta.status === 'ready'
    ? `versión ${meta.catalogVersion}, ${meta.count} ejercicios`
    : meta.status === 'stub' ? 'stub (sin copia local)' : `inválido (${meta.reason})`;
  const message = `Catálogo F4: ${description}; F4 ${f4Enabled ? 'activo' : 'inactivo'}; ${configuration}.`;
  const blocked = configuration === 'Release' && f4Enabled && meta.status !== 'ready';
  return {
    ok: !blocked,
    message: blocked ? `${message} Una build Release con F4 activo necesita el catálogo empaquetado: corré npm run catalog:import.` : message,
  };
}

module.exports = { catalogBuildDecision, readCatalogMeta };
