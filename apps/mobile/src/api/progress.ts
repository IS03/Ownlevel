import type { MobileApiReadResult } from './results';
import type { MobileApiClient } from './client';
import { parseProgressExplore, type ExploreBreakdown, type ExploreDays } from '../../../../src/lib/mobile-api/progress-explore-contract';
import {
  parseProgressNutritionTiming, parseProgressHabitWeek, parseProgressBody, parseProgressMetrics, parseProgressOverview, parseProgressTraining, parseProgressTrainingExercise, parseProgressTrainingRecords, progressQueryKey, progressQueryString,
  type ProgressPeriod, type ProgressQuery,
} from '../../../../src/lib/mobile-api/progress-contract';

export * from '../../../../src/lib/mobile-api/progress-contract';
export * from '../../../../src/lib/mobile-api/progress-explore-contract';
const BASE = '/api/mobile/v1/progress';
/** An explicit comparison range B (server EXPAND). Without it the server keeps its previous equivalent window. */
export type ProgressCompareRange = { start: string; end: string } | null;
const qs = (query: ProgressQuery, compare: ProgressCompareRange = null) =>
  `${progressQueryString(query)}${compare ? `&compareFrom=${compare.start}&compareTo=${compare.end}` : ''}`;
export const progressRequestKey = (query: ProgressQuery, compare: ProgressCompareRange = null) =>
  `${progressQueryKey(query)}${compare ? `|vs:${compare.start}:${compare.end}` : ''}`;
/** A response belongs to the requested period and reference (a late response for another one is invalid, never shown). */
const samePeriod = (period: ProgressPeriod, query: ProgressQuery, compare: ProgressCompareRange = null) =>
  period.preset === query.period && (query.period !== 'custom' || period.start === query.from)
  && (!compare || (period.previousStart === compare.start && period.previousEnd === compare.end));
export { qs as progressQueryParams, samePeriod as progressResponseMatches };
/** Rollback compatibility is read-only and only follows a validation rejection, never an auth/network failure. */
async function performanceVersion<T>(read: (version: 1 | 2) => Promise<MobileApiReadResult<T>>, signal?: AbortSignal) {
  const result = await read(2);
  return result.status === 'unavailable' && result.meta.httpStatus === 400 && !signal?.aborted ? read(1) : result;
}
export const fetchProgressOverview = (client: MobileApiClient, query: ProgressQuery, signal?: AbortSignal, compare: ProgressCompareRange = null, background = false) =>
  performanceVersion(version => client.read({ path: `${BASE}?${qs(query, compare)}&spark=1&inPeriod=${version}`, signal, ...(background ? { background } : {}), parse: (raw: unknown) => {
    const data = parseProgressOverview(raw); return data && samePeriod(data.period, query, compare) ? data : undefined;
  } }), signal);
export const fetchProgressBody = (client: MobileApiClient, query: ProgressQuery, signal?: AbortSignal, compare: ProgressCompareRange = null) =>
  client.read({ path: `${BASE}/body?${qs(query, compare)}`, signal, parse: (raw: unknown) => {
    const data = parseProgressBody(raw); return data && samePeriod(data.period, query, compare) ? data : undefined;
  } });
export const fetchProgressMetrics = (client: MobileApiClient, query: ProgressQuery, metricId: string | null, signal?: AbortSignal, compare: ProgressCompareRange = null, background = false) =>
  client.read({ path: `${BASE}/metrics?${qs(query, compare)}${metricId ? `&metric=${encodeURIComponent(metricId)}` : ''}`, signal, ...(background ? { background } : {}), parse: (raw: unknown) => {
    const data = parseProgressMetrics(raw);
    if (!data || !samePeriod(data.period, query, compare)) return undefined;
    // A different metric is only valid when the requested one no longer exists.
    if (metricId && data.metric && data.metric.id !== metricId && data.definitions.some(d => d.id === metricId)) return undefined;
    return data;
  } });
export const fetchProgressTraining = async (client: MobileApiClient, query: ProgressQuery, signal?: AbortSignal, compare: ProgressCompareRange = null) => {
  const read = (version: 1 | 2, times: boolean) => client.read({ path: `${BASE}/training?${qs(query, compare)}&inPeriod=${version}&story=2${times ? '&times=1' : ''}`, signal, parse: (raw: unknown) => {
    const data = parseProgressTraining(raw); return data && samePeriod(data.period, query, compare) ? data : undefined;
  } });
  const result = await read(2, true);
  // Server-first rollout: only a parameter rejection falls back, never a failed network/auth read.
  return result.status === 'unavailable' && result.meta.httpStatus === 400 && !signal?.aborted ? performanceVersion(version => read(version, false), signal) : result;
};
/** Home's records card: the records, exercise performance and comparable count of `/training`, without the rest. */
export const fetchProgressTrainingRecords = (client: MobileApiClient, query: ProgressQuery, signal?: AbortSignal) =>
  client.read({ path: `${BASE}/training/records?${qs(query)}`, signal, parse: (raw: unknown) => {
    const data = parseProgressTrainingRecords(raw); return data && samePeriod(data.period, query) ? data : undefined;
  } });
