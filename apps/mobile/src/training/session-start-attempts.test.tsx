/**
 * #1049. A start that lost its screen or its account can still get an answer: it must not touch the start that came after it.
 * Every answer is a promise the test resolves by hand, so the order of events is always the one written here.
 */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, type RenderAPI } from '@testing-library/react-native';
import { Fragment } from 'react';
import { AccessibilityInfo, Alert, Pressable, Text } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import { COVER_LIMIT_MS, COVER_NAVIGATE_MS, sessionStartCover } from './session-start-cover';
import { SessionStartCoverHost } from './session-start-cover-host';
import { useSessionStarter } from './use-session-starter';

type Post = { client: unknown; key: string; answer: (value: unknown) => void };
type Detail = { client: unknown; id: string };
let mockPosts: Post[] = [], mockDetails: Detail[] = [];
const mockNewClient = () => {
  const client = { request: ({ path }: { path: string }) => { mockDetails.push({ client, id: /sessions\/([^?]+)/.exec(path)![1]! }); return new Promise(() => undefined); } };
  return client;
};
let mockClient: ReturnType<typeof mockNewClient> | null;
const mockActive = jest.fn<() => Promise<unknown>>();
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/api', () => ({
  useApiResource: (jest.requireActual('@/api/resource') as typeof import('@/api/resource')).useApiResource,
  useMobileApi: () => ({ client: mockClient }),
  fetchMobileTraining: () => mockActive(),
  fetchMobileTrainingRoutines: async () => ({ status: 'ok', data: { routines: { status: 'ok', data: [] } }, meta: {} }),
  startMobileTrainingSession: (client: unknown, { idempotencyKey }: { idempotencyKey: string }) =>
    new Promise(answer => { mockPosts.push({ client, key: idempotencyKey, answer }); }),
}));

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
const session = (id: string) => ({ id, routineId: null, name: 'Libre', logDate: '2026-12-31', startedAt: '2026-12-31T12:00:00Z' });
const started = (id: string) => ({ status: 'ok', data: { status: 'started', session: session(id) }, meta: {} });
const exists = (id: string) => ({ status: 'conflict', code: 'ACTIVE_SESSION_EXISTS', data: { status: 'active', session: session(id) }, message: '', meta: {} });
const off = { status: 'unavailable', reason: 'network', meta: {} };
const active = (data: unknown = null) => ({ status: 'ok', data: { activeSession: { status: 'ok', data }, calendar: { status: 'ok', data: { month: '2026-12', days: [] } } }, meta: {} });

const navigate = jest.fn();
function Origin({ name }: { name: string }) {
  const starter = useSessionStarter({ onSession: id => navigate(name, id) });
  return <><Pressable onPress={() => starter.start({ free: true })}><Text>{name}</Text></Pressable>{starter.element}</>;
}
/** The host outlives the screens and also a sign-out, as in the root layout; a direct account change recreates it (`account`). */
const app = (origins: string[], account = 'one') => <OwnlevelThemeProvider initialMode="light">
  <Fragment key={account}>{origins.map(name => <Origin key={name} name={name} />)}<SessionStartCoverHost /></Fragment>
</OwnlevelThemeProvider>;
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });
const tick = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });
const start = async (view: RenderAPI, name: string) => { fireEvent.press(view.getByText(name)); await settle(); };
const answer = async (post: Post, value: unknown) => { post.answer(value); await settle(); };
const phase = () => sessionStartCover.getSnapshot().phase;
const alerts = () => (Alert.alert as unknown as jest.Mock).mock.calls as [string, string | undefined, { text: string; onPress: () => void }[]][];

/** A is waiting for its answer when its screen leaves; then B starts. */
async function pendingAThenB() {
  const view = render(app(['A']));
  await start(view, 'A');
  expect(mockPosts).toHaveLength(1);
  view.rerender(app(['B']));
  expect(phase()).toBe('idle');
  await start(view, 'B');
  expect(mockPosts).toHaveLength(2);
  expect(phase()).toBe('starting');
  return { view, a: mockPosts[0]!, b: mockPosts[1]! };
}
/** From here on B goes on as if A had never existed. */
async function expectOnlyB(b: Post) {
  await answer(b, started(B));
  await tick(COVER_NAVIGATE_MS);
  expect(navigate.mock.calls).toEqual([['B', B]]);
  expect(mockDetails).toEqual([{ client: b.client, id: B }]);
  expect(sessionStartCover.getSnapshot()).toMatchObject({ phase: 'opening', sessionId: B });
  expect(alerts()).toEqual([]);
}

beforeEach(() => {
  jest.useFakeTimers();
  mockPosts = []; mockDetails = []; mockClient = mockNewClient(); navigate.mockReset();
  mockActive.mockReset().mockImplementation(async () => active());
  jest.spyOn(Alert, 'alert').mockReset().mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockReset().mockImplementation(() => undefined);
});
afterEach(() => { act(() => sessionStartCover.reset()); jest.useRealTimers(); });

