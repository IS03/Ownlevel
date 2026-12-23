import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { DEFAULT_ROTATION, enableRotation, moveInRotation, nextInRotation, normalizeRotation, rotationRoutines, skipInRotation, type Rotation } from './rotation';
import { resetRotationForTests, rotationKey, rotationStore } from './rotation-storage';

jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const list = (...ids: string[]) => ids.map(id => ({ id }));
const routines = list('push', 'pull', 'legs');
const on = (rotation: Partial<Rotation> = {}): Rotation => ({ enabled: true, order: ['push', 'pull', 'legs'], skipped: [], ...rotation });
const did = (routineId: string | null, day: number, hour = 12) => ({ routineId, endedAt: `2026-10-${String(day).padStart(2, '0')}T${hour}:00:00.000Z` });
const next = (rotation: Rotation, sessions: ReturnType<typeof did>[], active = routines) => nextInRotation(rotation, active, sessions)?.id ?? null;

describe('rotation: which routine follows', () => {
  it('is the one after the last one finished, whatever order the history comes in, and goes round', () => {
    expect(next(on(), [did('push', 5), did('legs', 3)])).toBe('pull');
    expect(next(on(), [did('legs', 3), did('push', 5)])).toBe('pull');
    expect(next(on(), [did('legs', 7)])).toBe('push');
    expect(next(on({ order: ['legs', 'push', 'pull'] }), [did('legs', 7)])).toBe('push');
    expect(next(on(), [did('push', 5, 10), did('pull', 5, 18)])).toBe('legs');
  });
  it('off, without history or in a new account it says nothing', () => {
    expect(next(on({ enabled: false }), [did('push', 5)])).toBeNull();
    expect(next(DEFAULT_ROTATION, [did('push', 5)])).toBeNull();
    expect(next(on(), [])).toBeNull();
    expect(next(on({ order: [] }), [], [])).toBeNull();
  });
  it('skips what was left out, and goes on from a skipped routine done by hand', () => {
    expect(next(on({ skipped: ['pull'] }), [did('push', 5)])).toBe('legs');
    expect(next(on({ skipped: ['pull'] }), [did('pull', 6), did('push', 5)])).toBe('legs');
    expect(next(on({ skipped: ['push', 'pull', 'legs'] }), [did('push', 5)])).toBeNull();
    expect(next(on({ skipped: ['pull', 'legs'] }), [did('push', 5)])).toBe('push');
  });
  it('an archived routine is never proposed, but its place still counts', () => {
    const active = list('push', 'legs');
    expect(next(on(), [did('push', 5)], active)).toBe('legs');
    expect(next(on(), [did('pull', 6)], active)).toBe('legs');
  });
  it('starting another routine by hand does not break it: it goes on from the one really done', () => {
    expect(next(on(), [did('legs', 6), did('push', 5)])).toBe('push');
  });
  it('a free session, a deleted routine or an unknown one does not move it', () => {
    expect(next(on(), [did(null, 8), did('other', 7), did('push', 5)])).toBe('pull');
    expect(next(on(), [did(null, 8)])).toBeNull();
  });
  it('a routine created later goes last and is included', () => {
    expect(next(on(), [did('legs', 5)], list('new', 'push', 'pull', 'legs'))).toBe('new');
  });
});

describe('rotation: the choice', () => {
  it('turning it on fixes the order on screen; off keeps it', () => {
    const enabled = enableRotation(DEFAULT_ROTATION, routines, true);
    expect(enabled).toEqual(on());
    expect(rotationRoutines(list('legs', 'pull', 'push'), enabled)).toEqual(routines);
    expect(enableRotation(enabled, routines, false)).toEqual(on({ enabled: false }));
  });
  it('moves over an archived one without losing its place and stops at the ends', () => {
    const active = list('push', 'legs');
    expect(moveInRotation(on(), active, 'legs', -1).order).toEqual(['legs', 'pull', 'push']);
    expect(moveInRotation(on(), active, 'push', -1)).toEqual(on());
    expect(moveInRotation(on(), active, 'pull', 1)).toEqual(on());
    expect(moveInRotation(on(), list('push', 'pull', 'legs', 'new'), 'new', -1).order).toEqual(['push', 'pull', 'new', 'legs']);
  });
  it('skips and includes again', () => {
    expect(skipInRotation(skipInRotation(on(), 'pull', true), 'pull', true).skipped).toEqual(['pull']);
    expect(skipInRotation(on({ skipped: ['pull'] }), 'pull', false)).toEqual(on());
  });
  it.each([null, 'x', [], 3, {}, { enabled: 'yes', order: 4, skipped: [1] }])('what is not a rotation is off (%p)', value => {
    expect(normalizeRotation(value)).toEqual(DEFAULT_ROTATION);
  });
});

describe('rotation: on this device, per account', () => {
  beforeEach(() => resetRotationForTests());
  it('keeps accounts apart, stores nothing by reading and leaves with the account', async () => {
    const values = new Map<string, string>();
    const port = { getItem: jest.fn(async (key: string) => values.get(key) ?? null), setItem: jest.fn(async (key: string, value: string) => { values.set(key, value); }) };
    const mine = rotationStore('a/b', port), other = rotationStore('c', port);
    await mine.load(); await other.load();
    expect(port.setItem).not.toHaveBeenCalled();
    await mine.update(current => enableRotation(current, routines, true));
    expect(JSON.parse(values.get(rotationKey('a/b'))!)).toEqual(on());
    expect(other.getSnapshot().preferences).toEqual(DEFAULT_ROTATION);
    expect(rotationKey('a/b')).toBe('ownlevel.training.rotation.v1.a%2Fb');
  });
  it('an unreadable or broken record is off and is not written over', async () => {
    const setItem = jest.fn(async () => undefined);
    const store = rotationStore('u', { getItem: async () => { throw new Error('locked'); }, setItem });
    await store.load();
    await store.update(current => enableRotation(current, routines, true));
    expect(store.getSnapshot()).toMatchObject({ status: 'unreadable', preferences: DEFAULT_ROTATION });
    expect(setItem).not.toHaveBeenCalled();
    const broken = rotationStore('v', { getItem: async () => '{', setItem });
    await broken.load();
    expect(broken.getSnapshot()).toMatchObject({ status: 'ready', preferences: DEFAULT_ROTATION });
  });
});
