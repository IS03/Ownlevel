import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { writeAccountRecord } from '@/platform/account-local-data';

import { DEFAULT_QUICK_ACTIONS, normalizeQuickActions, type QuickActionId } from './quick-actions';

/**
 * F2.2a · One account's quick actions on this device. Local only: no server, App Group or Keychain. The key carries the
 * account, so another account never reads it, and it ends with the owner, so account deletion removes it with the rest.
 */
type Port = { getItem: (key: string) => Promise<string | null>; setItem: (key: string, value: string) => Promise<void> };

export type QuickActionsSnapshot =
  | { status: 'loading'; favorites: null; persistenceFailed: false }
  /** The device could not say what is stored: nothing is shown or written over it until a retry reads it. */
  | { status: 'unreadable'; favorites: null; persistenceFailed: false }
  | { status: 'ready'; favorites: readonly QuickActionId[]; persistenceFailed: boolean };

const loading: QuickActionsSnapshot = { status: 'loading', favorites: null, persistenceFailed: false };

export function quickActionsKey(userId: string) {
  return `ownlevel.integrations.quick-actions.v1.${encodeURIComponent(userId)}`;
}

/** Nothing stored, or something stored that is not a selection, is the default. An empty list is a choice and stays empty. */
function parse(raw: string | null): readonly QuickActionId[] {
  if (raw === null) return DEFAULT_QUICK_ACTIONS;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return DEFAULT_QUICK_ACTIONS; }
  return Array.isArray(value) ? normalizeQuickActions(value) : DEFAULT_QUICK_ACTIONS;
}

export class QuickActionsStore {
  private snapshot: QuickActionsSnapshot = loading;
  private listeners = new Set<() => void>();
  private reading: Promise<void> | null = null;
  private writes: Promise<void> = Promise.resolve();
  readonly key: string;

  constructor(private readonly port: Port, userId: string) { this.key = quickActionsKey(userId); }

  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private publish(next: QuickActionsSnapshot) { this.snapshot = next; this.listeners.forEach(listener => listener()); }

  /** Reads once. After a failure, calling it again is the retry. */
  load(): Promise<void> {
    if (this.snapshot.status === 'ready') return Promise.resolve();
    if (this.reading) return this.reading;
    if (this.snapshot.status === 'unreadable') this.publish(loading);
    this.reading = (async () => {
      try {
        this.publish({ status: 'ready', favorites: parse(await this.port.getItem(this.key)), persistenceFailed: false });
      } catch {
        this.publish({ status: 'unreadable', favorites: null, persistenceFailed: false });
      }
    })().finally(() => { this.reading = null; });
    return this.reading;
  }

  /** Applies a change to what is on screen at once and writes it behind, in order. Ignored until the selection was read. */
  update(change: (favorites: readonly QuickActionId[]) => readonly QuickActionId[]): Promise<void> {
    if (this.snapshot.status !== 'ready') return Promise.resolve();
    const favorites = normalizeQuickActions(change(this.snapshot.favorites));
    this.publish({ status: 'ready', favorites, persistenceFailed: false });
    this.writes = this.writes.then(() => writeAccountRecord(this.port, this.key, JSON.stringify(favorites))).catch(() => {
      if (this.snapshot.favorites === favorites) this.publish({ status: 'ready', favorites, persistenceFailed: true });
    });
    return this.writes;
  }
}

const stores = new Map<string, QuickActionsStore>();
/** The store of an account on this device (one per account, read on first use). */
export function quickActionsStore(owner: string, port: Port = AsyncStorage) {
  let store = stores.get(owner);
  if (!store) { store = new QuickActionsStore(port, owner); stores.set(owner, store); void store.load(); }
  return store;
}

const noop = () => () => undefined;
const getLoading = () => loading;
/** The quick actions of the signed-in account. Without an account there are none to read. */
export function useQuickActions(owner: string | null | undefined) {
  const store = owner ? quickActionsStore(owner) : null;
  const snapshot = useSyncExternalStore(store?.subscribe ?? noop, store?.getSnapshot ?? getLoading, store?.getSnapshot ?? getLoading);
  return { snapshot, store };
}

/** Test-only. */
export function resetQuickActionsForTests() { stores.clear(); }
