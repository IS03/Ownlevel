import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  DEFAULT_HOME_PREFERENCES, HOME_MODULES, homeMetrics, normalizeHomePreferences, orderHomeMetrics, orderHomeModules, placeHomeMetrics, resetHome, showHomeMetric, showHomeModule,
} from './home-preferences';
import { HomePreferencesStore, homePreferencesKey, homePreferencesStore, resetHomePreferencesForTests } from './home-preferences-storage';

jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const metrics = ['sleep', 'steps', 'mood'].map(id => ({ id }));
const ids = (items: { id: string }[]) => items.map(item => item.id);
function memory(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return { values, getItem: jest.fn(async (key: string) => values.get(key) ?? null), setItem: jest.fn(async (key: string, value: string) => { values.set(key, value); }) };
}
beforeEach(() => resetHomePreferencesForTests());

describe('Inicio preferences: the model', () => {
  it('starts exactly as Inicio is today: everything visible, private mode, compact and balance off', () => {
    expect(DEFAULT_HOME_PREFERENCES).toEqual({ order: ['training', 'nutrition', 'supplements', 'week', 'metrics', 'progress'], hidden: [], balance: false,
      metrics: null, density: 'comfortable', privateMode: false, privateCalories: false });
  });
  it.each([null, 'x', 7, [], ['training']])('what is not a set of preferences is the default (%p)', value => {
    expect(normalizeHomePreferences(value)).toEqual(DEFAULT_HOME_PREFERENCES);
  });
  it('an invalid field falls back alone; unknown and repeated modules are dropped, a missing one takes its usual place', () => {
    const read = normalizeHomePreferences({ order: ['progress', 'widget', 'training', 'progress', 'nutrition'], hidden: ['sleep', 'week', 3], balance: true, density: 'tiny', metrics: 4 });
    expect(read).toEqual({ ...DEFAULT_HOME_PREFERENCES, balance: true, hidden: ['week'], order: ['progress', 'training', 'nutrition', 'supplements', 'week', 'metrics'] });
    expect(normalizeHomePreferences({ order: ['week'] }).order).toEqual([...HOME_MODULES]);
  });
  it('takes the dropped order, and a list that is not complete never loses a module', () => {
    expect(orderHomeModules(DEFAULT_HOME_PREFERENCES, ['progress', 'training', 'nutrition', 'supplements', 'week', 'metrics']).order[0]).toBe('progress');
    expect([...orderHomeModules(DEFAULT_HOME_PREFERENCES, ['week', 'x']).order].sort()).toEqual([...HOME_MODULES].sort());
  });
  it('#895: what an account had stored with the «Ahora» option is kept, minus that option', () => {
    const stored = { order: ['week', 'training', 'nutrition', 'supplements', 'metrics', 'progress'], hidden: ['progress'], nowRow: false, balance: true, metrics: { order: ['mood', 'sleep'], hidden: ['sleep'] },
      density: 'compact', privateMode: true, privateCalories: true };
    const { nowRow, ...kept } = stored;
    expect(nowRow).toBe(false);
    expect(normalizeHomePreferences(stored)).toEqual(kept);
  });
  it('reset brings Inicio back and leaves the balance, which is chosen in Nutrición', () => {
    expect(resetHome({ ...DEFAULT_HOME_PREFERENCES, balance: true, hidden: ['week'], density: 'compact', privateMode: true })).toEqual({ ...DEFAULT_HOME_PREFERENCES, balance: true });
  });
  it('hiding keeps the place of a module', () => {
    const hidden = showHomeModule(showHomeModule(DEFAULT_HOME_PREFERENCES, 'week', false), 'week', false);
    expect(hidden.hidden).toEqual(['week']);
    expect(showHomeModule(hidden, 'week', true)).toEqual(DEFAULT_HOME_PREFERENCES);
  });
});