export const fetchProgressTrainingExercise = (client: MobileApiClient, query: ProgressQuery, exerciseId: string, signal?: AbortSignal, compare: ProgressCompareRange = null) =>
  client.read({ path: `${BASE}/training/exercises/${encodeURIComponent(exerciseId)}?${qs(query, compare)}&charts=1`, signal, parse: (raw: unknown) => {
    const data = parseProgressTrainingExercise(raw);
    return data && samePeriod(data.period, query, compare) && data.exercise.id === exerciseId.toLowerCase() ? data : undefined;
  } });

/**
 * A response from a different calendar week never replaces Home's requested week. Monday to today, today included with
 * what it already has (`includeToday=1`): an answer without it is not this read.
 */
export const fetchProgressHabitWeek = (client: MobileApiClient, weekStart: string, signal?: AbortSignal) =>
  client.read({ path: `${BASE}/habits?includeToday=1`, signal, parse: (raw: unknown) => {
    const data = parseProgressHabitWeek(raw);
    return data?.weekStart === weekStart && data.includesToday ? data : undefined;
  } });

/** The whole week before today's. A server without `week=previous` refuses it (400): unavailable, never the current week. */
export const fetchProgressPreviousHabitWeek = (client: MobileApiClient, weekStart: string, signal?: AbortSignal) =>
  client.read({ path: `${BASE}/habits?week=previous`, signal, parse: (raw: unknown) => {
    const data = parseProgressHabitWeek(raw);
    return data?.weekStart === weekStart && data.week === 'previous' ? data : undefined;
  } });

export const fetchProgressNutritionTiming = (client: MobileApiClient, query: ProgressQuery, signal?: AbortSignal, compare: ProgressCompareRange = null) =>
  client.read({ path: `${BASE}/nutrition/timing?${qs(query, compare)}&missing=1`, signal, parse: (raw: unknown) => {
    const data = parseProgressNutritionTiming(raw);
    return data && samePeriod(data.period, query, compare) && (compare ? data.reference !== null : data.reference === null) ? data : undefined;
  } });

/** Explorar (stage 2): measure × optional breakdown × optional day filter, inside the shared period. */
export type ExploreRequest = { measure: string; breakdown: ExploreBreakdown | null; days: ExploreDays | null; series: boolean };
export const exploreRequestKey = (r: ExploreRequest) => `${r.measure}|${r.breakdown ?? ''}|${r.days ?? ''}|${r.series ? 's' : ''}`;
export const fetchProgressExplore = (client: MobileApiClient, query: ProgressQuery, request: ExploreRequest, signal?: AbortSignal, compare: ProgressCompareRange = null) =>
  client.read({ path: `${BASE}/explore?${qs(query, compare)}&measure=${encodeURIComponent(request.measure)}${request.breakdown ? `&breakdown=${request.breakdown}` : ''}${request.days ? `&days=${request.days}` : ''}${request.series ? '&series=1' : ''}&missing=1`,
    signal, parse: (raw: unknown) => {
      const data = parseProgressExplore(raw);
      // A response for another measure, breakdown or period is invalid, never shown.
      return data && samePeriod(data.period, query, compare) && data.measure.key === request.measure && data.breakdown === request.breakdown
        && data.days === request.days && data.series === request.series && (data.reference !== null) === !!compare ? data : undefined;
    } });

/** Same bounded overview read; opt-in exact dates and nutrient denominators, no extra sources. */
export const fetchProgressPanorama=async(client:MobileApiClient,query:ProgressQuery,signal?:AbortSignal,background=false)=>{
 const result=await client.read({path:`${BASE}?${qs(query)}&spark=1&inPeriod=2&panorama=1`,signal,...(background ? { background } : {}),parse:(raw:unknown)=>{const data=parseProgressOverview(raw);return data&&samePeriod(data.period,query)?data:undefined;}});
 // Older servers reject the opt-in parameter. One read-only compatibility fallback; never on auth/network errors.
 return result.status==='unavailable'&&result.meta.httpStatus===400&&!signal?.aborted?fetchProgressOverview(client,query,signal,null,background):result;
};

/** Editorial metadata shares the overview request. A server without it still supplies the complete panorama. */
export const fetchProgressFindings = async (client: MobileApiClient, query: ProgressQuery, signal?: AbortSignal, background = false) => {
  const result = await client.read({path: `${BASE}?${qs(query)}&spark=1&inPeriod=2&panorama=1&findings=1`, signal, ...(background ? { background } : {}), parse: (raw: unknown) => {
    const data = parseProgressOverview(raw); return data && samePeriod(data.period, query) ? data : undefined;
  }});
  return result.status === 'unavailable' && result.meta.httpStatus === 400 && !signal?.aborted ? fetchProgressPanorama(client, query, signal, background) : result;
};
