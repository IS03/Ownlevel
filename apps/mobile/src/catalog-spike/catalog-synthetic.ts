/**
 * F4 spike: deterministic synthetic catalog for search/list stress tests (150 and 708 entries).
 * Every name is generated here from movement × implement × variant; no text comes from any
 * external dataset. Synthetic entries never carry provider images.
 */
import type { MobileTrainingMuscleGroup } from '@/api/exercises';
import { EXERCISE_IMPLEMENT_OPTIONS } from '@/training/exercise-library-model';
import type { CatalogEntry, MuscleRegion } from './catalog-types';

export const SYNTHETIC_SIZES = [150, 708] as const;

type Implement = (typeof EXERCISE_IMPLEMENT_OPTIONS)[number];

type Variant = {
  es: string;
  en: string;
  /** `pre`: right after the movement name; `post`: after the implement. */
  at: 'pre' | 'post';
  /** Implements the variant makes sense with; all of the movement's when absent. */
  only?: readonly Implement[];
};

type Movement = {
  es: string;
  en: string;
  group: MobileTrainingMuscleGroup;
  primary: readonly MuscleRegion[];
  secondary: readonly MuscleRegion[];
  pattern: string;
  implementsList: readonly Implement[];
  /** Implement already implied by the name (no «en máquina» after «Prensa de piernas»). */
  implicit?: Implement;
  variants: readonly Variant[];
  aliases: readonly string[];
};

const IMPLEMENT_ES: Record<Implement, string> = {
  Máquina: 'en máquina',
  Mancuernas: 'con mancuernas',
  Polea: 'en polea',
  'Polea con barra': 'en polea con barra',
  Barra: 'con barra',
  'Peso corporal': 'con peso corporal',
  Smith: 'en Smith',
  Banda: 'con banda',
  Otro: 'con kettlebell',
};

const IMPLEMENT_EN: Record<Implement, string> = {
  Máquina: 'Machine',
  Mancuernas: 'Dumbbell',
  Polea: 'Cable',
  'Polea con barra': 'Cable Bar',
  Barra: 'Barbell',
  'Peso corporal': 'Bodyweight',
  Smith: 'Smith Machine',
  Banda: 'Band',
  Otro: 'Kettlebell',
};

const IMPLEMENT_ALIAS: Record<Implement, string> = {
  Máquina: 'máquina',
  Mancuernas: 'mancuernas',
  Polea: 'polea',
  'Polea con barra': 'polea',
  Barra: 'barra',
  'Peso corporal': 'sin peso',
  Smith: 'Smith',
  Banda: 'banda',
  Otro: 'pesa rusa',
};

const v = (es: string, en: string, at: Variant['at'], only?: readonly Implement[]): Variant =>
  ({ es, en, at, ...(only ? { only } : {}) });

const PAUSE = v('con pausa', 'Paused', 'post');
const ECCENTRIC = v('con énfasis excéntrico', 'Eccentric', 'post');
const ONE_ARM = v('a una mano', 'One-Arm', 'post', ['Mancuernas', 'Polea', 'Banda', 'Otro', 'Máquina']);
const UNILATERAL = v('unilateral', 'Single-Arm', 'post', ['Mancuernas', 'Polea', 'Máquina', 'Banda']);
const STANDING = v('de pie', 'Standing', 'post');
const PRONATED = v('en pronación', 'Pronated', 'post');
const SUPINATED = v('en supinación', 'Supinated', 'post');
const NEUTRAL = v('agarre neutro', 'Neutral-Grip', 'post');
const WIDE = v('agarre amplio', 'Wide-Grip', 'post');
const CLOSE = v('agarre cerrado', 'Close-Grip', 'post');
const SLOW = v('con tempo lento', 'Tempo', 'post');
const PARTIAL = v('con rango parcial', 'Partial', 'post');
const KNEELING = v('de rodillas', 'Kneeling', 'post');
const SINGLE_LEG = v('a una pierna', 'Single-Leg', 'post');

