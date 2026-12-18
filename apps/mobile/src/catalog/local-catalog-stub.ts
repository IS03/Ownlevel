/**
 * Reemplazo commiteado de `ownlevel-catalog-local` cuando no existe la copia local ignorada por git
 * (`apps/mobile/assets-local/catalog/index.js`): CI, tests y clones nuevos. El catálogo queda `missing`.
 */
import type { LocalCatalogModule } from './catalog-types';

const stub: LocalCatalogModule = { catalogVersion: null, records: [] };
export default stub;
