import { describe, expect, it, jest } from '@jest/globals';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { MobileApiReadResult } from '@/api/results';
import { useRead } from './use-read';

jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));

type Result = MobileApiReadResult<string>;
const ok = (data: string): Result => ({ status: 'ok', data, meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } });
const failed = (httpStatus: number | null, reason: 'auth' | 'network' | 'timeout' | 'server'): Result =>
  ({ status: 'unavailable', reason, meta: { durationMs: 1, httpStatus, outcome: 'unavailable' } });
const denials: [string, Result][] = [
  ['auth_required', { status: 'auth_required', meta: { durationMs: 1, httpStatus: null, outcome: 'auth_required' } }],
  ['unauthorized', { status: 'unauthorized', meta: { durationMs: 1, httpStatus: 401, outcome: 'unauthorized' } }],
  ['401 con revalidación fallida', failed(401, 'auth')],
  ['403', failed(403, 'server')],
];
const outages: [string, Result][] = [
  ['red', failed(null, 'network')], ['timeout', failed(null, 'timeout')], ['5xx', failed(503, 'server')], ['sin token', failed(null, 'auth')],
];
async function setup() {
  const loader = jest.fn<(signal: AbortSignal) => Promise<Result>>().mockResolvedValue(ok('protegido'));
  const hook = await renderHook(() => useRead(loader));
  await waitFor(() => expect(hook.result.current.state).toMatchObject({ status: 'ready', data: 'protegido' }));
  return { loader, hook };
}

describe('useRead', () => {
  it.each(denials)('%s oculta la lectura retenida', async (_name, denial) => {
    const { loader, hook } = await setup();
    loader.mockResolvedValueOnce(denial);
    await act(() => hook.result.current.reload());
    expect(hook.result.current.state).toEqual({ status: 'unavailable' });
  });
  it.each(outages)('%s conserva la lectura retenida, marcada', async (_name, outage) => {
    const { loader, hook } = await setup();
    loader.mockResolvedValueOnce(outage);
    await act(() => hook.result.current.reload());
    expect(hook.result.current.state).toEqual({ status: 'ready', data: 'protegido', refreshing: false, stale: true });
  });
  it('después de una denegación, un fallo de red no la trae de vuelta y una lectura autorizada sí', async () => {
    const { loader, hook } = await setup();
    loader.mockResolvedValueOnce(failed(401, 'auth'));
    await act(() => hook.result.current.reload());
    loader.mockResolvedValueOnce(failed(null, 'network'));
    await act(() => hook.result.current.reload());
    expect(hook.result.current.state).toEqual({ status: 'unavailable' });
    loader.mockResolvedValueOnce(ok('nuevo'));
    await act(() => hook.result.current.reload());
    expect(hook.result.current.state).toMatchObject({ status: 'ready', data: 'nuevo' });
  });
  it('una respuesta tardía anterior a la denegación no restaura los datos', async () => {
    const { loader, hook } = await setup();
    let late!: (value: Result) => void;
    loader.mockReturnValueOnce(new Promise<Result>(resolve => { late = resolve; }));
    let first!: Promise<void>;
    await act(() => { first = hook.result.current.reload(); });
    loader.mockResolvedValueOnce(failed(401, 'auth'));
    await act(() => hook.result.current.reload());
    await act(async () => { late(ok('tardío')); await first; });
    expect(hook.result.current.state).toEqual({ status: 'unavailable' });
  });
  it('not_found sigue siendo un estado propio', async () => {
    const loader = async () => ({ status: 'not_found' as const, message: 'no está', meta: { durationMs: 1, httpStatus: 404, outcome: 'not_found' as const } });
    const hook = await renderHook(() => useRead<string>(loader));
    await waitFor(() => expect(hook.result.current.state).toEqual({ status: 'not_found' }));
  });
});
