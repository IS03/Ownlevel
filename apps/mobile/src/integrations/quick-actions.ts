import { integrationActionCopy, integrationActionUrl } from './action-copy';
import { INTEGRATION_CATALOG, isIntegrationActionId, type IntegrationActionId } from './catalog';

/**
 * F2.2a · The quick actions a person picks for the app icon's menu. Pure model: what can be picked, in what order, and what
 * the menu would show. Nothing here registers anything with iOS; F2.2b publishes the output of `quickActionItems`.
 */
export const QUICK_ACTION_LIMIT = 4;

/** `train.resume` is not picked on its own: it is what `train.start` becomes while a session is in progress. */
export type QuickActionId = Exclude<IntegrationActionId, 'train.resume'>;

export const ELIGIBLE_QUICK_ACTIONS: readonly QuickActionId[] = (Object.keys(INTEGRATION_CATALOG) as IntegrationActionId[])
  .filter((id): id is QuickActionId => id !== 'train.resume');

export const DEFAULT_QUICK_ACTIONS: readonly QuickActionId[] = ['train.start', 'food.log', 'supplement.log', 'water.log'];

export function isQuickActionId(value: unknown): value is QuickActionId {
  return typeof value === 'string' && isIntegrationActionId(value) && value !== 'train.resume';
}

/** What was stored, as a usable selection: ids that no longer exist and repeats go, and the limit applies. */
export function normalizeQuickActions(values: readonly unknown[]): QuickActionId[] {
  return [...new Set(values.filter(isQuickActionId))].slice(0, QUICK_ACTION_LIMIT);
}

export function addQuickAction(favorites: readonly QuickActionId[], id: QuickActionId): QuickActionId[] {
  return favorites.includes(id) || favorites.length >= QUICK_ACTION_LIMIT ? [...favorites] : [...favorites, id];
}

export function removeQuickAction(favorites: readonly QuickActionId[], id: QuickActionId): QuickActionId[] {
  return favorites.filter(favorite => favorite !== id);
}

export function moveQuickAction(favorites: readonly QuickActionId[], id: QuickActionId, offset: -1 | 1): QuickActionId[] {
  const next = [...favorites];
  const from = next.indexOf(id), to = from + offset;
  if (from < 0 || to < 0 || to >= next.length) return next;
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/**
 * What is known about a workout in progress.
 * - `active`: a read confirmed there is one.
 * - `none`: a read confirmed there is none.
 * - `unknown`: nothing has been read yet.
 * - `unreadable`: the read failed or was denied.
 */
export type TrainingSessionState = 'active' | 'none' | 'unknown' | 'unreadable';

export type QuickActionItem = { id: IntegrationActionId; title: string; url: string };

/**
 * The menu to publish, in order. `favorites` is null when there is no account to show them for (signed out, or its selection
 * could not be read): then the menu is empty.
 *
 * The training favorite follows the session: with one confirmed, «Continuar entrenamiento» takes its place and goes first;
 * with none confirmed, «Iniciar entrenamiento» where the person put it. Not knowing is not the same as none, so the title
 * stays neutral and the destination resolves it. It never adds an action the person did not pick.
 */
export function quickActionItems(
  favorites: readonly QuickActionId[] | null, session: TrainingSessionState, scheme: string,
): QuickActionItem[] {
  if (!favorites) return [];
  const item = (id: IntegrationActionId, title: string = integrationActionCopy(id).title): QuickActionItem =>
    ({ id, title, url: integrationActionUrl(id, scheme) });
  const picked = normalizeQuickActions(favorites);
  if (session === 'active' && picked.includes('train.start')) {
    return [item('train.resume'), ...picked.filter(id => id !== 'train.start').map(id => item(id))];
  }
  return picked.map(id => id === 'train.start' && session !== 'none' ? item(id, 'Entrenar') : item(id));
}
