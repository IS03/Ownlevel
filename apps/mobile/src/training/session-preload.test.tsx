/**
 * #814 · D9. A long press on a session row makes iOS preload `history/[id]` behind the preview. This runs the real expo-router
 * preload (not a mocked navigation) with a variant answer that is really waiting for confirmation in the device journal, and
 * counts what reaches the server: nothing until the session is actually opened, and then that same write, once.
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import { testDetail } from './active-session-test-fixtures';
import { readHistorySession } from '@/api/history-session';
import { HistorySessionRoute } from './history-session-screen';
import { SessionPreview } from './session-preview';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockClient = {
  read: jest.fn<(request: { path: string }) => Promise<unknown>>(),
  request: jest.fn<(request: { path: string; method: string; body?: unknown }) => Promise<unknown>>(),
};
jest.mock('@/api/provider', () => ({ useMobileApi: () => ({ client: mockClient }) }));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: 'user-1' } } }) }));

const detail = testDetail();
detail.session = { ...detail.session, status: 'completed', endedAt: '2026-09-30T13:05:00.000000+00:00' };
detail.exercises[0]!.payload.sets[0]!.isCompleted = true;
const SESSION = detail.session.id, EXERCISE = detail.exercises[0]!;
const KEY = `ownlevel.exercise-configuration.v1.user-1.${SESSION}`;
const pending = { contractVersion: 'training-exercise-configuration/1', sessionExerciseId: EXERCISE.id, expectedRevision: 0,
  value: { kind: 'recorded', label: 'Agarre neutro', source: 'entered', repeatedFrom: null }, idempotencyKey: 'synthetic:pending-1' };
const saved = { contractVersion: pending.contractVersion, sessionId: SESSION, sessionStatus: 'completed', items: [{ sessionExerciseId: EXERCISE.id,
  exerciseId: EXERCISE.exerciseId, revision: 1, value: { ...pending.value, recordedPhase: 'after_session' }, previous: null }] };

const writes = () => mockClient.request.mock.calls.map(([request]) => request).filter(request => request.method !== 'GET');
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 60)); });
const stored = async () => JSON.parse((await AsyncStorage.getItem(KEY))!) as { pending: unknown };
function open() {
  renderRouter({
    _layout: () => <OwnlevelThemeProvider initialMode="light"><Stack /></OwnlevelThemeProvider>,
    index: () => <Text>Historial</Text>,
    '(tabs)/train/history/[id]': HistorySessionRoute,
  }, { initialUrl: '/' });
  // renderRouter switches to fake timers; the journal and the reads here run on real ones.
  jest.useRealTimers();
}
const HREF = `/(tabs)/train/history/${SESSION}` as const;

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem(KEY, JSON.stringify({ version: 1, server: null, pending }));
  mockClient.read.mockReset().mockImplementation(async ({ path }) => path.includes('exercise-configurations') ? { status: 'ok', data: saved } : { status: 'unavailable', reason: 'network', meta: {} });
  mockClient.request.mockReset().mockImplementation(async ({ method }) => method === 'GET'
    ? { status: 'ok', data: detail, meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } } : { status: 'ok', data: saved });
});

describe('#814 · D9: preloading a session writes nothing', () => {
  it('neither the preload nor opening and closing the preview sends the pending answer', async () => {
    open();
    await act(async () => { router.prefetch(HREF); });
    await settle();
    const preview = render(<SessionPreview client={mockClient as never} sessionId={SESSION} />, { wrapper: OwnlevelThemeProvider });
    await settle();
    preview.unmount();
    await settle();
    expect(writes()).toEqual([]);
    expect(mockClient.read.mock.calls.filter(([request]) => request.path.includes('exercise-configurations'))).toEqual([]);
    expect((await stored()).pending).toEqual(pending);
    // Cancelling the preview and then tapping the row is a normal entry: the same write goes out, once.
    await act(async () => { router.push(HREF); });
    await settle();
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({ body: pending });
  });

  it('preloads the whole screen of a session already read, still without writing', async () => {
    await readHistorySession(mockClient as never, SESSION);
    open();
    await act(async () => { router.prefetch(HREF); });
    await settle();
    expect(writes()).toEqual([]);
    expect((await stored()).pending).toEqual(pending);
    await act(async () => { router.navigate(HREF); });
    await settle();
    expect(writes()).toHaveLength(1);
  });

  it('opening the preloaded session recovers that same write, once', async () => {
    open();
    await act(async () => { router.prefetch(HREF); });
    await settle();
    await act(async () => { router.navigate(HREF); });
    await settle();
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({ method: 'PATCH', path: `/api/mobile/v1/training/sessions/${SESSION}/exercise-configurations`, body: pending });
    expect((await stored()).pending).toBeNull();
    // Leaving and coming back resends nothing.
    await act(async () => { router.back(); });
    await settle();
    await act(async () => { router.navigate(HREF); });
    await settle();
    expect(writes()).toHaveLength(1);
  });

  it('without a preload, the recovery is the usual one', async () => {
    open();
    await act(async () => { router.push(HREF); });
    await settle();
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({ method: 'PATCH', body: pending });
  });
});
