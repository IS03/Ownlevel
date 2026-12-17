/**
 * F4 spike: OWNLEVEL's own editorial layer over the git-ignored provider copy.
 * Everything here is written by OWNLEVEL (es-AR names, aliases, taxonomy, corrections);
 * no provider text is committed (D1). Technique, safety tags and MET are not used (D3, D4).
 */
import type { MobileTrainingMuscleGroup } from '@/api/exercises';
import type { CatalogEntry, LocalCatalogModule, LocalCatalogRecord, MuscleRegion } from './catalog-types';

/** Provider muscle vocabulary → OWNLEVEL regions. Unknown terms are dropped and reported. */
export const PROVIDER_MUSCLES: Readonly<Record<string, MuscleRegion>> = {
  pectoralis_major: 'pecho',
  anterior_deltoid: 'deltoides-anterior',
  lateral_deltoid: 'deltoides-lateral',
  posterior_deltoid: 'deltoides-posterior',
  biceps_brachii: 'biceps',
  brachialis: 'biceps',
  triceps_brachii: 'triceps',
  forearm_flexors: 'antebrazo',
  latissimus_dorsi: 'dorsal',
  rhomboids: 'espalda-media',
  trapezius: 'trapecio',
  erector_spinae: 'lumbares',
  rectus_abdominis: 'abdomen',
  transverse_abdominis: 'abdomen',
  obliques: 'oblicuos',
  gluteus_maximus: 'gluteos',
  quadriceps: 'cuadriceps',
  adductors: 'aductores',
  hamstrings: 'isquiotibiales',
  calves: 'gemelos',
};

type Curation = {
  nameEs: string;
  aliases: string[];
  implement: string | null;
  muscleGroup: MobileTrainingMuscleGroup;
  /** Secondary regions the provider omits (sample review, F4.0 audit §3). */
  addSecondary?: MuscleRegion[];
};

export const REPDB_CURATION: Readonly<Record<string, Curation>> = {
  'bench-press': { nameEs: 'Press de banca con barra', aliases: ['press de banca', 'press plano', 'banco plano'], implement: 'Barra', muscleGroup: 'pecho' },
  'incline-db-press': { nameEs: 'Press inclinado con mancuernas', aliases: ['press inclinado', 'inclinado con mancuernas'], implement: 'Mancuernas', muscleGroup: 'pecho' },
  'lat-pulldown': { nameEs: 'Jalón al pecho', aliases: ['polea al pecho', 'jalón dorsal', 'tirón al pecho'], implement: 'Polea con barra', muscleGroup: 'espalda', addSecondary: ['trapecio'] },
  squat: { nameEs: 'Sentadilla con barra', aliases: ['sentadilla libre', 'sentadilla trasera', 'squat'], implement: 'Barra', muscleGroup: 'piernas', addSecondary: ['aductores'] },
  'leg-press': { nameEs: 'Prensa 45°', aliases: ['prensa', 'prensa de piernas', 'prensa inclinada'], implement: 'Máquina', muscleGroup: 'piernas', addSecondary: ['aductores'] },
  'romanian-deadlift': { nameEs: 'Peso muerto rumano', aliases: ['rumano', 'PMR', 'peso muerto piernas semirrígidas'], implement: 'Barra', muscleGroup: 'piernas', addSecondary: ['aductores', 'antebrazo'] },
  'lateral-raise': { nameEs: 'Vuelos laterales', aliases: ['elevaciones laterales', 'laterales con mancuernas'], implement: 'Mancuernas', muscleGroup: 'hombros', addSecondary: ['trapecio'] },
  'bicep-curl': { nameEs: 'Curl con mancuernas', aliases: ['curl de bíceps', 'bíceps con mancuernas'], implement: 'Mancuernas', muscleGroup: 'bíceps' },
  'tricep-pushdown': { nameEs: 'Extensión de tríceps en polea', aliases: ['polea tríceps', 'tríceps en polea', 'empuje de tríceps'], implement: 'Polea con barra', muscleGroup: 'tríceps' },
  plank: { nameEs: 'Plancha', aliases: ['plancha frontal', 'plancha en antebrazos', 'puente abdominal'], implement: 'Peso corporal', muscleGroup: 'abdomen', addSecondary: ['oblicuos', 'gluteos', 'cuadriceps', 'deltoides-anterior'] },
};

function regions(terms: readonly string[], unknown: Set<string>): MuscleRegion[] {
  const out: MuscleRegion[] = [];
  for (const term of terms) {
    const region = PROVIDER_MUSCLES[term];
    if (!region) unknown.add(term);
    else if (!out.includes(region)) out.push(region);
  }
  return out;
}

export type AdaptedCatalog = { entries: CatalogEntry[]; skipped: string[]; unknownMuscles: string[] };

/** Joins the local copy with the curation. A record without curation is skipped: never shown raw. */
export function adaptLocalCatalog(local: LocalCatalogModule): AdaptedCatalog {
  const unknown = new Set<string>(), skipped: string[] = [], entries: CatalogEntry[] = [];
  for (const record of local.records as readonly LocalCatalogRecord[]) {
    const curation = REPDB_CURATION[record.id];
    if (!curation) { skipped.push(record.id); continue; }
    const primary = regions(record.primaryMuscles, unknown);
    const secondary = [...regions(record.secondaryMuscles, unknown), ...(curation.addSecondary ?? [])]
      .filter((region, index, all) => !primary.includes(region) && all.indexOf(region) === index);
    entries.push({
      ref: `repdb:${record.id}`, source: 'repdb', status: 'active', nameEs: curation.nameEs, aliases: curation.aliases,
      nameEn: record.nameEn, primary, secondary, implement: curation.implement, muscleGroup: curation.muscleGroup,
      pattern: record.variationGroup,
      images: { start: record.images.start, end: record.images.peak, single: record.images.main },
    });
  }
  return { entries, skipped, unknownMuscles: [...unknown] };
}
