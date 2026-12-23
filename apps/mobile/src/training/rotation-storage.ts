import { AccountPreferences, AccountPreferencesStore, useAccountPreferences, type PreferencesSnapshot } from '@/platform/account-preferences';

import { DEFAULT_ROTATION, normalizeRotation, type Rotation } from './rotation';

/** One account's rotation on this device (see AccountPreferencesStore). */
export type RotationSnapshot = PreferencesSnapshot<Rotation>;
export type RotationStore = AccountPreferencesStore<Rotation>;

export const rotationKey = (userId: string) => `ownlevel.training.rotation.v1.${encodeURIComponent(userId)}`;

function parse(raw: string): Rotation {
  try { return normalizeRotation(JSON.parse(raw)); } catch { return DEFAULT_ROTATION; }
}

const accounts = new AccountPreferences(DEFAULT_ROTATION, (port, owner) => new AccountPreferencesStore(port, rotationKey(owner), DEFAULT_ROTATION, parse));
export const rotationStore = accounts.store;
/** While it is read, or if it cannot be, the rotation is off: nothing is proposed. */
export const useRotation = (owner: string | null | undefined) => useAccountPreferences(accounts, owner);

/** Test-only: forgets every account, and optionally leaves one already read with this rotation. */
export async function resetRotationForTests(owner?: string, rotation: Partial<Rotation> = {}) {
  accounts.forget();
  if (!owner) return;
  const raw = JSON.stringify({ ...DEFAULT_ROTATION, ...rotation });
  await rotationStore(owner, { getItem: async () => raw, setItem: async () => undefined }).load();
}
