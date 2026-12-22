/**
 * F4.2 · Único punto que lee el interruptor del catálogo (`src/config/catalog-feature.js`, también lo lee el control de
 * build). En main queda en false: con false no aparece nada del catálogo (Explorar, ficha, vínculos, favoritos, atribución) y la
 * biblioteca se lee exactamente como hoy, sin `?catalogLinks=1` ni `?favorites=1`.
 */
import { F4_CATALOG_ENABLED } from '@/config/catalog-feature';

export function catalogEnabled(): boolean {
  const enabled: boolean = F4_CATALOG_ENABLED;
  return enabled;
}

/** Atribución exigida por la licencia del proveedor (D7): al pie de Explorar y en Ajustes. Texto fijo, en inglés. */
export const CATALOG_ATTRIBUTION = 'Exercise data by RepDB (repdb.co)';
