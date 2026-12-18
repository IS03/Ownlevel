import { describe, expect, it } from '@jest/globals';
import { parseMobileTrainingExercisesResponse } from '@/api/exercises';
import { EXERCISE_IMPLEMENT_OPTIONS } from '@/training/exercise-library-model';
import { SYNTHETIC_DISTINCT_NAMES, SYNTHETIC_SIZES, syntheticCatalog } from './catalog-synthetic';
import {
  FIXTURE_CASES, PERSONAL_FIXTURES, PERSONAL_HISTORY_COUNTS, PERSONAL_ROUTINES, SUBSTITUTION_IDS, substitutionSession,
} from './personal-fixtures';

const ACCENTED = /[áéíóúñ]/i;

describe('syntheticCatalog', () => {
  it('is deterministic for the same seed and changes with another seed', () => {
    expect(syntheticCatalog(150, 7)).toEqual(syntheticCatalog(150, 7));
    expect(syntheticCatalog(150, 7).map((entry) => entry.nameEs)).not.toEqual(syntheticCatalog(150, 8).map((entry) => entry.nameEs));
  });

  it.each(SYNTHETIC_SIZES)('produces %i entries with unique names and refs and exactly one retired', (size) => {
    const entries = syntheticCatalog(size);
    expect(entries).toHaveLength(size);
    expect(new Set(entries.map((entry) => entry.nameEs)).size).toBe(size);
    expect(new Set(entries.map((entry) => entry.ref)).size).toBe(size);
    expect(entries.filter((entry) => entry.status === 'retired')).toHaveLength(1);
    expect(entries.at(-1)?.status).toBe('retired');
    expect(entries.filter((entry) => entry.status === 'active')).toHaveLength(size - 1);
  });

  it('keeps names unique past the number of distinct combinations', () => {
    const entries = syntheticCatalog(SYNTHETIC_DISTINCT_NAMES + 25, 3);
    expect(new Set(entries.map((entry) => entry.nameEs)).size).toBe(entries.length);
  });

  it('never carries images and keeps every field in range', () => {
    for (const entry of syntheticCatalog(708)) {
      expect(entry.images).toEqual({ start: null, end: null, single: null });
      expect(entry.source).toBe('synthetic');
      expect(entry.ref).toMatch(/^synthetic:\d+$/);
      expect(entry.primary.length).toBeGreaterThanOrEqual(1);
      expect(entry.primary.length).toBeLessThanOrEqual(2);
      expect(entry.secondary.length).toBeLessThanOrEqual(3);
      expect(entry.aliases.length).toBeLessThanOrEqual(3);
      expect(EXERCISE_IMPLEMENT_OPTIONS).toContain(entry.implement);
    }
  });

  it('exercises accent-insensitive search with many accented names', () => {
    const entries = syntheticCatalog(150);
    expect(entries.filter((entry) => ACCENTED.test(entry.nameEs)).length).toBeGreaterThan(30);
  });

  it('handles tiny sizes', () => {
    expect(syntheticCatalog(0)).toEqual([]);
    expect(syntheticCatalog(1)[0].status).toBe('active');
  });
});

describe('personal fixtures', () => {
  it('parse with the real exercises parser', () => {
    const parsed = parseMobileTrainingExercisesResponse({
      catalog: { status: 'ok', data: { exercises: PERSONAL_FIXTURES, routines: PERSONAL_ROUTINES } },
    });
    expect(parsed?.catalog.status).toBe('ok');
  });

  it('has homonyms that share a name but not an id', () => {
    const homonyms = PERSONAL_FIXTURES.filter((item) => item.name === 'Press de banca');
    expect(homonyms).toHaveLength(2);
    expect(homonyms[0].id).not.toBe(homonyms[1].id);
    expect(new Set(PERSONAL_FIXTURES.map((item) => item.id)).size).toBe(PERSONAL_FIXTURES.length);
  });

  it('covers archived, no group, plates, time and never-used cases', () => {
    expect(PERSONAL_FIXTURES.some((item) => !item.isActive)).toBe(true);
    expect(PERSONAL_FIXTURES.some((item) => item.muscleGroup === null)).toBe(true);
    expect(PERSONAL_FIXTURES.some((item) => item.weightMode === 'Lingotes (no kg)')).toBe(true);
    expect(PERSONAL_FIXTURES.some((item) => item.weightMode === 'Tiempo (segundos)')).toBe(true);
    const neverUsed = PERSONAL_FIXTURES.filter((item) => item.routineIds.length === 0 && PERSONAL_HISTORY_COUNTS[item.id] === 0);
    expect(neverUsed).toHaveLength(1);
    expect(PERSONAL_FIXTURES.every((item) => item.id in PERSONAL_HISTORY_COUNTS)).toBe(true);
    const routineIds = new Set(PERSONAL_ROUTINES.map((routine) => routine.id));
    expect(PERSONAL_FIXTURES.flatMap((item) => item.routineIds).every((id) => routineIds.has(id))).toBe(true);
  });

  it('documents every §12 case once', () => {
    expect(new Set(FIXTURE_CASES.map((item) => item.id)).size).toBe(FIXTURE_CASES.length);
  });
});

describe('substitutionSession', () => {
  it('keeps payload.isCompleted equal to any completed set', () => {
    const detail = substitutionSession();
    for (const exercise of detail.exercises) {
      expect(exercise.payload.isCompleted).toBe(exercise.payload.sets.some((item) => item.isCompleted));
    }
  });

  it('has A partially done and B untouched, with the exported ids', () => {
    const detail = substitutionSession();
    expect(detail.session.id).toBe(SUBSTITUTION_IDS.sessionId);
    expect(detail.session.status).toBe('in_progress');
    const [a, b] = detail.exercises;
    expect([a.id, a.exerciseId]).toEqual([SUBSTITUTION_IDS.exerciseA.sessionExerciseId, SUBSTITUTION_IDS.exerciseA.exerciseId]);
    expect([b.id, b.exerciseId]).toEqual([SUBSTITUTION_IDS.exerciseB.sessionExerciseId, SUBSTITUTION_IDS.exerciseB.exerciseId]);
    expect(a.payload.sets.map((item) => item.isCompleted)).toEqual([true, false]);
    expect(b.payload.sets.some((item) => item.isCompleted)).toBe(false);
  });
});
