/**
 * F4 spike baseline: the same catalog entries shaped as personal exercises, so the CURRENT library model
 * (filterExercises + groupExercises) can be measured on the same sizes and keystrokes.
 */
import type { MobileTrainingExercise } from '@/api/exercises';
import { DEFAULT_EXERCISE_LIBRARY_FILTERS, filterExercises, groupExercises } from '@/training/exercise-library-model';
import type { CatalogEntry } from './catalog-types';
import { searchCatalog, type CatalogIndex } from './catalog-search';

export function asPersonals(entries: readonly CatalogEntry[]): MobileTrainingExercise[] {
  return entries.map((entry) => ({
    id: entry.ref, name: entry.nameEs, muscleGroup: entry.muscleGroup, muscleGroupLabel: null, implement: entry.implement,
    weightMode: null, suggestedSets: null, suggestedReps: null, suggestedWeight: null, suggestedRir: null,
    suggestedRestMinSeconds: null, suggestedRestMaxSeconds: null, notes: null, isActive: entry.status === 'active',
    routineIds: [], updatedAt: '2026-12-17T00:00:00.000Z',
  }));
}

/** What the current screen computes on every keystroke. */
export function baselineSearch(personals: readonly MobileTrainingExercise[], query: string) {
  return groupExercises(filterExercises(personals, query, DEFAULT_EXERCISE_LIBRARY_FILTERS));
}

export const BENCH_QUERIES = ['press banca', 'jalon', 'mancuernas', 'triceps polea', 'sentadilla', 'vuelos'];

/** Every prefix of every query, as typed one key at a time. */
export function keystrokes(queries = BENCH_QUERIES): string[] {
  return queries.flatMap((query) => Array.from({ length: query.length }, (_, index) => query.slice(0, index + 1)));
}

export type Stats = { n: number; p50: number; p95: number; max: number };
export function stats(samples: number[]): Stats {
  const sorted = [...samples].sort((left, right) => left - right);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  return { n: sorted.length, p50: at(0.5), p95: at(0.95), max: sorted[sorted.length - 1] ?? 0 };
}

export function timeKeystrokes(run: (query: string) => unknown, rounds = 5): Stats {
  const samples: number[] = [];
  const typed = keystrokes();
  for (let round = 0; round < rounds; round++) {
    for (const query of typed) {
      const started = performance.now();
      run(query);
      samples.push(performance.now() - started);
    }
  }
  return stats(samples);
}

export function timeSpikeSearch(index: CatalogIndex, rounds = 5) {
  return timeKeystrokes((query) => searchCatalog(index, query), rounds);
}