const MOVEMENTS: readonly Movement[] = [
  {
    es: 'Press de banca', en: 'Bench Press', group: 'pecho',
    primary: ['pecho'], secondary: ['triceps', 'deltoides-anterior'], pattern: 'empuje-horizontal',
    implementsList: ['Barra', 'Mancuernas', 'Smith', 'Máquina'],
    variants: [v('inclinado', 'Incline', 'pre'), v('declinado', 'Decline', 'pre'), PAUSE, CLOSE, ECCENTRIC, SLOW, v('en el suelo', 'Floor', 'post')],
    aliases: ['Pecho plano', 'Banco plano', 'Press plano'],
  },
  {
    es: 'Press', en: 'Press', group: 'pecho',
    primary: ['pecho'], secondary: ['deltoides-anterior', 'triceps'], pattern: 'empuje-horizontal',
    implementsList: ['Smith', 'Mancuernas', 'Máquina', 'Banda'],
    variants: [v('inclinado', 'Incline', 'pre'), v('declinado', 'Decline', 'pre'), v('convergente', 'Converging', 'pre', ['Máquina']), UNILATERAL, PAUSE],
    aliases: ['Press de pecho', 'Empuje de pecho'],
  },
  {
    es: 'Aperturas', en: 'Fly', group: 'pecho',
    primary: ['pecho'], secondary: ['deltoides-anterior'], pattern: 'aducción-horizontal',
    implementsList: ['Mancuernas', 'Polea', 'Máquina', 'Banda'],
    variants: [v('en banco inclinado', 'Incline', 'post'), v('en banco declinado', 'Decline', 'post'), v('de abajo hacia arriba', 'Low-to-High', 'post', ['Polea', 'Banda']), UNILATERAL, PAUSE],
    aliases: ['Cruces', 'Peck deck', 'Mariposa'],
  },
  {
    es: 'Flexiones de brazos', en: 'Push-Up', group: 'pecho',
    primary: ['pecho'], secondary: ['triceps', 'deltoides-anterior', 'abdomen'], pattern: 'empuje-horizontal',
    implementsList: ['Peso corporal', 'Banda'], implicit: 'Peso corporal',
    variants: [CLOSE, WIDE, v('con apoyo de rodillas', 'Kneeling', 'post'), v('con pies elevados', 'Decline', 'post'), v('con déficit', 'Deficit', 'post'), PAUSE],
    aliases: ['Lagartijas', 'Push-ups'],
  },
  {
    es: 'Remo', en: 'Row', group: 'espalda',
    primary: ['espalda-media', 'dorsal'], secondary: ['biceps', 'deltoides-posterior'], pattern: 'tracción-horizontal',
    implementsList: ['Barra', 'Mancuernas', 'Polea', 'Máquina', 'Smith'],
    variants: [v('Pendlay', 'Pendlay', 'pre', ['Barra']), ONE_ARM, v('sentado', 'Seated', 'post', ['Polea', 'Máquina']), v('en banco inclinado', 'Chest-Supported', 'post'), PRONATED, SUPINATED, NEUTRAL, WIDE, PAUSE],
    aliases: ['Remo serrucho', 'Tirón horizontal', 'Remo bajo'],
  },
  {
    es: 'Jalón al pecho', en: 'Lat Pulldown', group: 'espalda',
    primary: ['dorsal'], secondary: ['biceps', 'espalda-media'], pattern: 'tracción-vertical',
    implementsList: ['Polea', 'Polea con barra', 'Máquina', 'Banda'],
    variants: [WIDE, CLOSE, NEUTRAL, SUPINATED, UNILATERAL, v('de rodillas', 'Kneeling', 'post', ['Polea', 'Banda']), ECCENTRIC],
    aliases: ['Polea al pecho', 'Jalón dorsal', 'Tirón vertical'],
  },
  {
    es: 'Dominadas', en: 'Pull-Up', group: 'espalda',
    primary: ['dorsal'], secondary: ['biceps', 'espalda-media', 'antebrazo'], pattern: 'tracción-vertical',
    implementsList: ['Peso corporal', 'Banda', 'Máquina'], implicit: 'Peso corporal',
    variants: [WIDE, CLOSE, NEUTRAL, SUPINATED, v('con lastre', 'Weighted', 'post', ['Peso corporal']), ECCENTRIC, PAUSE],
    aliases: ['Barra fija', 'Pull-ups', 'Chin-ups'],
  },
  {
    es: 'Pullover', en: 'Pullover', group: 'espalda',
    primary: ['dorsal'], secondary: ['pecho', 'triceps'], pattern: 'extensión-de-hombro',
    implementsList: ['Mancuernas', 'Polea', 'Polea con barra', 'Máquina'],
    variants: [STANDING, v('en banco plano', 'Flat Bench', 'post', ['Mancuernas']), KNEELING, SLOW],
    aliases: ['Pull over', 'Jalón con brazos rectos'],
  },
  {
    es: 'Press militar', en: 'Overhead Press', group: 'hombros',
    primary: ['deltoides-anterior'], secondary: ['deltoides-lateral', 'triceps'], pattern: 'empuje-vertical',
    implementsList: ['Barra', 'Mancuernas', 'Smith', 'Máquina'],
    variants: [v('Arnold', 'Arnold', 'pre', ['Mancuernas']), STANDING, v('sentado', 'Seated', 'post'), v('por detrás de la nuca', 'Behind-the-Neck', 'post', ['Barra', 'Smith']), ONE_ARM, PAUSE, NEUTRAL],
    aliases: ['Press de hombros', 'Press arriba', 'Militar'],
  },
  {
    es: 'Elevación lateral', en: 'Lateral Raise', group: 'hombros',
    primary: ['deltoides-lateral'], secondary: ['trapecio'], pattern: 'abducción-de-hombro',
    implementsList: ['Mancuernas', 'Polea', 'Máquina', 'Banda'],
    variants: [ONE_ARM, v('sentada', 'Seated', 'post'), v('inclinada', 'Leaning', 'post'), PARTIAL, SLOW, PAUSE],
    aliases: ['Vuelos laterales', 'Laterales'],
  },
  {
    es: 'Elevación frontal', en: 'Front Raise', group: 'hombros',
    primary: ['deltoides-anterior'], secondary: ['pecho'], pattern: 'flexión-de-hombro',
    implementsList: ['Mancuernas', 'Polea', 'Barra', 'Banda', 'Otro'],
    variants: [ONE_ARM, NEUTRAL, PRONATED, SLOW],
    aliases: ['Frontales', 'Vuelos frontales'],
  },
  {
    es: 'Vuelos posteriores', en: 'Rear Delt Fly', group: 'hombros',
    primary: ['deltoides-posterior'], secondary: ['espalda-media', 'trapecio'], pattern: 'abducción-horizontal',
    implementsList: ['Mancuernas', 'Polea', 'Máquina', 'Banda'],
    variants: [v('en banco inclinado', 'Chest-Supported', 'post', ['Mancuernas']), UNILATERAL, PAUSE, SLOW],
    aliases: ['Pájaros', 'Deltoides posterior', 'Peck deck invertido'],
  },
  {
    es: 'Tirón a la cara', en: 'Face Pull', group: 'hombros',
    primary: ['deltoides-posterior'], secondary: ['trapecio', 'espalda-media'], pattern: 'tracción-horizontal',
    implementsList: ['Polea', 'Banda'],
    variants: [KNEELING, v('sentado', 'Seated', 'post'), PAUSE, v('con rotación externa', 'External-Rotation', 'post')],
    aliases: ['Face pull', 'Tirón facial'],
  },
  {
    es: 'Remo al mentón', en: 'Upright Row', group: 'hombros',
    primary: ['deltoides-lateral', 'trapecio'], secondary: ['biceps'], pattern: 'tracción-vertical',
    implementsList: ['Barra', 'Mancuernas', 'Polea con barra', 'Smith'],
    variants: [WIDE, PARTIAL],
    aliases: ['Remo vertical', 'Remo al cuello'],
  },
  {
    es: 'Encogimientos de hombros', en: 'Shrug', group: 'espalda',
    primary: ['trapecio'], secondary: ['antebrazo'], pattern: 'elevación-escapular',
    implementsList: ['Barra', 'Mancuernas', 'Smith', 'Máquina'],
    variants: [PAUSE, v('por detrás', 'Behind-the-Back', 'post', ['Barra', 'Smith'])],
    aliases: ['Encogimientos', 'Shrugs', 'Trapecios'],
  },
  {
    es: 'Curl de bíceps', en: 'Biceps Curl', group: 'bíceps',
    primary: ['biceps'], secondary: ['antebrazo'], pattern: 'flexión-de-codo',
    implementsList: ['Barra', 'Mancuernas', 'Polea', 'Polea con barra', 'Máquina', 'Banda'],
    variants: [STANDING, v('en banco Scott', 'Preacher', 'post'), v('en banco inclinado', 'Incline', 'post', ['Mancuernas']), v('concentrado', 'Concentration', 'post', ['Mancuernas']), ONE_ARM, SUPINATED, ECCENTRIC, PARTIAL],
    aliases: ['Curl', 'Bíceps', 'Curl de brazos'],
  },
  {
    es: 'Curl martillo', en: 'Hammer Curl', group: 'bíceps',
    primary: ['biceps', 'antebrazo'], secondary: [], pattern: 'flexión-de-codo',
    implementsList: ['Mancuernas', 'Polea', 'Banda'],
    variants: [v('cruzado', 'Cross-Body', 'post', ['Mancuernas']), ONE_ARM, v('sentado', 'Seated', 'post'), SLOW],
    aliases: ['Martillo', 'Curl neutro'],
  },
  {
    es: 'Extensión de tríceps', en: 'Triceps Extension', group: 'tríceps',
    primary: ['triceps'], secondary: [], pattern: 'extensión-de-codo',
    implementsList: ['Polea', 'Polea con barra', 'Mancuernas', 'Máquina', 'Banda'],
    variants: [v('con soga', 'Rope', 'post', ['Polea']), v('por encima de la cabeza', 'Overhead', 'post'), ONE_ARM, PRONATED, SUPINATED, KNEELING],
    aliases: ['Tríceps en polea', 'Empuje de tríceps', 'Pushdown'],
  },
  {
    es: 'Press francés', en: 'Skull Crusher', group: 'tríceps',
    primary: ['triceps'], secondary: [], pattern: 'extensión-de-codo',
    implementsList: ['Barra', 'Mancuernas', 'Polea con barra'],
    variants: [v('en banco inclinado', 'Incline', 'post'), v('en banco declinado', 'Decline', 'post'), NEUTRAL],
    aliases: ['Rompecráneos', 'Francés'],
  },
  {
    es: 'Fondos', en: 'Dip', group: 'tríceps',
    primary: ['triceps', 'pecho'], secondary: ['deltoides-anterior'], pattern: 'empuje-vertical',
    implementsList: ['Peso corporal', 'Máquina', 'Banda'], implicit: 'Peso corporal',
    variants: [v('en paralelas', 'Parallel-Bar', 'post'), v('en banco', 'Bench', 'post', ['Peso corporal']), v('con lastre', 'Weighted', 'post', ['Peso corporal']), ECCENTRIC],
    aliases: ['Paralelas', 'Dips'],
  },
  {
    es: 'Sentadilla', en: 'Squat', group: 'piernas',
    primary: ['cuadriceps', 'gluteos'], secondary: ['aductores', 'lumbares'], pattern: 'sentadilla',
    implementsList: ['Barra', 'Mancuernas', 'Smith', 'Peso corporal', 'Otro', 'Máquina'],
    variants: [v('búlgara', 'Bulgarian Split', 'pre'), v('frontal', 'Front', 'pre', ['Barra', 'Smith']), v('sumo', 'Sumo', 'pre'), v('goblet', 'Goblet', 'pre', ['Mancuernas', 'Otro']), v('con cuña en los talones', 'Heel-Elevated', 'post'), PAUSE, PARTIAL, SLOW],
    aliases: ['Sentadilla libre', 'Squat', 'Sentadillas'],
  },
  {
    es: 'Prensa de piernas', en: 'Leg Press', group: 'piernas',
    primary: ['cuadriceps', 'gluteos'], secondary: ['aductores', 'isquiotibiales'], pattern: 'sentadilla',
    implementsList: ['Máquina'], implicit: 'Máquina',
    variants: [v('a 45°', '45-Degree', 'post'), v('horizontal', 'Horizontal', 'post'), SINGLE_LEG, v('con pies altos', 'High-Foot', 'post'), v('con pies juntos', 'Narrow-Stance', 'post'), PAUSE, PARTIAL, SLOW],
    aliases: ['Prensa', 'Prensa 45'],
  },
  {
    es: 'Zancadas', en: 'Lunge', group: 'piernas',
    primary: ['cuadriceps', 'gluteos'], secondary: ['aductores', 'isquiotibiales'], pattern: 'zancada',
    implementsList: ['Mancuernas', 'Barra', 'Smith', 'Peso corporal', 'Otro'],
    variants: [v('hacia atrás', 'Reverse', 'post'), v('caminando', 'Walking', 'post'), v('laterales', 'Lateral', 'post'), v('con déficit', 'Deficit', 'post'), PAUSE],
    aliases: ['Estocadas', 'Lunges', 'Pasos'],
  },
  {
    es: 'Peso muerto', en: 'Deadlift', group: 'piernas',
    primary: ['isquiotibiales', 'gluteos'], secondary: ['lumbares', 'trapecio', 'antebrazo'], pattern: 'bisagra',
    implementsList: ['Barra', 'Mancuernas', 'Smith', 'Otro'],
    variants: [v('rumano', 'Romanian', 'pre'), v('sumo', 'Sumo', 'pre', ['Barra', 'Otro']), v('con piernas rígidas', 'Stiff-Leg', 'post'), SINGLE_LEG, v('con déficit', 'Deficit', 'post', ['Barra']), PAUSE],
    aliases: ['Despegue', 'Peso muerto convencional', 'Bisagra de cadera'],
  },
  {
    es: 'Curl femoral', en: 'Leg Curl', group: 'piernas',
    primary: ['isquiotibiales'], secondary: ['gemelos'], pattern: 'flexión-de-rodilla',
    implementsList: ['Máquina', 'Banda', 'Mancuernas', 'Polea'], implicit: 'Máquina',
    variants: [v('acostado', 'Lying', 'post'), v('sentado', 'Seated', 'post'), STANDING, SINGLE_LEG, ECCENTRIC, PAUSE],
    aliases: ['Femorales', 'Isquios', 'Camilla de femorales'],
  },
  {
    es: 'Extensión de cuádriceps', en: 'Leg Extension', group: 'piernas',
    primary: ['cuadriceps'], secondary: [], pattern: 'extensión-de-rodilla',
    implementsList: ['Máquina', 'Banda'], implicit: 'Máquina',
    variants: [SINGLE_LEG, PAUSE, PARTIAL, SLOW, ECCENTRIC],
    aliases: ['Sillón de cuádriceps', 'Extensiones', 'Sillón'],
  },
  {
    es: 'Empuje de cadera', en: 'Hip Thrust', group: 'piernas',
    primary: ['gluteos'], secondary: ['isquiotibiales', 'cuadriceps'], pattern: 'bisagra',
    implementsList: ['Barra', 'Máquina', 'Smith', 'Banda', 'Mancuernas'],
    variants: [SINGLE_LEG, PAUSE, v('desde el suelo', 'Floor', 'post'), PARTIAL],
    aliases: ['Hip thrust', 'Puente de glúteos', 'Elevación de cadera'],
  },
  {
    es: 'Abducción de cadera', en: 'Hip Abduction', group: 'piernas',
    primary: ['gluteos'], secondary: [], pattern: 'abducción-de-cadera',
    implementsList: ['Máquina', 'Polea', 'Banda'],
    variants: [v('sentado', 'Seated', 'post'), STANDING, v('inclinado hacia adelante', 'Leaning', 'post', ['Máquina']), PAUSE],
    aliases: ['Abductores', 'Apertura de piernas'],
  },
  {
    es: 'Aducción de cadera', en: 'Hip Adduction', group: 'piernas',
    primary: ['aductores'], secondary: [], pattern: 'aducción-de-cadera',
    implementsList: ['Máquina', 'Polea', 'Banda'],
    variants: [v('sentado', 'Seated', 'post'), STANDING, PAUSE],
    aliases: ['Aductores', 'Cierre de piernas'],
  },
  {
    es: 'Elevación de talones', en: 'Calf Raise', group: 'piernas',
    primary: ['gemelos'], secondary: [], pattern: 'flexión-plantar',
    implementsList: ['Máquina', 'Smith', 'Mancuernas', 'Peso corporal'],
    variants: [STANDING, v('sentado', 'Seated', 'post'), v('en prensa', 'Leg Press', 'post', ['Máquina']), SINGLE_LEG, PAUSE],
    aliases: ['Gemelos', 'Pantorrillas', 'Elevación de gemelos'],
  },
  {
    es: 'Crunch abdominal', en: 'Crunch', group: 'abdomen',
    primary: ['abdomen'], secondary: ['oblicuos'], pattern: 'flexión-de-tronco',
    implementsList: ['Peso corporal', 'Polea', 'Máquina', 'Banda'], implicit: 'Peso corporal',
    variants: [KNEELING, v('en banco declinado', 'Decline', 'post', ['Peso corporal']), v('con rotación', 'Twisting', 'post'), PAUSE],
    aliases: ['Abdominales', 'Encogimientos abdominales', 'Crunch'],
  },
  {
    es: 'Elevación de piernas', en: 'Leg Raise', group: 'abdomen',
    primary: ['abdomen'], secondary: ['oblicuos'], pattern: 'flexión-de-cadera',
    implementsList: ['Peso corporal', 'Máquina'], implicit: 'Peso corporal',
    variants: [v('colgado', 'Hanging', 'post'), v('acostado', 'Lying', 'post'), v('en paralelas', 'Captain\'s Chair', 'post'), v('con rodillas flexionadas', 'Bent-Knee', 'post')],
    aliases: ['Elevaciones de piernas', 'Abdominales inferiores'],
  },
  {
    es: 'Plancha', en: 'Plank', group: 'abdomen',
    primary: ['abdomen'], secondary: ['oblicuos', 'lumbares'], pattern: 'antiextensión',
    implementsList: ['Peso corporal', 'Banda'], implicit: 'Peso corporal',
    variants: [v('lateral', 'Side', 'post'), v('con apoyo de rodillas', 'Kneeling', 'post'), v('con lastre', 'Weighted', 'post', ['Peso corporal']), v('con toque de hombros', 'Shoulder-Tap', 'post')],
    aliases: ['Isométrico abdominal', 'Plank'],
  },
  {
    es: 'Antirrotación Pallof', en: 'Pallof Press', group: 'abdomen',
    primary: ['oblicuos'], secondary: ['abdomen'], pattern: 'antirrotación',
    implementsList: ['Polea', 'Banda'],
    variants: [KNEELING, STANDING, v('con paso lateral', 'Side-Step', 'post')],
    aliases: ['Pallof', 'Press Pallof'],
  },
  {
    es: 'Hiperextensiones', en: 'Back Extension', group: 'espalda',
    primary: ['lumbares'], secondary: ['gluteos', 'isquiotibiales'], pattern: 'bisagra',
    implementsList: ['Peso corporal', 'Máquina', 'Mancuernas'], implicit: 'Peso corporal',
    variants: [v('a 45°', '45-Degree', 'post'), v('con disco', 'Weighted', 'post', ['Peso corporal']), PAUSE],
    aliases: ['Lumbares', 'Extensiones lumbares', 'Banco romano'],
  },
  {
    es: 'Saltos de soga', en: 'Jump Rope', group: 'cardio',
    primary: ['gemelos'], secondary: ['deltoides-anterior', 'antebrazo'], pattern: 'cardio',
    implementsList: ['Otro'], implicit: 'Otro',
    variants: [v('a un pie', 'Single-Leg', 'post'), v('dobles', 'Double-Under', 'post'), v('cruzados', 'Crossover', 'post')],
    aliases: ['Soga', 'Salto a la cuerda'],
  },
  {
    es: 'Escaladores', en: 'Mountain Climber', group: 'cardio',
    primary: ['abdomen'], secondary: ['cuadriceps', 'deltoides-anterior'], pattern: 'cardio',
    implementsList: ['Peso corporal'], implicit: 'Peso corporal',
    variants: [v('cruzados', 'Cross-Body', 'post'), v('lentos', 'Slow', 'post')],
    aliases: ['Mountain climbers', 'Trepadores'],
  },
];

