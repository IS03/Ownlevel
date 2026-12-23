import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { writeAccountRecord } from '@/platform/account-local-data';

import { DEFAULT_HOME_PREFERENCES, normalizeHomePreferences, type HomePreferences } from './home-preferences';

/**
 * One account's Inicio preferences on this device. Local only: no server. The key carries the account and ends with it, so another
 * account never reads it and account deletion removes it with the rest.
 */
type Port = { getItem: (key: string) => Promise<string | null>; setItem: (key: string, value: string) => Promise<void> };
export type HomePreferencesSnapshot = {
  /** `unreadable`: the device could not say what is stored. Inicio shows the defaults; nothing is written over it until a retry reads it. */
  status: 'loading' | 'unreadable' | 'ready';
  preferences: HomePreferences;
  persistenceFailed: boolean;
};
const loading: HomePreferencesSnapshot = { status: 'loading', preferences: DEFAULT_HOME_PREFERENCES, persistenceFailed: false };

export function homePreferencesKey(userId: string) {
  return `ownlevel.home.preferences.v1.${encodeURIComponent(userId)}`;
}

function parse(raw: string | null): HomePreferences {
  if (raw === null) return DEFAULT_HOME_PREFERENCES;
  // Something was chosen and cannot be read: if it was private mode, showing everything would be the wrong guess.
  try { return normalizeHomePreferences(JSON.parse(raw)); } catch { return { ...DEFAULT_HOME_PREFERENCES, privateMode: true, privateCalories: true }; }
}

export class HomePreferencesStore {
  private snapshot: HomePreferencesSnapshot = loading;
  private listeners = new Set<() => void>();
  private reading: Promise<void> | null = null;
  private writes: Promise<void> = Promise.resolve();
  readonly key: string;

  constructor(private readonly port: Port, userId: string) { this.key = homePreferencesKey(userId); }

  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private publish(next: HomePreferencesSnapshot) { this.snapshot = next; this.listeners.forEach(listener => listener()); }

  /** Reads once. After a failure, calling it again is the retry; what is on screen stays meanwhile. */
  load(): Promise<void> {
    if (this.snapshot.status === 'ready') return Promise.resolve();
    this.reading ??= (async () => {
      try {
        this.publish({ status: 'ready', preferences: parse(await this.port.getItem(this.key)), persistenceFailed: false });
      } catch {
        this.publish({ ...loading, status: 'unreadable' });
      }
    })().finally(() => { this.reading = null; });
    return this.reading;
  }

  /** Applies a change on screen at once and writes it behind, in order. Ignored until the stored choice was read. */
  update(change: (preferences: HomePreferences) => HomePreferences): Promise<void> {
    if (this.snapshot.status !== 'ready') return Promise.resolve();
    const preferences = change(this.snapshot.preferences);
    if (preferences === this.snapshot.preferences) return this.writes;
    this.publish({ status: 'ready', preferences, persistenceFailed: false });
    this.writes = this.writes.then(() => writeAccountRecord(this.port, this.key, JSON.stringify(preferences))).catch(() => {
      if (this.snapshot.preferences === preferences) this.publish({ status: 'ready', preferences, persistenceFailed: true });
    });
    return this.writes;
  }

  reset = () => this.update(() => DEFAULT_HOME_PREFERENCES);
}

const stores = new Map<string, HomePreferencesStore>();
/** The store of an account on this device (one per account, read on first use). */
export function homePreferencesStore(owner: string, port: Port = AsyncStorage) {
  let store = stores.get(owner);
  if (!store) { store = new HomePreferencesStore(port, owner); stores.set(owner, store); void store.load(); }
  return store;
}

const signedOut: HomePreferencesSnapshot = { ...loading, status: 'ready' };
const noop = () => () => undefined;
const getSignedOut = () => signedOut;
/** Inicio's preferences of the signed-in account. Without an account there are none to read: the defaults. */
export function useHomePreferences(owner: string | null | undefined) {
  const store = owner ? homePreferencesStore(owner) : null;
  const snapshot = useSyncExternalStore(store?.subscribe ?? noop, store?.getSnapshot ?? getSignedOut, store?.getSnapshot ?? getSignedOut);
  return { snapshot, store };
}

/** Test-only: forgets every account, and optionally leaves one already read with these preferences. */
export async function resetHomePreferencesForTests(owner?: string, preferences: Partial<HomePreferences> = {}) {
  stores.clear();
  if (!owner) return;
  const raw = JSON.stringify({ ...DEFAULT_HOME_PREFERENCES, ...preferences });
  await homePreferencesStore(owner, { getItem: async () => raw, setItem: async () => undefined }).load();
}
