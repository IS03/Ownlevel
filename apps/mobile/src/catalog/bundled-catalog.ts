/**
 * F4.1 · Une la curación commiteada con el módulo local de imágenes (D2). Puro: sin red, sin estado global.
 *
 * - Sin copia local (stub, `catalogVersion: null`) o con un módulo mal formado: `missing` con cero entradas.
 * - Una referencia por ejercicio: si la curación repite un `ref`, gana la primera aparición válida y el resto se descarta
 *   (el script de importación ya falla ante duplicados; esto es la red de seguridad del cliente).
 * - Un registro local sin curación se ignora (no hay texto propio para mostrarlo). Una entrada curada sin imágenes
 *   se ofrece igual, sin material.
 */
import {
  MUSCLE_REGIONS,
  type BundledCatalog,
  type CatalogCurationEntry,
  type CatalogEntry,
  type CatalogImages,
  type CatalogPoseImages,
  type LocalCatalogModule,
} from './catalog-types';

const CATALOG_REF_PATTERN = /^ol:[a-z0-9][a-z0-9-]{0,79}$/;
const NO_IMAGES: CatalogImages = { start: null, end: null, single: null };
const REGIONS = new Set<string>(MUSCLE_REGIONS);

export const MISSING_CATALOG: BundledCatalog = { status: 'missing', version: null, entries: [] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isImageSource(value: unknown): boolean {
  return value === null || typeof value === 'number' || isRecord(value) || Array.isArray(value);
}

function parsePose(value: unknown): CatalogPoseImages | null | undefined {
  if (value === null || value === undefined) return null;
  if (!isRecord(value) || !isImageSource(value.light ?? null) || !isImageSource(value.dark ?? null)) return undefined;
  return { light: (value.light ?? null) as CatalogPoseImages['light'], dark: (value.dark ?? null) as CatalogPoseImages['dark'] };
}

function parseImages(value: unknown): CatalogImages | undefined {
  if (!isRecord(value)) return undefined;
  const start = parsePose(value.start);
  const end = parsePose(value.end);
  const single = parsePose(value.single);
  if (start === undefined || end === undefined || single === undefined) return undefined;
  return { start, end, single };
}

function validCuration(entry: CatalogCurationEntry): boolean {
  return CATALOG_REF_PATTERN.test(entry.ref) && (entry.status === 'active' || entry.status === 'retired')
    && entry.nameEs.trim().length > 0 && entry.primary.every((region) => REGIONS.has(region))
    && entry.secondary.every((region) => REGIONS.has(region));
}

export function buildBundledCatalog(curation: readonly CatalogCurationEntry[], module: unknown): BundledCatalog {
  if (!isRecord(module) || !Array.isArray(module.records)) return MISSING_CATALOG;
  const version = (module as Partial<LocalCatalogModule>).catalogVersion;
  if (version === null || typeof version !== 'number' || !Number.isInteger(version) || version < 1) return MISSING_CATALOG;

  const images = new Map<string, CatalogImages>();
  for (const record of module.records as unknown[]) {
    if (!isRecord(record) || typeof record.ref !== 'string' || images.has(record.ref)) continue;
    const parsed = parseImages(record.images);
    if (parsed) images.set(record.ref, parsed);
  }

  const seen = new Set<string>();
  const entries: CatalogEntry[] = [];
  for (const entry of curation) {
    if (seen.has(entry.ref) || !validCuration(entry)) continue;
    seen.add(entry.ref);
    entries.push({ ...entry, images: images.get(entry.ref) ?? NO_IMAGES });
  }
  return { status: 'ready', version, entries };
}

/** Índice por referencia (incluye retiradas: un vínculo viejo sigue mostrando su material). */
export function catalogByRef(catalog: BundledCatalog): ReadonlyMap<string, CatalogEntry> {
  return new Map(catalog.entries.map((entry) => [entry.ref, entry]));
}