type Candidate = { name: string; nameEn: string; movement: Movement; implement: Implement; variant: Variant | null };

function implementPhrase(movement: Movement, implement: Implement, variant: Variant | null): string {
  if (implement === movement.implicit) return '';
  if (implement === 'Mancuernas' && variant === ONE_ARM) return 'con mancuerna';
  return IMPLEMENT_ES[implement];
}

function buildCandidates(): Candidate[] {
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  for (const movement of MOVEMENTS) {
    for (const implement of movement.implementsList) {
      const variants: (Variant | null)[] = [null, ...movement.variants.filter((item) => !item.only || item.only.includes(implement))];
      for (const variant of variants) {
        const name = [
          movement.es,
          variant?.at === 'pre' ? variant.es : '',
          implementPhrase(movement, implement, variant),
          variant?.at === 'post' ? variant.es : '',
        ].filter(Boolean).join(' ');
        if (seen.has(name)) continue;
        seen.add(name);
        const nameEn = [
          implement === movement.implicit ? '' : IMPLEMENT_EN[implement],
          variant?.en ?? '',
          movement.en,
        ].filter(Boolean).join(' ');
        candidates.push({ name, nameEn, movement, implement, variant });
      }
    }
  }
  return candidates;
}

/** Built once: the combination table never changes; only the seeded order does. */
const CANDIDATES: readonly Candidate[] = buildCandidates();

