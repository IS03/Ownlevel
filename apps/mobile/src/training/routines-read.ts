import { fetchMobileTrainingRoutines } from '@/api';
import type { MobileApiClient } from '@/api/client';

/** The retained reading of Rutinas, shared with Archivadas and Rotación (`useCachedRead`, family `training`, key `routines`). */
export const loadRoutines = (client: MobileApiClient, signal: AbortSignal) => fetchMobileTrainingRoutines(client, signal);
