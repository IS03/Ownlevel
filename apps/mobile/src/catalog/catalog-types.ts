/**
 * F4.1 · Tipos del catálogo de referencia (contrato §1.1, §3). El catálogo es de solo lectura y vive en la app:
 * - La curación (nombres ES, alias es-AR, implemento, músculos en la taxonomía propia, estado) es texto propio de
 *   OWNLEVEL y va commiteada (`catalog-curation.ts`, la completa el PR 4 de importación).
 * - Las imágenes y la versión llegan por `ownlevel-catalog-local`, el módulo generado en la copia local ignorada por
 *   git (D1/D2). Sin esa copia se resuelve un stub vacío y el catálogo queda `missing`, nunca roto.
 */
import type { ImageSourcePropType } from 'react-native';
import type { MobileTrainingMuscleGroup } from '@/api/exercises';

/** Regiones anatómicas propias de OWNLEVEL (B4). */
export type MuscleRegion =
  | 'pecho'
  | 'deltoides-anterior'
  | 'deltoides-lateral'
  | 'deltoides-posterior'
  | 'biceps'
  | 'triceps'
  | 'antebrazo'
  | 'abdomen'
  | 'oblicuos'
  | 'trapecio'
  | 'dorsal'
  | 'espalda-media'
  | 'lumbares'
  | 'gluteos'
  | 'cuadriceps'
  | 'aductores'
  | 'isquiotibiales'
  | 'gemelos';

export const MUSCLE_REGIONS: readonly MuscleRegion[] = [
  'pecho', 'deltoides-anterior', 'deltoides-lateral', 'deltoides-posterior', 'biceps', 'triceps', 'antebrazo',
  'abdomen', 'oblicuos', 'trapecio', 'dorsal', 'espalda-media', 'lumbares', 'gluteos', 'cuadriceps', 'aductores',
  'isquiotibiales', 'gemelos',
];

/** Una entrada curada: todo texto propio. `ref` es `ol:<slug>`, nunca un ID del proveedor. */
export type CatalogCurationEntry = {
  ref: string;
  /** `retired`: se conserva para que los vínculos existentes sigan legibles; nunca se ofrece para uno nuevo. */
  status: 'active' | 'retired';
  nameEs: string;
  aliases: readonly string[];
  /** Mismo vocabulario que el editor de ejercicios propios (EXERCISE_IMPLEMENT_OPTIONS). */
  implement: string | null;
  /** Grupo del ejercicio propio que se propone al crear desde el catálogo. */
  muscleGroup: MobileTrainingMuscleGroup | null;
  primary: readonly MuscleRegion[];
  secondary: readonly MuscleRegion[];
  /** Familia de movimiento. */
  pattern: string | null;
};

/** Imágenes fijas «posición inicial/final» (§9) en las dos variantes de D5 (b). Null = sin imagen para esa pose. */
export type CatalogPoseImages = {
  light: ImageSourcePropType | null;
  dark: ImageSourcePropType | null;
};

export type CatalogImages = {
  start: CatalogPoseImages | null;
  end: CatalogPoseImages | null;
  /** Ejercicios de una sola pose (plancha). */
  single: CatalogPoseImages | null;
};

export type CatalogEntry = CatalogCurationEntry & { images: CatalogImages };

/** Un registro del módulo generado: solo la referencia propia y sus imágenes. */
export type LocalCatalogRecord = {
  ref: string;
  images: CatalogImages;
};

/** Forma del módulo `ownlevel-catalog-local` (y de su stub commiteado). */
export type LocalCatalogModule = {
  /** Versión del catálogo empaquetado (entero que sube el script en cada importación con cambios); null = stub. */
  catalogVersion: number | null;
  records: readonly LocalCatalogRecord[];
};

export type BundledCatalog =
  /** Sin copia local (CI, tests, clon nuevo) o módulo inválido: el catálogo está vacío, no roto. */
  | { status: 'missing'; version: null; entries: readonly CatalogEntry[] }
  | { status: 'ready'; version: number; entries: readonly CatalogEntry[] };
