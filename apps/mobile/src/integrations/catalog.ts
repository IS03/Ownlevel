import { BODY_WEIGHT_MAX_KG } from '@/api/body';
import { isNutritionDate } from '@/api/nutrition-day';

/**
 * F2.1 · The one catalog of actions that iOS surfaces can ask the app to open (deep links today; App Intents, Spotlight,
 * the icon menu and widgets later). Ids are stable: a saved shortcut keeps working when the screen behind it moves.
 * No action writes anything: each one opens a screen or a form that the person confirms. Contract:
 * docs/product/specs/ios-integrations-routing.md
 */

/**
 * `url` parameters may travel in an `i/<id>` link: a civil date or the opaque id of something the account owns, revalidated
 * against its own reads. `direct` parameters are personal values and are accepted only in process (see `requestIntegration`):
 * health data never travels in a URL, so the link parser drops them.
 */
type ParamSpec =
  | { kind: 'uuid'; transport: 'url' }
  | { kind: 'date'; transport: 'url' }
  | { kind: 'number'; transport: 'direct'; accepts: (value: number) => boolean };

export type IntegrationParams = Partial<{
  date: string; routine: string; saved: string; supplement: string; metric: string;
  kg: number; total: number; minutes: number;
}>;
type ParamName = keyof IntegrationParams;

const date = { kind: 'date', transport: 'url' } as const;
const uuid = { kind: 'uuid', transport: 'url' } as const;
const direct = (accepts: (value: number) => boolean) => ({ kind: 'number', transport: 'direct', accepts }) as const;

type ActionDefinition = {
  params: Partial<Record<ParamName, ParamSpec>>;
  /** The action is about one civil day: it is frozen when the request is received, so waiting past midnight keeps it. */
  dated: boolean;
  /** Existing screen the action lands on. */
  destination: '/(tabs)/train' | '/(tabs)/nutrition' | '/(tabs)/progress/metrics' | '/(tabs)/progress/trends/body';
  /** Every action waits for a confirmed session of the current account. */
  auth: 'confirmed-session';
  /** What the person gets: a screen to look at, or an existing form to complete and confirm. */
  navigation: 'screen' | 'form';
  /** What has to be true, read from the account, for the full action. */
  resolves: string;
  /** What happens otherwise. Never a write and never an invented empty state. */
  fallback: string;
  /** `typescript`: routing implemented and tested in JS. Nothing registers it with Siri, Shortcuts, Spotlight or the icon menu yet. */
  availability: 'typescript';
};

const base = { auth: 'confirmed-session', availability: 'typescript' } as const;

