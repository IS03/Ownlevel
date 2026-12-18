/**
 * F4 spike: §12 personal-exercise fixtures (exercise-library spec, «Fixtures mínimos»), typed with
 * the real app types. Plain fictitious data with fixed UUIDs; never real user data.
 */
import type { SessionDetailDto, SessionExerciseDto, SessionSetDto } from '@/api/active-session';
import type { MobileTrainingExercise, MobileTrainingExerciseRoutine } from '@/api/exercises';

const UPDATED_AT = '2026-12-01T10:00:00.000000+00:00';

export const PERSONAL_ROUTINE_IDS = {
  torsoA: 'b1000000-0000-4000-8000-000000000001',
  torsoB: 'b1000000-0000-4000-8000-000000000002',
} as const;

export const PERSONAL_ROUTINES: MobileTrainingExerciseRoutine[] = [
  { id: PERSONAL_ROUTINE_IDS.torsoA, name: 'Torso A', color: null },
  { id: PERSONAL_ROUTINE_IDS.torsoB, name: 'Torso B', color: null },
];

export const PERSONAL_IDS = {
  benchBarbell: 'a1000000-0000-4000-8000-000000000001',
  benchDumbbell: 'a1000000-0000-4000-8000-000000000002',
  dumbbellCurl: 'a1000000-0000-4000-8000-000000000003',
  archivedPulldown: 'a1000000-0000-4000-8000-000000000004',
  plateRow: 'a1000000-0000-4000-8000-000000000005',
  plank: 'a1000000-0000-4000-8000-000000000006',
  noGroup: 'a1000000-0000-4000-8000-000000000007',
  neverUsed: 'a1000000-0000-4000-8000-000000000008',
} as const;

function personal(
  fields: Pick<MobileTrainingExercise, 'id' | 'name' | 'muscleGroup' | 'implement' | 'weightMode' | 'routineIds'> &
    Partial<MobileTrainingExercise>,
): MobileTrainingExercise {
  return {
    muscleGroupLabel: null,
    suggestedSets: 3,
    suggestedReps: 10,
    suggestedWeight: null,
    suggestedRir: 2,
    suggestedRestMinSeconds: 90,
    suggestedRestMaxSeconds: 120,
    notes: null,
    isActive: true,
    updatedAt: UPDATED_AT,
    ...fields,
  };
}

export const PERSONAL_FIXTURES: MobileTrainingExercise[] = [
  // Homonyms: same name, different id, implement and weight mode.
  personal({
    id: PERSONAL_IDS.benchBarbell, name: 'Press de banca', muscleGroup: 'pecho', implement: 'Barra',
    weightMode: 'Peso total', suggestedWeight: 65, routineIds: [PERSONAL_ROUTINE_IDS.torsoA, PERSONAL_ROUTINE_IDS.torsoB],
  }),
  personal({
    id: PERSONAL_IDS.benchDumbbell, name: 'Press de banca', muscleGroup: 'pecho', implement: 'Mancuernas',
    weightMode: 'Por mancuerna', suggestedWeight: 24, routineIds: [PERSONAL_ROUTINE_IDS.torsoB],
  }),
  personal({
    id: PERSONAL_IDS.dumbbellCurl, name: 'Curl con mancuernas', muscleGroup: 'bíceps', implement: 'Mancuernas',
    weightMode: 'Por mancuerna', suggestedWeight: 12, suggestedReps: 12, routineIds: [PERSONAL_ROUTINE_IDS.torsoA],
  }),
  personal({
    id: PERSONAL_IDS.archivedPulldown, name: 'Jalón al pecho viejo', muscleGroup: 'espalda', implement: 'Polea',
    weightMode: 'Peso total', suggestedWeight: 50, isActive: false, routineIds: [],
  }),
  personal({
    id: PERSONAL_IDS.plateRow, name: 'Remo sentado en máquina', muscleGroup: 'espalda', implement: 'Máquina',
    weightMode: 'Lingotes (no kg)', suggestedWeight: 7, routineIds: [PERSONAL_ROUTINE_IDS.torsoB],
  }),
  personal({
    id: PERSONAL_IDS.plank, name: 'Plancha', muscleGroup: 'abdomen', implement: 'Peso corporal',
    weightMode: 'Tiempo (segundos)', suggestedReps: null, suggestedRir: null, suggestedRestMinSeconds: 60,
    suggestedRestMaxSeconds: 60, routineIds: [PERSONAL_ROUTINE_IDS.torsoA],
  }),
  personal({
    id: PERSONAL_IDS.noGroup, name: 'Movilidad de cadera', muscleGroup: null, implement: 'Otro',
    weightMode: null, suggestedSets: 2, suggestedReps: 8, suggestedRir: null, suggestedRestMinSeconds: null,
    suggestedRestMaxSeconds: null, routineIds: [],
  }),
  personal({
    id: PERSONAL_IDS.neverUsed, name: 'Sentadilla búlgara', muscleGroup: 'piernas', implement: 'Mancuernas',
    weightMode: 'Por mancuerna', routineIds: [],
  }),
];

/** Completed sessions per personal exercise; 0 = history without data. */
export const PERSONAL_HISTORY_COUNTS: Record<string, number> = {
  [PERSONAL_IDS.benchBarbell]: 12,
  [PERSONAL_IDS.benchDumbbell]: 4,
  [PERSONAL_IDS.dumbbellCurl]: 9,
  [PERSONAL_IDS.archivedPulldown]: 7,
  [PERSONAL_IDS.plateRow]: 3,
  [PERSONAL_IDS.plank]: 5,
  [PERSONAL_IDS.noGroup]: 2,
  [PERSONAL_IDS.neverUsed]: 0,
};