/** Number of distinct generated names before «(variante N)» suffixes are needed. */
export const SYNTHETIC_DISTINCT_NAMES = CANDIDATES.length;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function pickAliases(candidate: Candidate, random: () => number): string[] {
  const count = Math.floor(random() * 4);
  const stems = shuffled(candidate.movement.aliases, random).slice(0, count);
  const implement = candidate.implement === candidate.movement.implicit ? '' : IMPLEMENT_ALIAS[candidate.implement];
  const aliases = stems.map((stem, index) => (index === 0 && implement ? `${stem} ${implement}` : stem));
  return [...new Set(aliases)].filter((alias) => alias !== candidate.name);
}

/**
 * Deterministic synthetic catalog: same `count` and `seed` give the same list. Names are unique
 * within one list; when `count` >= 2 exactly the last entry is `retired`.
 */
export function syntheticCatalog(count: number, seed = 1): CatalogEntry[] {
  const total = Math.max(0, Math.floor(count));
  const random = mulberry32(seed);
  const order = shuffled(CANDIDATES, random);
  const names = new Set<string>();
  const entries: CatalogEntry[] = [];
  for (let index = 0; index < total; index += 1) {
    const round = Math.floor(index / order.length);
    const candidate = order[index % order.length];
    let name = round === 0 ? candidate.name : `${candidate.name} (variante ${index + 1})`;
    if (names.has(name)) name = `${candidate.name} (variante ${index + 1})`;
    names.add(name);
    const { movement } = candidate;
    const dropSecondary = movement.secondary.length > 0 && random() < 0.3 ? 1 : 0;
    entries.push({
      ref: `synthetic:${index + 1}`,
      source: 'synthetic',
      status: total >= 2 && index === total - 1 ? 'retired' : 'active',
      nameEs: name,
      aliases: pickAliases(candidate, random),
      nameEn: random() < 0.1 ? null : candidate.nameEn,
      primary: movement.primary.slice(0, 2),
      secondary: movement.secondary.slice(0, Math.min(3, movement.secondary.length - dropSecondary)),
      implement: candidate.implement,
      muscleGroup: movement.group,
      pattern: movement.pattern,
      images: { start: null, end: null, single: null },
    });
  }
  return entries;
}
