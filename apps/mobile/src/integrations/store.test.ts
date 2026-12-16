import { describe, expect, it, jest } from '@jest/globals';

import { redirectExternalUrl } from './native-intent';
import { DUPLICATE_WINDOW_MS, IntegrationStore, PENDING_TTL_MS, REQUEST_TTL_MS, requestIntegration, type IntegrationAuth } from './store';

const id = '3f1c2a9e-5b7d-4c21-9e44-0a6b8d2f1c33';
const a: IntegrationAuth = { status: 'signed_in', userId: 'a' };
const b: IntegrationAuth = { status: 'signed_in', userId: 'b' };
const out: IntegrationAuth = { status: 'signed_out' };

function setup(auth?: IntegrationAuth) {
  const clock = { now: 1_000, today: '2026-12-16' };
  const store = new IntegrationStore(() => clock.now, () => clock.today);
  if (auth) store.setAuth(auth);
  const open = (rest: string, initial = false) =>
    redirectExternalUrl({ path: `ownlevel-dev://${rest}`, initial }, store, { scheme: 'ownlevel-dev', today: clock.today, devClient: false });
  return { clock, store, open };
}

describe('the gate in front of Expo Router', () => {
  it('queues a catalog link and hands the router only the root (cold) or nothing (warm)', () => {
    const cold = setup(a);
    expect(cold.open('i/food.log', true)).toBe('/');
    expect(cold.store.takePending()?.action).toBe('food.log');
    const warm = setup(a);
    expect(warm.open('i/food.log')).toBeNull();
    expect(warm.store.takePending()?.action).toBe('food.log');
  });

  it.each(['settings/delete-account', 'i/unknown', 'i/nutrition.show?date=2999-01-01', 'nutrition?add=manual'])('drops %s', rest => {
    const { open, store } = setup(a);
    expect(open(rest, true)).toBe('/');
    expect(open(rest)).toBeNull();
    expect(store.takePending()).toBeNull();
  });

  it.each(['auth/callback?code=abc', `train/session/${id}`, 'nutrition?add=resume'])('passes %s through untouched, cold and warm', rest => {
    const { open, store } = setup(a);
    expect(open(rest, true)).toBe(`ownlevel-dev://${rest}`);
    expect(open(rest)).toBe(`ownlevel-dev://${rest}`);
    expect(store.takePending()).toBeNull();
  });

  it('never throws', () => {
    const { store } = setup(a);
    jest.spyOn(store, 'receive').mockImplementation(() => { throw new Error('boom'); });
    expect(redirectExternalUrl({ path: 'ownlevel-dev://i/food.log', initial: true }, store, { scheme: 'ownlevel-dev', today: '2026-12-16', devClient: false })).toBe('/');
  });
});

describe('delivery', () => {
  it('takes the same link once when iOS delivers it as launch URL and as event', () => {
    const { clock, open, store } = setup(a);
    open('i/food.log', true);
    expect(store.takePending()?.action).toBe('food.log');
    clock.now += DUPLICATE_WINDOW_MS - 1;
    open('i/food.log');
    expect(store.takePending()).toBeNull();
  });

  it('accepts the same link again when the person taps it later', () => {
    const { clock, open, store } = setup(a);
    open('i/food.log');
    store.takePending();
    clock.now += DUPLICATE_WINDOW_MS + 1;
    open('i/food.log');
    expect(store.takePending()?.action).toBe('food.log');
  });

  it('keeps one request: the newest one', () => {
    const { open, store } = setup(a);
    open('i/food.log');
    open('i/weight.log');
    expect(store.takePending()?.action).toBe('weight.log');
    expect(store.takePending()).toBeNull();
  });

  it('expires', () => {
    const { clock, open, store } = setup(a);
    open('i/food.log');
    clock.now += PENDING_TTL_MS + 1;
    expect(store.takePending()).toBeNull();
  });

  it('freezes the day of a dated action at reception, across midnight', () => {
    const { clock, open, store } = setup();
    open('i/weight.log', true);
    clock.today = '2026-12-17';
    store.setAuth(a);
    expect(store.takePending()?.date).toBe('2026-12-16');
  });

  it('gives no day to an action that is not about one', () => {
    const { open, store } = setup(a);
    open('i/train.resume');
    expect(store.takePending()?.date).toBeNull();
  });
});

describe('session and account', () => {
  it('waits while the session is being restored, then belongs to the restored account', () => {
    const { open, store } = setup();
    open(`i/food.log?saved=${id}`, true);
    expect(store.takePending()).toBeNull();
    store.setAuth(a);
    expect(store.takePending()).toMatchObject({ owner: 'a', params: { saved: id } });
  });

  it('waits while a retained session is unconfirmed', () => {
    const { open, store } = setup({ status: 'unconfirmed', userId: 'a' });
    open('i/food.log');
    expect(store.takePending()).toBeNull();
    store.setAuth(a);
    expect(store.takePending()?.action).toBe('food.log');
  });

  it('keeps only the action and its day for a link that arrived without a session', () => {
    const { open, store } = setup(out);
    open(`i/supplement.log?supplement=${id}&date=2026-12-10`);
    expect(store.takePending()).toBeNull();
    store.setAuth(b);
    expect(store.takePending()).toMatchObject({ action: 'supplement.log', owner: 'b', date: '2026-12-10', params: { date: '2026-12-10' } });
  });

  it('strips ids when the restore ends signed out', () => {
    const { open, store } = setup();
    open(`i/metric.log?metric=${id}`, true);
    store.setAuth(out);
    store.setAuth(a);
    expect(store.takePending()?.params).toEqual({});
  });

  it('strips in-process values that arrived without a session', () => {
    const { store } = setup(out);
    expect(requestIntegration('steps.log', { total: 9000 }, store)).toBe(true);
    store.setAuth(a);
    expect(store.takePending()?.params).toEqual({});
  });

  it.each([out, b])('discards a request of account a when auth becomes %p', next => {
    const { open, store } = setup(a);
    open('i/weight.log');
    store.setAuth(next);
    store.setAuth(a);
    expect(store.takePending()).toBeNull();
  });

  it('invalidates a resolution in flight on account change and on a newer request', () => {
    const { open, store } = setup(a);
    open('i/train.resume');
    const pending = store.takePending()!;
    const epoch = store.getEpoch();
    expect(store.isCurrent(epoch, pending)).toBe(true);
    open('i/food.log');
    expect(store.isCurrent(epoch, pending)).toBe(false);
    const second = store.getEpoch();
    store.setAuth(out);
    expect(store.isCurrent(second, pending)).toBe(false);
  });
});

