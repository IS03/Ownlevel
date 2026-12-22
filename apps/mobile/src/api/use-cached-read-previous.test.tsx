import { act, renderHook } from '@testing-library/react-native';
import { expect, it, jest } from '@jest/globals';
import type { MobileApiClient } from '@/api/client';
import type { MobileApiReadResult } from '@/api/results';
import { clearConfirmedReads, confirmedReads, scopedReadKey, type ReadFamily } from '@/api/confirmed-read-cache';
import { useCachedRead } from '@/api/use-cached-read';
import { nutritionToday } from '@/nutrition/day-format';

jest.mock('expo-router', () => ({ useFocusEffect: (callback: () => void | (() => void)) => {
  jest.requireActual<typeof import('react')>('react').useEffect(callback, [callback]);
} }));

type Result = MobileApiReadResult<string>;
type Props = { client: MobileApiClient | null; family?: ReadFamily; period: string; scope?: string; keep?: boolean };
const meta = (httpStatus: number) => ({ durationMs: 1, httpStatus, outcome: 'ok' as const });
const ok = (data: string): Result => ({ status: 'ok', data, meta: meta(200) });
const denied = (status: 'auth_required' | 'unauthorized') => ({ status, meta: { ...meta(status === 'auth_required' ? 401 : 403), outcome: status } }) as Extract<Result, { status: 'auth_required' | 'unauthorized' }>;
const failed = { status: 'unavailable', reason: 'network', meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' } } as Result;

/** Every read waits until the test settles it, by «client/family/period». */
function setup(initial: Partial<Props> = {}) {
  const pending = new Map<string, (result: Result) => void>();
  const names = new Map<MobileApiClient | null, string>();
  const account = (name: string) => { const client = {} as MobileApiClient; names.set(client, name); return client; };
  const a = account('a'), b = account('b');
  const view = renderHook(({ client, family = 'body', period, scope, keep = true }: Props) => useCachedRead<string>(client, family, period,
    c => new Promise(resolve => pending.set(`${names.get(c)}/${family}/${period}`, resolve)), { keepPrevious: keep, previousScope: scope }),
  { initialProps: { client: a, period: '7', ...initial } as Props });
  const settle = (key: string, result: Result) => act(async () => { pending.get(key)!(result); });
  const shown = () => ({ data: view.result.current.data, isPrevious: view.result.current.isPrevious, status: view.result.current.state.status });
  return { a, b, view, settle, shown };
}

it('keeps the previous period, marked, until the new one lands', async () => {
  const { a, view, settle, shown } = setup();
  expect(shown()).toEqual({ data: undefined, isPrevious: false, status: 'loading' });
  await settle('a/body/7', ok('siete'));
  view.rerender({ client: a, period: '30' });
  expect(shown()).toEqual({ data: 'siete', isPrevious: true, status: 'loading' });
  await settle('a/body/30', ok('treinta'));
  expect(shown()).toEqual({ data: 'treinta', isPrevious: false, status: 'ready' });
});
it('without the option it behaves as always: a new key has no data', async () => {
  const { a, view, settle, shown } = setup({ keep: false });
  await settle('a/body/7', ok('siete'));
  view.rerender({ client: a, period: '30', keep: false });
  expect(shown()).toEqual({ data: undefined, isPrevious: false, status: 'loading' });
});
it('keeps the last confirmed one across two quick changes', async () => {
  const { a, view, settle, shown } = setup();
  await settle('a/body/7', ok('siete'));
  view.rerender({ client: a, period: '30' }); view.rerender({ client: a, period: '90' });
  expect(shown()).toEqual({ data: 'siete', isPrevious: true, status: 'loading' });
});
it.each(['auth_required', 'unauthorized'] as const)('drops it when the new key is denied (%s), and asking again does not bring it back', async status => {
  const { a, view, settle, shown } = setup();
  await settle('a/body/7', ok('siete'));
  view.rerender({ client: a, period: '30' });
  await settle('a/body/30', denied(status));
  expect(shown()).toEqual({ data: undefined, isPrevious: false, status });
  act(() => { void view.result.current.refresh(); });
  expect(shown()).toEqual({ data: undefined, isPrevious: false, status: 'loading' });
});
it('drops it when another read of the screen is denied, on the new key or on the kept one', async () => {
  const first = setup();
  await first.settle('a/body/7', ok('siete'));
  first.view.rerender({ client: first.a, period: '30' });
  act(() => first.view.result.current.revoke(denied('unauthorized')));
  expect(first.shown()).toEqual({ data: undefined, isPrevious: false, status: 'unauthorized' });

  const second = setup();
  await second.settle('a/body/7', ok('siete'));
  second.view.rerender({ client: second.a, period: '30' });
  const cache = confirmedReads(second.a);
  const kept = cache.get<string>('body', scopedReadKey('7', nutritionToday()), async () => ok('x'));
  act(() => cache.deny(kept, denied('auth_required')));
  expect(second.shown()).toEqual({ data: undefined, isPrevious: false, status: 'loading' });
});
it('drops it when the new key comes back unavailable with HTTP 401 or 403', async () => {
  for (const httpStatus of [401, 403]) {
    const { a, view, settle, shown } = setup();
    await settle('a/body/7', ok('siete'));
    view.rerender({ client: a, period: '30' });
    await settle('a/body/30', { ...failed, meta: { ...failed.meta, httpStatus } });
    expect(shown()).toMatchObject({ data: undefined, isPrevious: false });
    view.unmount();
  }
});
it('shows the error of the new key, never the previous period as if it were current', async () => {
  const { a, view, settle, shown } = setup();
  await settle('a/body/7', ok('siete'));
  view.rerender({ client: a, period: '30' });
  await settle('a/body/30', failed);
  expect(shown()).toEqual({ data: undefined, isPrevious: false, status: 'unavailable' });
  act(() => { void view.result.current.refresh(); });
  expect(shown()).toEqual({ data: undefined, isPrevious: false, status: 'loading' });
});
it('drops it on sign-out and on another account, from the first render', async () => {
  const { a, b, view, settle, shown } = setup();
  await settle('a/body/7', ok('siete'));
  view.rerender({ client: null, period: '30' });
  expect(shown()).toMatchObject({ data: undefined, isPrevious: false });
  await act(async () => { clearConfirmedReads(a); });
  view.rerender({ client: a, period: '30' });
  expect(shown()).toMatchObject({ data: undefined, isPrevious: false });
  await settle('a/body/30', ok('treinta'));
  view.rerender({ client: b, period: '7' });
  expect(shown()).toEqual({ data: undefined, isPrevious: false, status: 'loading' });
});
it('drops it when the family or its subject changes', async () => {
  const { a, view, settle, shown } = setup();
  await settle('a/body/7', ok('siete'));
  view.rerender({ client: a, family: 'training', period: '30' });
  expect(shown()).toMatchObject({ data: undefined, isPrevious: false });
  await settle('a/training/30', ok('entrenos'));
  view.rerender({ client: a, family: 'training', period: '7', scope: 'otro' });
  expect(shown()).toMatchObject({ data: undefined, isPrevious: false });
});
