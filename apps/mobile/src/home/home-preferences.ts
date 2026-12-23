/**
 * Inicio 2.0 (D3, D5–D7, D9) · One account's Inicio on this device: which modules, in what order and how they look.
 * The model only; home-preferences-storage reads and writes it.
 */

/** Every module Inicio has today, in its original order. A module that does not exist yet is never listed. */
export const HOME_MODULES = ['training', 'nutrition', 'supplements', 'week', 'metrics', 'progress'] as const;
export type HomeModule = (typeof HOME_MODULES)[number];
export type HomeDensity = 'comfortable' | 'compact';
/** Order and hidden ids of Inicio's own metrics (same ids as Nutrición). Archived ids stay, so restoring one brings its place back. */
export type HomeMetricChoice = { order: readonly string[]; hidden: readonly string[] };

export type HomePreferences = {
  order: readonly HomeModule[];
  hidden: readonly HomeModule[];
  /** The contextual «Ahora» row (D3); off, today's training is the plain block. */
  nowRow: boolean;
  /** Estimated energy balance in Nutrición (D7). */
  balance: boolean;
  /** null: never chosen, so Inicio still shows every active metric in the order of Nutrición. */
  metrics: HomeMetricChoice | null;
  density: HomeDensity;
  /** Private mode (D5) and whether it also covers calories. */
  privateMode: boolean;
  privateCalories: boolean;
};

export const DEFAULT_HOME_PREFERENCES: HomePreferences = {
  order: HOME_MODULES, hidden: [], nowRow: true, balance: false, metrics: null, density: 'comfortable', privateMode: false, privateCalories: false,
};

const isModule = (value: unknown): value is HomeModule => HOME_MODULES.includes(value as HomeModule);
const strings = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0))] : [];
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Known modules once each; one missing from the list takes its place after the module that precedes it by default. */
function normalizeOrder(value: unknown): HomeModule[] {
  const order = strings(value).filter(isModule);
  HOME_MODULES.forEach((module, index) => {
    if (order.includes(module)) return;
    const previous = HOME_MODULES.slice(0, index).findLast(item => order.includes(item));
    order.splice(previous ? order.indexOf(previous) + 1 : 0, 0, module);
  });
  return order;
}

/** Field by field: what is not a valid choice is the default, so nothing stored or half stored can hide a module by itself. */
export function normalizeHomePreferences(value: unknown): HomePreferences {
  if (!record(value)) return DEFAULT_HOME_PREFERENCES;
  const flag = (key: 'nowRow' | 'balance' | 'privateMode' | 'privateCalories') => typeof value[key] === 'boolean' ? value[key] : DEFAULT_HOME_PREFERENCES[key];
  return {
    order: normalizeOrder(value.order), hidden: strings(value.hidden).filter(isModule),
    nowRow: flag('nowRow'), balance: flag('balance'), privateMode: flag('privateMode'), privateCalories: flag('privateCalories'),
    metrics: record(value.metrics) ? { order: strings(value.metrics.order), hidden: strings(value.metrics.hidden) } : null,
    density: value.density === 'compact' ? 'compact' : 'comfortable',
  };
}

function swap<T>(items: readonly T[], a: T, b: T): T[] {
  return items.map(item => item === a ? b : item === b ? a : item);
}
const toggle = <T,>(items: readonly T[], item: T, included: boolean) => included ? [...items.filter(other => other !== item), item] : items.filter(other => other !== item);

export function moveHomeModule(preferences: HomePreferences, module: HomeModule, offset: -1 | 1): HomePreferences {
  const other = preferences.order[preferences.order.indexOf(module) + offset];
  return other ? { ...preferences, order: swap(preferences.order, module, other) } : preferences;
}
export function showHomeModule(preferences: HomePreferences, module: HomeModule, visible: boolean): HomePreferences {
  return { ...preferences, hidden: toggle(preferences.hidden, module, !visible) };
}

/** The active metrics in Inicio's order. One Inicio has never placed (just created) goes last and is shown: no access is lost. */
export function orderHomeMetrics<T extends { id: string }>(active: readonly T[], choice: HomeMetricChoice | null): T[] {
  if (!choice) return [...active];
  const place = (id: string) => { const index = choice.order.indexOf(id); return index < 0 ? choice.order.length : index; };
  return active.map((metric, index) => ({ metric, index })).sort((a, b) => place(a.metric.id) - place(b.metric.id) || a.index - b.index).map(item => item.metric);
}
export const homeMetrics = <T extends { id: string }>(active: readonly T[], choice: HomeMetricChoice | null): T[] =>
  orderHomeMetrics(active, choice).filter(metric => !choice?.hidden.includes(metric.id));

/** The first change starts from what Inicio shows now; later ones keep the places of what is archived. */
function placed(active: readonly { id: string }[], choice: HomeMetricChoice | null): HomeMetricChoice {
  const known = choice?.order ?? [];
  return { hidden: choice?.hidden ?? [], order: [...known, ...orderHomeMetrics(active, choice).map(metric => metric.id).filter(id => !known.includes(id))] };
}
export function moveHomeMetric(preferences: HomePreferences, active: readonly { id: string }[], id: string, offset: -1 | 1): HomePreferences {
  const shown = orderHomeMetrics(active, preferences.metrics).map(metric => metric.id);
  const other = shown.includes(id) ? shown[shown.indexOf(id) + offset] : undefined;
  if (!other) return preferences;
  const choice = placed(active, preferences.metrics);
  return { ...preferences, metrics: { ...choice, order: swap(choice.order, id, other) } };
}
export function showHomeMetric(preferences: HomePreferences, active: readonly { id: string }[], id: string, visible: boolean): HomePreferences {
  const choice = placed(active, preferences.metrics);
  return { ...preferences, metrics: { ...choice, hidden: toggle(choice.hidden, id, !visible) } };
}