export const INTEGRATION_CATALOG = {
  'train.start': {
    ...base, params: { routine: uuid }, dated: false, destination: '/(tabs)/train', navigation: 'form',
    resolves: 'No active session; `routine` is an active routine of the account.',
    fallback: 'Without a usable routine, the «Nueva sesión» sheet; with an active session, Entrenar with its Continuar card.',
  },
  'train.resume': {
    ...base, params: {}, dated: false, destination: '/(tabs)/train', navigation: 'screen',
    resolves: 'The server confirms an active session of the account.',
    fallback: 'No session: Entrenar with a notice. Read failed or denied: Entrenar, without claiming there is none.',
  },
  'food.log': {
    ...base, params: { saved: uuid }, dated: true, destination: '/(tabs)/nutrition', navigation: 'form',
    resolves: 'Nutrición is editable; `saved` is still among the account’s quick options.',
    fallback: 'Without `saved`, the add menu; if it is no longer offered, the quick list. A pending attempt shows its recovery.',
  },
  'supplement.log': {
    ...base, params: { supplement: uuid, date }, dated: true, destination: '/(tabs)/nutrition', navigation: 'form',
    resolves: 'The day has supplements to register; `supplement` is one of them that day.',
    fallback: 'An unknown supplement opens the whole day’s sheet; no supplements or no reading, Nutrición on that day.',
  },
  'nutrition.show': {
    ...base, params: { date }, dated: true, destination: '/(tabs)/nutrition', navigation: 'screen',
    resolves: 'Nothing beyond the session.',
    fallback: 'Nutrición on that day, with its own empty or unavailable state.',
  },
  'metric.log': {
    ...base, params: { metric: uuid, date }, dated: true, destination: '/(tabs)/progress/metrics', navigation: 'form',
    resolves: 'The day is editable; `metric` is an editable metric of the account that day.',
    fallback: 'Without a usable metric, the day’s metrics editor; a day that cannot be edited, the metrics screen.',
  },
  'water.log': {
    ...base, params: { date }, dated: true, destination: '/(tabs)/progress/metrics', navigation: 'form',
    resolves: 'Exactly one editable metric with `systemKey` water that day.',
    fallback: 'The day’s metrics editor. Never matched by name, never created.',
  },
  'weight.log': {
    ...base, params: { date, kg: direct(v => v > 0 && v <= BODY_WEIGHT_MAX_KG && Math.abs(v * 100 - Math.round(v * 100)) < 1e-7) },
    dated: true, destination: '/(tabs)/progress/trends/body', navigation: 'form',
    resolves: 'Cuerpo has a confirmed reading and no open form or pending attempt.',
    fallback: 'Cuerpo without a sheet, showing its own recovery or unavailable state.',
  },
  'steps.log': {
    ...base, params: { date, total: direct(v => Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000) },
    dated: true, destination: '/(tabs)/progress/metrics', navigation: 'form',
    resolves: 'Exactly one editable metric with `systemKey` steps that day. `total` is a total, zero included.',
    fallback: 'The day’s metrics editor, without prefill. Never matched by name, never created.',
  },
  'sleep.log': {
    ...base, params: { date, minutes: direct(v => Number.isSafeInteger(v) && v >= 0 && v <= 1440) },
    dated: true, destination: '/(tabs)/progress/metrics', navigation: 'form',
    resolves: 'Exactly one editable duration metric with `systemKey` sleep that day.',
    fallback: 'The day’s metrics editor, without prefill. Never matched by name, never created.',
  },
} as const satisfies Record<string, ActionDefinition>;

export type IntegrationActionId = keyof typeof INTEGRATION_CATALOG;

export function isIntegrationActionId(value: string): value is IntegrationActionId {
  return Object.hasOwn(INTEGRATION_CATALOG, value);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export type ValidatedParams = { ok: true; params: IntegrationParams } | { ok: false; reason: 'invalid_date' };

/**
 * Keeps only the parameters the action admits through that transport. An unknown name, a malformed id or an out-of-range value
 * is dropped and the action opens without it. A date that is malformed, impossible or in the future rejects the whole request:
 * dropping it would silently move the action to today.
 */
export function validateIntegrationParams(
  id: IntegrationActionId, raw: Readonly<Record<string, unknown>>, transport: 'url' | 'direct', today: string,
): ValidatedParams {
  const params: Record<string, string | number> = {};
  const specs: Partial<Record<ParamName, ParamSpec>> = INTEGRATION_CATALOG[id].params;
  for (const [name, spec] of Object.entries(specs) as [ParamName, ParamSpec][]) {
    if (!Object.hasOwn(raw, name) || raw[name] === undefined) continue;
    const value = raw[name];
    if (spec.kind === 'date') {
      if (!isNutritionDate(value) || value > today) return { ok: false, reason: 'invalid_date' };
      params[name] = value;
    } else if (spec.kind === 'uuid') {
      if (typeof value === 'string' && UUID.test(value)) params[name] = value.toLowerCase();
    } else if (transport === 'direct' && typeof value === 'number' && Number.isFinite(value) && spec.accepts(value)) {
      params[name] = value;
    }
  }
  return { ok: true, params: params as IntegrationParams };
}
