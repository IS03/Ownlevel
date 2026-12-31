/**
 * #1049. From the tap on start to the active session with the real router, start flow, session screen and controller:
 * what the person can see at each moment, and what reaches the server.
 */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Slot, useRouter } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Pressable, Text } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import TrainLayout from '../../app/(tabs)/train/_layout';
import { ActiveSessionBridgeScreen } from './active-session-bridge-screen';
import { testDetail } from './active-session-test-fixtures';
import { sessionStartCover } from './session-start-cover';
import { SessionStartCoverHost } from './session-start-cover-host';
import { useSessionStarter } from './use-session-starter';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
// The router's testing library replaces the reanimated mock: drag and swipe have their own tests.
jest.mock('./session-native-interactions', () => {
  const Plain = ({ children }: { children?: React.ReactNode }) => children ?? null;
  const { createContext } = jest.requireActual<typeof import('react')>('react');
  return { SessionDragScrollContext: createContext(null), NativeReorderList: Plain, NativeReorderItem: Plain, NativeSwipeActions: Plain, NativeDragHandle: Plain, closeSwipeOnScroll: () => undefined };
});
const mockRequest = jest.fn<(request: { path: string; method: string; body?: { idempotencyKey?: string } }) => Promise<unknown>>();
const mockRead = jest.fn<(request: { path: string }) => Promise<unknown>>();
const mockClient = { request: mockRequest, read: mockRead };
jest.mock('@/api/provider', () => ({ useMobileApi: () => ({ client: mockClient }) }));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: 'user-1' } } }) }));

const detail = testDetail(), SESSION = detail.session.id, NAME = detail.exercises[0]!.nameSnapshot;
const started = { id: SESSION, routineId: null, name: detail.session.name, logDate: '2026-12-30', startedAt: '2026-12-30T12:00:00Z' };
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' }, off = { status: 'unavailable', reason: 'network', meta };
const ok = (data: unknown) => ({ status: 'ok', data, meta });
const posts = () => mockRequest.mock.calls.filter(([request]) => request.method === 'POST' && request.path.endsWith('/training/sessions'));
const details = () => mockRequest.mock.calls.filter(([request]) => request.method === 'GET' && request.path.includes(`/sessions/${SESSION}?`));
const pause = (ms: number) => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)); });
let answerDetail: (value: unknown) => void;

function Entrenar() {
  const router = useRouter();
  const starter = useSessionStarter({ onSession: id => router.replace(`/train/session/${id}`) });
  return <><Text>Entrenar intermedio</Text><Pressable onPress={() => starter.start({ free: true })}><Text>Empezar</Text></Pressable>{starter.element}</>;
}
function open() {
  renderRouter({
    _layout: () => <OwnlevelThemeProvider initialMode="light"><Slot /><SessionStartCoverHost /></OwnlevelThemeProvider>,
    'train/_layout': TrainLayout, 'train/index': Entrenar, 'train/session/[id]': ActiveSessionBridgeScreen,
  }, { initialUrl: '/train' });
  jest.useRealTimers(); // renderRouter fakes them; storage and the cover run on real ones here.
}
const hidden = { includeHiddenElements: true };
const covered = () => !!screen.queryByTestId('session-starting-opaque');

beforeEach(async () => {
  await AsyncStorage.clear();
  sessionStartCover.reset();
  mockRead.mockReset().mockImplementation(async ({ path }) => path.includes('/training?') ? ok({ activeSession: ok(null), calendar: ok({ month: '2026-12', days: [] }) })
    : path.includes('/training/routines') ? ok({ routines: ok([]), initialPlan: ok({ imported: true, routinesFound: 0 }) }) : off);
  const read = new Promise(resolve => { answerDetail = resolve; });
  mockRequest.mockReset().mockImplementation(async ({ method, path }) => method === 'POST' && path.endsWith('/training/sessions') ? ok({ status: 'started', session: started })
    : path.includes(`/sessions/${SESSION}?`) ? read : off);
});
afterEach(() => { act(() => sessionStartCover.reset()); });

describe('#1049: from starting to the active session', () => {
  it('stays covered while the session loads and uncovers it complete, with one start and one detail read', async () => {
    open();
    const button = screen.getByText('Empezar');
    fireEvent.press(button);
    expect(screen.queryByText('Empezar')).toBeNull(); // VoiceOver only finds the cover from here on.
    fireEvent.press(button);
    await waitFor(() => expect(covered()).toBe(true));
    // Slow network: the session is mounted behind, still with nothing to show, and the person only sees "Iniciando…".
    await waitFor(() => expect(screen.getByTestId('active-session-loading', hidden)).toBeTruthy());
    expect(screen.queryByText('Entrenar intermedio', hidden)).toBeNull();
    await pause(300);
    expect(covered()).toBe(true);
    await act(async () => { answerDetail(ok(detail)); });
    await waitFor(() => expect(covered()).toBe(false));
    expect(screen.getByTestId('active-session-ready')).toBeTruthy();
    expect(screen.getByText(NAME)).toBeTruthy();
    expect(posts()).toHaveLength(1);
    expect(details()).toHaveLength(1);
  });

  it('a session whose detail cannot be read is uncovered with its retry, and nothing is started again', async () => {
    open();
    fireEvent.press(screen.getByText('Empezar'));
    await waitFor(() => expect(screen.getByTestId('active-session-loading', hidden)).toBeTruthy());
    await act(async () => { answerDetail(off); });
    await waitFor(() => expect(covered()).toBe(false));
    expect(screen.getByTestId('active-session-unavailable')).toBeTruthy();
    expect(posts()).toHaveLength(1);
  });
});