describe('the request a destination screen consumes', () => {
  const request = { action: 'weight.log', date: '2026-12-16', params: { kg: 80.5 } } as const;

  it('is seen only by its own destination and completed once', () => {
    const { store } = setup(a);
    store.offer(request);
    expect(store.peek(['food.log'])).toBeNull();
    const waiting = store.peek(['weight.log'])!;
    expect(waiting.request).toEqual(request);
    store.complete(waiting.seq);
    expect(store.peek(['weight.log'])).toBeNull();
  });

  it('a late completion does not consume a newer request', () => {
    const { store } = setup(a);
    store.offer(request);
    const first = store.peek(['weight.log'])!;
    store.offer(request);
    store.complete(first.seq);
    expect(store.peek(['weight.log'])).not.toBeNull();
  });

  it('expires', () => {
    const { clock, store } = setup(a);
    store.offer(request);
    clock.now += REQUEST_TTL_MS + 1;
    expect(store.peek(['weight.log'])).toBeNull();
  });

  it.each([out, b])('does not survive %p', next => {
    const { store } = setup(a);
    store.offer(request);
    store.setAuth(next);
    store.setAuth(a);
    expect(store.peek(['weight.log'])).toBeNull();
  });

  it('is withdrawn by a newer link', () => {
    const { open, store } = setup(a);
    store.offer(request);
    open('i/food.log');
    expect(store.peek(['weight.log'])).toBeNull();
  });
});

describe('requestIntegration', () => {
  it('queues in-process values through the same validation', () => {
    const { store } = setup(a);
    expect(requestIntegration('weight.log', { kg: 80.5, account: 'b' }, store)).toBe(true);
    expect(store.takePending()?.params).toEqual({ kg: 80.5 });
  });

  it('refuses a future day', () => {
    const { store } = setup(a);
    expect(requestIntegration('weight.log', { date: '2999-01-01' }, store)).toBe(false);
    expect(store.takePending()).toBeNull();
  });
});

describe('authorization lost and recovered', () => {
  const unconfirmed: IntegrationAuth = { status: 'unconfirmed', userId: 'a' };
  const unknown: IntegrationAuth = { status: 'unknown' };
  const request = { action: 'weight.log', date: '2026-12-16', params: {} } as const;

  it.each([[[unconfirmed]], [[unknown]], [[unconfirmed, unknown]]])('a resolution started before %p stays invalid when the same account is confirmed again', between => {
    const { open, store } = setup(a);
    open('i/train.resume');
    const pending = store.takePending()!;
    const epoch = store.getEpoch();
    expect(store.isCurrent(epoch, pending)).toBe(true);
    between.forEach(auth => store.setAuth(auth));
    store.setAuth(a);
    expect(store.isCurrent(epoch, pending)).toBe(false);
  });

  it.each([[[unconfirmed]], [[unknown]], [[unconfirmed, unknown]]])('an offer made before %p does not come back', between => {
    const { store } = setup(a);
    store.offer(request);
    between.forEach(auth => store.setAuth(auth));
    store.setAuth(a);
    expect(store.peek(['weight.log'])).toBeNull();
  });

  it('a request that was not taken yet survives, with its parameters', () => {
    const { open, store } = setup(a);
    open(`i/food.log?saved=${id}`);
    store.setAuth(unconfirmed);
    store.setAuth(a);
    expect(store.takePending()).toMatchObject({ owner: 'a', params: { saved: id } });
  });

  it('and survives the retry of the session, which goes through unknown', () => {
    const { open, store } = setup(unconfirmed);
    open(`i/food.log?saved=${id}`);
    store.setAuth(unknown);
    expect(store.takePending()).toBeNull();
    store.setAuth(a);
    expect(store.takePending()).toMatchObject({ owner: 'a', params: { saved: id } });
  });

  it.each([[b], [out]])('but not a retry that ends as %p', end => {
    const { open, store } = setup(unconfirmed);
    open('i/food.log');
    store.setAuth(unknown);
    store.setAuth(end);
    expect(store.takePending()).toBeNull();
    store.setAuth(a);
    expect(store.takePending()).toBeNull();
  });

  it('a resolution that outlives the request is not current any more', () => {
    const { clock, open, store } = setup(a);
    open('i/train.resume');
    clock.now += PENDING_TTL_MS - 10;
    const pending = store.takePending()!;
    const epoch = store.getEpoch();
    clock.now += 11;
    expect(store.isCurrent(epoch, pending)).toBe(false);
  });
});
