import { useMobileAuth } from '@/auth';
import { AccountPreferences, AccountPreferencesStore, useAccountPreferences } from '@/platform/account-preferences';

/**
 * «Objetivo semanal»: how many sessions a week the person wants, chosen by them and empty from the factory. One account on this
 * device, like the load step. Only today's choice is kept: it is never applied to weeks gone by, and reaching it or not says nothing.
 */
export const WEEKLY_GOAL_MAX = 14;
export const weeklyGoalKey = (userId: string) => `ownlevel.progress.weekly-goal.v1.${encodeURIComponent(userId)}`;
const valid = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= WEEKLY_GOAL_MAX;
function parse(raw: string): number | null {
  try { const value: unknown = JSON.parse(raw); return valid(value) ? value : null; } catch { return null; }
}
export const weeklyGoals = new AccountPreferences<number | null, AccountPreferencesStore<number | null>>(null, (port, owner) => new AccountPreferencesStore<number | null>(port, weeklyGoalKey(owner), null, parse));

export const WEEKLY_GOAL_UNSAVED = 'El objetivo se usa ahora, pero no pudimos guardarlo en este dispositivo.';
const NO_GOAL = 'Sin objetivo';
export type WeeklyGoalChoice = { key: string; label: string; selected: boolean; choose: () => void };
export type WeeklyGoalSetting = {
  goal: number | null; label: string; choices: WeeklyGoalChoice[];
  /** The last choice is applied but could not be saved on this device. */ unsaved: boolean;
};

/** null without an account: there is none to keep it for. */
export function useWeeklyGoal(): WeeklyGoalSetting | null {
  const { session } = useMobileAuth();
  const { snapshot, store } = useAccountPreferences(weeklyGoals, session?.user.id);
  if (!store) return null;
  const goal = snapshot.preferences, choose = (next: number | null) => () => void store.update(() => next);
  // Nothing is written over a goal that could not be read: the only choice is to read it again.
  if (snapshot.status === 'unreadable') return { goal: null, label: 'Sin leer', unsaved: false,
    choices: [{ key: 'retry', label: 'No pudimos leerlo. Reintentar', selected: false, choose: () => void store.load() }] };
  return { goal, label: snapshot.status === 'loading' ? '' : goal === null ? NO_GOAL : String(goal), unsaved: snapshot.persistenceFailed,
    choices: snapshot.status === 'loading' ? [] : [{ key: 'none', label: NO_GOAL, selected: goal === null, choose: choose(null) },
      ...Array.from({ length: WEEKLY_GOAL_MAX }, (_, index) => index + 1).map(option => ({ key: String(option), label: String(option), selected: goal === option, choose: choose(option) }))] };
}
