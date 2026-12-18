/**
 * Único punto que importa `ownlevel-catalog-local`. Metro lo resuelve a la copia local ignorada por git
 * (`assets-local/catalog/index.js`) si existe y si no al stub commiteado; TypeScript y Jest siempre ven el stub.
 */
import localCatalog from 'ownlevel-catalog-local';
import { buildBundledCatalog } from './bundled-catalog';
import { CATALOG_CURATION } from './catalog-curation';
import type { BundledCatalog } from './catalog-types';

let cached: BundledCatalog | undefined;

export function getBundledCatalog(): BundledCatalog {
  cached ??= buildBundledCatalog(CATALOG_CURATION, localCatalog);
  return cached;
}
