/**
 * F4 spike: in-memory state for the simulator harness. Nothing here talks to the API or Supabase:
 * personal exercises are fixtures, «create» and «add to session» are simulated and only show the
 * payload the existing contracts would receive.
 */
import { useSyncExternalStore } from 'react';
import localCatalog from 'ownlevel-catalog-local';
import type { MobileTrainingExercise } from '@/api/exercises';
import type { SessionDetailDto } from '@/api/active-session';
import type { CatalogEntry, LocalCatalogModule } from './catalog-types';
import { adaptLocalCatalog } from './repdb-curation';
import { buildCatalogIndex, type CatalogIndex } from './catalog-search';
import { syntheticCatalog } from './catalog-synthetic';
import { PERSONAL_FIXTURES, substitutionSession } from './personal-fixtures';
import type { CatalogLinks } from './catalog-identity';

export type DatasetKey = 'real' | '150' | '708';
export const DATASETS: readonly { key: DatasetKey; label: string }[] = [
  { key: 'real', label: 'Muestra real' },
  { key: '150', label: '150 entradas' },
  { key: '708', label: '708 entradas' },
];

const local = adaptLocalCatalog(localCatalog as LocalCatalogModule);
export const LOCAL_INFO = { sourceCommit: (localCatalog as LocalCatalogModule).sourceCommit, imageBytes: (localCatalog as LocalCatalogModule).imageBytes,
  realCount: local.entries.length, unknownMuscles: local.unknownMuscles };

export type Dataset = { key: DatasetKey; entries: CatalogEntry[]; index: CatalogIndex; byRef: Map<string, CatalogEntry>; buildMs: number };
const datasets = new Map<DatasetKey, Dataset>();

/** Real entries first, then synthetic ones up to the size (they carry no images: «sin imagen» case). */
function entriesFor(key: DatasetKey): CatalogEntry[] {
  if (key === 'real') return [...local.entries, ...syntheticCatalog(2, 7)];
  const size = Number(key);
  return [...local.entries, ...syntheticCatalog(Math.max(size - local.entries.length, 2))];
}

/** Built once per dataset and kept: the warm path never rebuilds the index. */
export function getDataset(key: DatasetKey): Dataset {
  const cached = datasets.get(key);
  if (cached) return cached;
  const entries = entriesFor(key);
  const started = performance.now();
  const index = buildCatalogIndex(entries);
  const buildMs = performance.now() - started;
  const dataset = { key, entries, index, byRef: new Map(entries.map((entry) => [entry.ref, entry])), buildMs };
  datasets.set(key, dataset);
  return dataset;
}

export function isDatasetBuilt(key: DatasetKey) { return datasets.has(key); }
/** Baseline screens have no cache: «frío» is only their first open in this app run. */
export const baselineOpened = new Set<DatasetKey>();

/** Open-time probe: the row that navigates stamps t0, the list reports its first laid-out row. */
let openStartedAt: { label: string; at: number } | null = null;
export const openTimes: { label: string; ms: number; cold: boolean }[] = [];
export function markOpen(label: string) { openStartedAt = { label, at: performance.now() }; }
export function reportOpened(label: string, cold: boolean) {
  if (!openStartedAt || openStartedAt.label !== label) return;
  const ms = performance.now() - openStartedAt.at;
  openStartedAt = null;
  openTimes.push({ label, ms, cold });
  console.log(`[spike-open] ${label} ${cold ? 'frío' : 'caliente'} ${ms.toFixed(1)} ms`);
}

type State = { personals: MobileTrainingExercise[]; links: CatalogLinks; session: SessionDetailDto; log: string[] };
let state: State = { personals: PERSONAL_FIXTURES.map((personal) => ({ ...personal })), links: {}, session: substitutionSession(), log: [] };
const listeners = new Set<() => void>();
export function updateSpike(update: (previous: State) => State) { state = update(state); listeners.forEach((listener) => listener()); }
export function useSpikeState(): State {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => state);
}
export const INITIAL_PERSONALS: readonly MobileTrainingExercise[] = PERSONAL_FIXTURES;
