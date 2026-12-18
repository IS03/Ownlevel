/**
 * F4 spike (D9): types of the read-only catalog. Not product code: lives on spike/f4-catalogo only.
 * The provider's records and images never enter git (D1); they reach the app through
 * `ownlevel-catalog-local`, a module generated into the ignored assets-local/ folder.
 */
import type { ImageSourcePropType } from 'react-native';
import type { MobileTrainingMuscleGroup } from '@/api/exercises';

/** OWNLEVEL's own anatomical regions, drawn by the front/back SVG (B4). */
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

export type CatalogSource = 'repdb' | 'synthetic';

/** «Posición inicial/final» (§9): still images, never an animation. Null = no image for that pose. */
export type CatalogImages = {
  start: ImageSourcePropType | null;
  end: ImageSourcePropType | null;
  /** Single-pose exercises (plank). */
  single: ImageSourcePropType | null;
};

export type CatalogEntry = {
  /** Stable catalog reference: `<source>:<id>`. Never a personal exercise id. */
  ref: string;
  source: CatalogSource;
  /** `retired`: kept for existing links, never offered for new ones. */
  status: 'active' | 'retired';
  nameEs: string;
  /** es-AR aliases written by OWNLEVEL. */
  aliases: readonly string[];
  /** Provider's English name, searchable but never shown as the title. */
  nameEn: string | null;
  primary: readonly MuscleRegion[];
  secondary: readonly MuscleRegion[];
  /** Same vocabulary as the personal exercise editor (EXERCISE_IMPLEMENT_OPTIONS). */
  implement: string | null;
  /** Personal exercise group the entry maps to when creating a personal one. */
  muscleGroup: MobileTrainingMuscleGroup | null;
  /** Movement family (the provider's variation group, or a synthetic one). */
  pattern: string | null;
  images: CatalogImages;
};

/** One record of the generated local module: only what the spike keeps (D3, D4). */
export type LocalCatalogRecord = {
  id: string;
  nameEn: string | null;
  equipment: string | null;
  variationGroup: string | null;
  primaryMuscles: readonly string[];
  secondaryMuscles: readonly string[];
  images: { start: ImageSourcePropType | null; peak: ImageSourcePropType | null; main: ImageSourcePropType | null };
};

/** Shape of the generated local module (and of its committed empty stub). */
export type LocalCatalogModule = {
  /** Pinned provider commit the copy came from, or null for the stub. */
  sourceCommit: string | null;
  /** Bytes of the bundled images, measured by the fetch script. */
  imageBytes: number;
  records: readonly LocalCatalogRecord[];
};
