import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { writeAccountRecord } from './account-local-data';

/**
 * One account's preferences on this device. Local only: no server. The key carries the account and ends with it, so another
 * account never reads it and account deletion removes it with the rest.
 */
export type PreferencesPort = { getItem: (key: string) => Promise<string | null>; setItem: (key: string, value: string) => Promise<void> };
export type PreferencesSnapshot<T> = {
  /** `unreadable`: the device could not say what is stored. The defaults are shown; nothing is written over it until a retry reads it. */
  status: 'loading' | 'unreadable' | 'ready';
  preferences: T;
  persistenceFailed: boolean;
};

export class AccountPreferencesStore<T> {
  private snapshot: PreferencesSnapshot<T>;
  private listeners = new Set<() => void>();
  private reading: Promise<void> | null = null;
  private writes: Promise<void> = Promise.resolve();

  /** `parse` gets what is stored, never null: nothing stored is `defaults`. */
  constructor(private readonly port: PreferencesPort, readonly key: string, private readonly defaults: T, private readonly parse: (raw: string) => T) {
    this.snapshot = { status: 'loading', preferences: defaults, persistenceFailed: false };
  }

  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private publish(next: PreferencesSnapshot<T>) { this.snapshot = next; this.listeners.forEach(listener => listener()); }

  /** Reads once. After a failure, calling it again is the retry; what is on screen stays meanwhile. */
  load(): Promise<void> {
    if (this.snapshot.status === 'ready') return Promise.resolve();
    this.reading ??= (async () => {
      try {
        const raw = await this.port.getItem(this.key);
        this.publish({ status: 'ready', preferences: raw === null ? this.defaults : this.parse(raw), persistenceFailed: false });
      } catch {
        this.publish({ status: 'unreadable', preferences: this.defaults, persistenceFailed: false });
      }
    })().finally(() => { this.reading = null; });
    return this.reading;
  }

  /** Applies a change on screen at once and writes it behind, in order. Ignored until the stored choice was read. */
  update(change: (preferences: T) => T): Promise<void> {
    if (this.snapshot.status !== 'ready') return Promise.resolve();
    const preferences = change(this.snapshot.preferences);
    if (preferences === this.snapshot.preferences) return this.writes;
    this.publish({ status: 'ready', preferences, persistenceFailed: false });
    this.writes = this.writes.then(() => writeAccountRecord(this.port, this.key, JSON.stringify(preferences))).catch(() => {
      if (this.snapshot.preferences === preferences) this.publish({ status: 'ready', preferences, persistenceFailed: true });
    });
    return this.writes;
  }

  reset = () => this.update(() => this.defaults);
}

/** The stores of one kind of preferences: one per account, read on first use. */
export class AccountPreferences<T, S extends AccountPreferencesStore<T>> {
  private stores = new Map<string, S>();
  readonly signedOut: PreferencesSnapshot<T>;

  constructor(defaults: T, private readonly create: (port: PreferencesPort, owner: string) => S) {
    this.signedOut = { status: 'ready', preferences: defaults, persistenceFailed: false };
  }

  store = (owner: string, port: PreferencesPort = AsyncStorage): S => {
    let store = this.stores.get(owner);
    if (!store) { store = this.create(port, owner); this.stores.set(owner, store); void store.load(); }
    return store;
  };

  /** Test-only: forgets every account. */
  forget() { this.stores.clear(); }
}

const noop = () => () => undefined;
/** The preferences of the signed-in account. Without an account there are none to read: the defaults. */
export function useAccountPreferences<T, S extends AccountPreferencesStore<T>>(kind: AccountPreferences<T, S>, owner: string | null | undefined) {
  const store = owner ? kind.store(owner) : null;
  const getSnapshot = store?.getSnapshot ?? (() => kind.signedOut);
  const snapshot = useSyncExternalStore(store?.subscribe ?? noop, getSnapshot, getSnapshot);
  return { snapshot, store };
}
