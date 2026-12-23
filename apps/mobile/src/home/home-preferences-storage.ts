import { AccountPreferences, AccountPreferencesStore, useAccountPreferences, type PreferencesPort, type PreferencesSnapshot } from '@/platform/account-preferences';

import { DEFAULT_HOME_PREFERENCES, normalizeHomePreferences, type HomePreferences } from './home-preferences';

/** One account's Inicio preferences on this device (see AccountPreferencesStore). */
export type HomePreferencesSnapshot = PreferencesSnapshot<HomePreferences>;

export function homePreferencesKey(userId: string) {
  return `ownlevel.home.preferences.v1.${encodeURIComponent(userId)}`;
}

function parse(raw: string): HomePreferences {
  // Something was chosen and cannot be read: if it was private mode, showing everything would be the wrong guess.
  try { return normalizeHomePreferences(JSON.parse(raw)); } catch { return { ...DEFAULT_HOME_PREFERENCES, privateMode: true, privateCalories: true }; }
}

export class HomePreferencesStore extends AccountPreferencesStore<HomePreferences> {
  constructor(port: PreferencesPort, userId: string) { super(port, homePreferencesKey(userId), DEFAULT_HOME_PREFERENCES, parse); }
}

const accounts = new AccountPreferences(DEFAULT_HOME_PREFERENCES, (port, owner) => new HomePreferencesStore(port, owner));
export const homePreferencesStore = accounts.store;
export const useHomePreferences = (owner: string | null | undefined) => useAccountPreferences(accounts, owner);

/** Test-only: forgets every account, and optionally leaves one already read with these preferences. */
export async function resetHomePreferencesForTests(owner?: string, preferences: Partial<HomePreferences> = {}) {
  accounts.forget();
  if (!owner) return;
  const raw = JSON.stringify({ ...DEFAULT_HOME_PREFERENCES, ...preferences });
  await homePreferencesStore(owner, { getItem: async () => raw, setItem: async () => undefined }).load();
}