describe('#1049: a late start never touches the one that came after it', () => {
  it.each([['its session', started(A)], ['a session in progress', exists(A)], ['no connection', off]])('A answers %s while B waits for its own', async (_name, late) => {
    const { a, b } = await pendingAThenB();
    await answer(a, late);
    expect(phase()).toBe('starting');
    expect(mockDetails).toEqual([]);
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalledWith('Ya tenés una sesión en curso.');
    await expectOnlyB(b);
  });

  it('A answers while B is opening: the detail on its way and the navigation are still those of B', async () => {
    const { a, b } = await pendingAThenB();
    await answer(b, started(B));
    await tick(COVER_NAVIGATE_MS - 1);
    await answer(a, started(A));
    expect(sessionStartCover.takeDetail(mockClient as never, A)).toBeNull();
    await tick(1);
    expect(navigate.mock.calls).toEqual([['B', B]]);
    expect(mockDetails).toEqual([{ client: b.client, id: B }]);
    act(() => sessionStartCover.reveal(A));
    expect(phase()).toBe('opening');
    expect(sessionStartCover.takeDetail(mockClient as never, B)).not.toBeNull();
  });

  it('A answers after B finished: nothing opens on its own', async () => {
    const { a, b } = await pendingAThenB();
    await answer(b, started(B)); await tick(COVER_NAVIGATE_MS); act(() => sessionStartCover.reveal(B));
    await answer(a, started(A)); await tick(COVER_LIMIT_MS);
    expect(phase()).toBe('idle');
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(mockDetails).toHaveLength(1);
  });

  // A native alert stays on screen even after the screen that asked for it is gone.
  it.each([
    ['No pudimos iniciar el entrenamiento', 'Cancelar'], ['No pudimos iniciar el entrenamiento', 'Reintentar'],
    ['Ya tenés una sesión en curso', 'Cancelar'], ['Ya tenés una sesión en curso', 'Continuar'],
    ['No pudimos verificar tu sesión', 'Cancelar'], ['No pudimos verificar tu sesión', 'Reintentar'],
  ])('the alert A left behind (%s · %s) does nothing to B', async (title, label) => {
    if (title.startsWith('No pudimos verificar')) mockActive.mockResolvedValueOnce(off);
    if (title.startsWith('Ya')) mockActive.mockResolvedValueOnce(active(session(A)));
    const view = render(app(['A']));
    await start(view, 'A');
    if (title.startsWith('No pudimos iniciar')) await answer(mockPosts[0]!, off);
    expect(alerts().at(-1)![0]).toBe(title);
    const button = alerts().at(-1)![2].find(item => item.text === label)!;
    view.rerender(app(['B']));
    await start(view, 'B');
    const posts = mockPosts.length, reads = mockActive.mock.calls.length;
    (Alert.alert as unknown as jest.Mock).mockClear();
    act(() => button.onPress()); await settle();
    expect(phase()).toBe('starting');
    expect(mockPosts).toHaveLength(posts); // no second start
    expect(mockActive).toHaveBeenCalledTimes(reads);
    await expectOnlyB(mockPosts.at(-1)!);
  });

  it('while its screen is there A still excludes any other start', async () => {
    const view = render(app(['A', 'B']));
    await start(view, 'A'); await start(view, 'B');
    expect(mockPosts).toHaveLength(1);
    await answer(mockPosts[0]!, off);
    await start(view, 'B');
    expect(mockPosts).toHaveLength(1);
    act(() => alerts().at(-1)![2].find(item => item.text === 'Reintentar')!.onPress()); await settle();
    expect(mockPosts.map(post => post.key)).toEqual([mockPosts[0]!.key, mockPosts[0]!.key]);
  });
});

describe('#1049: signing out or changing accounts with a start on its way', () => {
  const signOut = (view: RenderAPI, origins: string[]) => { mockClient = null; view.rerender(app(origins)); };

  it('signed out while waiting: the answer opens nothing, and the next account starts its own', async () => {
    const view = render(app(['A']));
    await start(view, 'A');
    signOut(view, []);
    expect(phase()).toBe('idle');
    await answer(mockPosts[0]!, started(A)); await tick(COVER_LIMIT_MS);
    expect(navigate).not.toHaveBeenCalled(); expect(mockDetails).toEqual([]);
    mockClient = mockNewClient(); view.rerender(app(['B']));
    await start(view, 'B');
    expect(mockPosts[1]!.client).toBe(mockClient);
    await expectOnlyB(mockPosts[1]!);
  });

  it('signed out while opening: it uncovers at once, does not navigate and forgets the detail', async () => {
    const view = render(app(['A'])), client = mockClient;
    await start(view, 'A'); await answer(mockPosts[0]!, started(A));
    expect(phase()).toBe('opening');
    signOut(view, []);
    expect(phase()).toBe('idle');
    expect(view.queryByTestId('session-starting')).toBeNull();
    expect(sessionStartCover.takeDetail(client as never, A)).toBeNull();
    await tick(COVER_LIMIT_MS);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('straight to another account: the late answer of the first one never reaches the start of the second', async () => {
    const view = render(app(['A']));
    await start(view, 'A');
    const first = mockClient;
    mockClient = mockNewClient(); view.rerender(app(['B'], 'two'));
    expect(phase()).toBe('idle');
    await start(view, 'B');
    await answer(mockPosts[0]!, started(A));
    expect(phase()).toBe('starting');
    expect(mockPosts.map(post => post.client)).toEqual([first, mockClient]);
    await expectOnlyB(mockPosts[1]!);
  });

  it('straight to another account while opening: the screens of the second one start uncovered', async () => {
    const view = render(app(['A']));
    await start(view, 'A'); await answer(mockPosts[0]!, started(A));
    mockClient = mockNewClient(); view.rerender(app(['B'], 'two'));
    expect(phase()).toBe('idle');
    await tick(COVER_LIMIT_MS);
    expect(navigate).not.toHaveBeenCalled();
  });
});
