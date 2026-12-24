import { AccountPreferences, AccountPreferencesStore, useAccountPreferences } from '@/platform/account-preferences';

import { DEFAULT_PLATES, normalizePlates, type PlateSetup } from './plates';

/** One account's bar and plates on this device (see AccountPreferencesStore). */
export const platesKey = (userId: string) => `ownlevel.training.plates.v1.${encodeURIComponent(userId)}`;

function parse(raw: string): PlateSetup {
  try { return normalizePlates(JSON.parse(raw)); } catch { return DEFAULT_PLATES; }
}

const accounts = new AccountPreferences(DEFAULT_PLATES, (port, owner) => new AccountPreferencesStore(port, platesKey(owner), DEFAULT_PLATES, parse));
export const usePlates = (owner: string | null | undefined) => useAccountPreferences(accounts, owner);

/** Test-only: forgets every account, and optionally leaves one already read with this setup. */
export async function resetPlatesForTests(owner?: string, setup: Partial<PlateSetup> = {}, setItem: (key: string, value: string) => Promise<void> = async () => undefined) {
  accounts.forget();
  if (!owner) return;
  const raw = JSON.stringify({ ...DEFAULT_PLATES, ...setup });
  await accounts.store(owner, { getItem: async () => raw, setItem }).load();
}
