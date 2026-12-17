/**
 * Committed stand-in for `ownlevel-catalog-local` when the git-ignored copy does not exist
 * (CI, tests, a fresh clone). The app then shows the spike without provider entries.
 */
import type { LocalCatalogModule } from './catalog-types';

const stub: LocalCatalogModule = { sourceCommit: null, imageBytes: 0, records: [] };
export default stub;