describe('Inicio metrics (D9)', () => {
  it('without a choice they are the active ones in Nutrición’s order; the first change starts from there', () => {
    expect(ids(homeMetrics(metrics, null))).toEqual(['sleep', 'steps', 'mood']);
    const moved = placeHomeMetrics(DEFAULT_HOME_PREFERENCES, metrics, ['sleep', 'mood', 'steps']);
    expect(moved.metrics).toEqual({ order: ['sleep', 'mood', 'steps'], hidden: [] });
  });
  it('once chosen, the order of Nutrición no longer moves them; a new metric goes last and is shown', () => {
    const { metrics: choice } = showHomeMetric(placeHomeMetrics(DEFAULT_HOME_PREFERENCES, metrics, ['sleep', 'mood', 'steps']), metrics, 'steps', false);
    const now = [{ id: 'new' }, ...[...metrics].reverse()];
    expect(ids(orderHomeMetrics(now, choice))).toEqual(['sleep', 'mood', 'steps', 'new']);
    expect(ids(homeMetrics(now, choice))).toEqual(['sleep', 'mood', 'new']);
  });
  it('an archived metric is not shown, and comes back to its place when restored, also after other changes', () => {
    const chosen = placeHomeMetrics(DEFAULT_HOME_PREFERENCES, metrics, ['sleep', 'mood', 'steps']), active = [metrics[0]!, metrics[1]!];
    expect(ids(homeMetrics(active, chosen.metrics))).toEqual(['sleep', 'steps']);
    const swapped = placeHomeMetrics(chosen, active, ['steps', 'sleep']);
    expect(ids(homeMetrics(active, swapped.metrics))).toEqual(['steps', 'sleep']);
    expect(ids(homeMetrics(metrics, swapped.metrics))).toEqual(['steps', 'mood', 'sleep']);
  });
});

describe('Inicio preferences: one account on this device', () => {
  it('nothing stored is Inicio as it was; something broken too, but covered (it may have been private). Neither writes', async () => {
    for (const [port, preferences] of [[memory(), DEFAULT_HOME_PREFERENCES], [memory({ [homePreferencesKey('a')]: '{broken' }), { ...DEFAULT_HOME_PREFERENCES, privateMode: true, privateCalories: true }]] as const) {
      const store = new HomePreferencesStore(port, 'a');
      expect(store.getSnapshot().status).toBe('loading');
      await store.load();
      expect(store.getSnapshot()).toEqual({ status: 'ready', preferences, persistenceFailed: false });
      expect(port.setItem).not.toHaveBeenCalled();
    }
  });
  it('a change survives a restart and never reaches another account', async () => {
    const port = memory();
    const store = homePreferencesStore('a', port);
    await store.load();
    await store.update(current => showHomeModule(current, 'progress', false));
    await resetHomePreferencesForTests();
    const again = homePreferencesStore('a', port), other = homePreferencesStore('b', port);
    await Promise.all([again.load(), other.load()]);
    expect(again.getSnapshot().preferences.hidden).toEqual(['progress']);
    expect(other.getSnapshot().preferences).toEqual(DEFAULT_HOME_PREFERENCES);
    expect(homePreferencesKey('a/b')).toBe('ownlevel.home.preferences.v1.a%2Fb');
  });
  it('writes in order, and reset is explicit: it returns every choice to the default', async () => {
    const port = memory(), store = new HomePreferencesStore(port, 'a');
    await store.load();
    void store.update(current => ({ ...current, density: 'compact', privateMode: true }));
    void store.update(current => showHomeMetric(current, metrics, 'steps', false));
    await store.reset();
    expect(port.setItem).toHaveBeenCalledTimes(3);
    expect(JSON.parse(port.values.get(store.key)!)).toEqual(DEFAULT_HOME_PREFERENCES);
  });
  it('a failed read never overwrites what is stored; the retry reads it', async () => {
    const port = memory({ [homePreferencesKey('a')]: JSON.stringify({ hidden: ['week'] }) }), store = new HomePreferencesStore(port, 'a');
    port.getItem.mockRejectedValueOnce(new Error('locked'));
    await store.load();
    expect(store.getSnapshot()).toMatchObject({ status: 'unreadable', preferences: DEFAULT_HOME_PREFERENCES });
    await store.update(current => showHomeModule(current, 'progress', false));
    expect(port.setItem).not.toHaveBeenCalled();
    await store.load();
    expect(store.getSnapshot()).toMatchObject({ status: 'ready', preferences: { hidden: ['week'] } });
  });
  it('a failed write keeps the change on screen and says so', async () => {
    const port = memory(), store = new HomePreferencesStore(port, 'a');
    await store.load();
    port.setItem.mockRejectedValueOnce(new Error('full'));
    await store.update(current => showHomeModule(current, 'progress', false));
    expect(store.getSnapshot()).toMatchObject({ persistenceFailed: true, preferences: { hidden: ['progress'] } });
    await store.update(current => showHomeModule(current, 'week', false));
    expect(store.getSnapshot().persistenceFailed).toBe(false);
  });
});