export const SUBSTITUTION_IDS = {
  sessionId: 'c1000000-0000-4000-8000-000000000001',
  exerciseA: { sessionExerciseId: 'd1000000-0000-4000-8000-000000000001', exerciseId: PERSONAL_IDS.benchBarbell },
  exerciseB: { sessionExerciseId: 'd1000000-0000-4000-8000-000000000002', exerciseId: PERSONAL_IDS.dumbbellCurl },
} as const;

const SESSION_VERSION = '2026-12-17T18:30:00.123456+00:00';

function set(setNumber: number, weight: number, reps: number, isCompleted: boolean): SessionSetDto {
  return {
    setNumber, targetReps: reps, targetWeightKg: weight, targetRir: 2,
    actualReps: isCompleted ? reps : null, actualWeightKg: isCompleted ? weight : null,
    isCompleted, notes: null, setKind: 'work',
  };
}

function sessionExercise(
  ids: { sessionExerciseId: string; exerciseId: string },
  order: number,
  sets: SessionSetDto[],
): SessionExerciseDto {
  const source = PERSONAL_FIXTURES.find((item) => item.id === ids.exerciseId);
  if (!source) throw new Error(`Missing personal fixture ${ids.exerciseId}`);
  return {
    id: ids.sessionExerciseId,
    exerciseId: ids.exerciseId,
    routineExerciseId: null,
    order,
    nameSnapshot: source.name,
    muscleGroupSnapshot: source.muscleGroup,
    muscleGroupLabelSnapshot: source.muscleGroupLabel,
    implementSnapshot: source.implement,
    weightModeSnapshot: source.weightMode,
    restMinSecondsSnapshot: source.suggestedRestMinSeconds,
    restMaxSecondsSnapshot: source.suggestedRestMaxSeconds,
    nextAdjustmentSnapshot: 'maintain',
    nextAdjustmentNoteSnapshot: null,
    updatedAt: SESSION_VERSION,
    payload: {
      isCompleted: sets.some((item) => item.isCompleted),
      decision: 'maintain',
      decisionNote: '',
      applyToRoutine: false,
      notes: '',
      sets,
    },
  };
}

/**
 * In-progress free session for the substitution cases: A has set 1 done and set 2 pending (partial
 * substitution); B has nothing done and is also a possible destination already in the session.
 */
export function substitutionSession(): SessionDetailDto {
  const { sessionId, exerciseA, exerciseB } = SUBSTITUTION_IDS;
  return {
    session: {
      id: sessionId,
      routineId: null,
      routineNameSnapshot: null,
      name: 'Sesión libre',
      status: 'in_progress',
      logDate: '2026-12-17',
      startedAt: '2026-12-17T18:00:00.000000+00:00',
      endedAt: null,
      updatedAt: SESSION_VERSION,
      routineColor: null,
      metadata: {
        energyLevel: null, performanceLevel: null, painLevel: null, painNote: null, treadmillMinutes: null,
        treadmillDistanceKm: null, treadmillSpeedKmh: null, treadmillInclinePercent: null, notes: null,
      },
    },
    exercises: [
      sessionExercise(exerciseA, 1, [set(1, 65, 10, true), set(2, 65, 10, false)]),
      sessionExercise(exerciseB, 2, [set(1, 12, 12, false), set(2, 12, 12, false)]),
    ],
    quickHistory: { status: 'ok', data: { [exerciseA.exerciseId]: [], [exerciseB.exerciseId]: [] } },
    loadPatterns: { status: 'unavailable' },
  };
}

/** §12 «Fixtures mínimos» and where each one is covered. */
export const FIXTURE_CASES: readonly { id: string; description: string }[] = [
  { id: 'homonimos', description: 'Dos personales «Press de banca» con distinto id, implemento y modo (barra/peso total y mancuernas/por mancuerna).' },
  { id: 'varios-vinculos', description: 'Varios personales vinculados a una misma referencia: los homónimos sirven de base; el vínculo no está modelado en estos fixtures.' },
  { id: 'archivado', description: 'Ejercicio personal archivado («Jalón al pecho viejo», isActive false, sin rutinas).' },
  { id: 'referencia-retirada', description: 'Referencia de catálogo retirada: la última entrada del catálogo sintético tiene status retired.' },
  { id: 'nombres-acentos', description: 'Nombres ES con acentos y ñ y nombre EN buscable en el catálogo sintético; personales con acento («Jalón al pecho viejo», «Remo sentado en máquina», «Sentadilla búlgara»).' },
  { id: 'modos-de-peso', description: 'Modos kg (peso total), por mancuerna, lingotes (no kg) y tiempo en segundos («Plancha»).' },
  { id: 'sin-grupo', description: 'Ejercicio personal sin grupo muscular («Movilidad de cadera»).' },
  { id: 'sin-imagen', description: 'Falta de imagen/técnica: ninguna entrada sintética trae imágenes.' },
  { id: 'cache-fria-obsoleta', description: 'Caché fría u obsoleta: fuera de estos fixtures, se prueba en la medición del spike.' },
  { id: 'historial-vacio', description: 'Historial sin datos: «Sentadilla búlgara» sin rutinas y con 0 sesiones completadas.' },
  { id: 'sustitucion-parcial', description: 'Sustitución parcial: en la sesión, el ejercicio A tiene la serie 1 hecha y la 2 pendiente.' },
  { id: 'destino-incluido', description: 'Destino ya incluido: el ejercicio B (curl) ya está en la sesión, sin series hechas.' },
  { id: 'conflicto-rutina', description: 'Conflicto de rutina: cubierto por los tests existentes de rutinas.' },
  { id: 'respuesta-perdida', description: 'Respuesta perdida: cubierto por los tests existentes de rutinas.' },
  { id: 'logout-durante-lectura', description: 'Logout durante media o lectura: fuera de estos fixtures.' },
];
