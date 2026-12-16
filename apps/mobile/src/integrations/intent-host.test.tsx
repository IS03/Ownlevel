import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import { createElement } from 'react';
import { Alert } from 'react-native';

import type { MobileAuthState } from '@/auth/state';
import { IntegrationIntentHost } from './intent-host';
import { useBlocksExternalEntry } from './open-surfaces';
import { IntegrationStore, PENDING_TTL_MS } from './store';

const mockNavigate = jest.fn();
let mockPathname = '/home';
let mockAuth: MobileAuthState = { status: 'BOOTSTRAPPING' };
const mockRequest = jest.fn();
const mockRead = jest.fn();
const mockClient = { request: mockRequest, read: mockRead };
jest.mock('expo-router', () => ({ usePathname: () => mockPathname, useRouter: () => mockRouter }));
const mockRouter = { navigate: mockNavigate };
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ state: mockAuth }) }));
const mockTraining = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockRoutine = jest.fn<(...args: unknown[]) => Promise<unknown>>();
jest.mock('@/api', () => ({
  useMobileApi: () => ({ client: mockClient }),
  fetchMobileTraining: (...args: unknown[]) => mockTraining(...args),
  fetchRoutineDetail: (...args: unknown[]) => mockRoutine(...args),
}));

const signedIn = (id: string) => ({ status: 'SIGNED_IN', session: { user: { id } } }) as unknown as MobileAuthState;
const sessionId = '7a0e6f1b-2c3d-4e5f-8a9b-0c1d2e3f4a5b';
const routineId = '3f1c2a9e-5b7d-4c21-9e44-0a6b8d2f1c33';
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' };
const active = (session: { id: string } | null) => ({ status: 'ok', meta, data: { activeSession: { status: 'ok', data: session }, calendar: {} } });
const routine = (isActive: boolean) => ({ status: 'ok', meta, data: { kind: 'detail', detail: { routine: { isActive } } } });

let store: IntegrationStore;
let alert: { mockRestore: () => void };
const host = () => createElement(IntegrationIntentHost, { store });
const settle = () => new Promise<void>(resolve => { setTimeout(resolve, 0); });
const flush = () => act(settle);
async function mounted() {
  const view = await render(host());
  await flush();
  return view;
}
async function receive(...args: Parameters<IntegrationStore['receive']>) {
  await act(async () => { store.receive(...args); await settle(); });
}

beforeEach(() => {
  jest.clearAllMocks();
  store = new IntegrationStore(() => Date.now(), () => '2026-12-16');
  mockPathname = '/home';
  mockAuth = signedIn('a');
  mockTraining.mockResolvedValue(active(null));
  mockRoutine.mockResolvedValue(routine(true));
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => alert.mockRestore());

describe('destinations', () => {
  const direct: [Parameters<IntegrationStore['receive']>[0], string][] = [
    ['food.log', '/(tabs)/nutrition'], ['supplement.log', '/(tabs)/nutrition'], ['nutrition.show', '/(tabs)/nutrition'],
    ['weight.log', '/(tabs)/progress/trends/body'],
    ['metric.log', '/(tabs)/progress/metrics'], ['water.log', '/(tabs)/progress/metrics'],
    ['steps.log', '/(tabs)/progress/metrics'], ['sleep.log', '/(tabs)/progress/metrics'],
  ];
  it.each(direct)('%s opens %s and asks that screen for its form', async (action, href) => {
    await mounted();
    await receive(action, {});
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith(href);
    expect(store.peek([action as 'food.log'])?.request).toEqual({ action, date: '2026-12-16', params: {} });
  });

  it('train.resume opens the session the server says is active', async () => {
    mockTraining.mockResolvedValue(active({ id: sessionId }));
    await mounted();
    await receive('train.resume', {});
    expect(mockNavigate).toHaveBeenCalledWith(`/(tabs)/train/session/${sessionId}`);
  });

  it('train.resume without a session opens Entrenar and says so', async () => {
    await mounted();
    await receive('train.resume', {});
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/train');
    expect(alert).toHaveBeenCalledWith('No tenés ningún entrenamiento en curso.');
  });

  const failures: [string, () => unknown][] = [
    ['a network failure', () => mockTraining.mockResolvedValue({ status: 'unavailable', reason: 'network', meta })],
    ['a 401', () => mockTraining.mockResolvedValue({ status: 'unauthorized', meta })],
    ['a failed section', () => mockTraining.mockResolvedValue({ status: 'ok', meta, data: { activeSession: { status: 'unavailable' } } })],
    ['a throw', () => mockTraining.mockRejectedValue(new Error('boom'))],
  ];
  it.each(failures)('train.resume with %s opens Entrenar without claiming there is no session', async (_name, arrange) => {
    arrange();
    await mounted();
    await receive('train.resume', {});
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/train');
    expect(alert).not.toHaveBeenCalled();
  });

  it('train.start without a routine asks Entrenar for the sheet', async () => {
    await mounted();
    await receive('train.start', {});
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/train');
    expect(store.peek(['train.start'])).not.toBeNull();
  });

  it('train.start with an own active routine opens that routine, where the person starts it', async () => {
    await mounted();
    await receive('train.start', { routine: routineId });
    expect(mockNavigate).toHaveBeenCalledWith(`/(tabs)/train/routines/${routineId}`);
    expect(store.peek(['train.start'])).toBeNull();
  });

  const unusable: [string, unknown][] = [
    ['foreign or deleted', { status: 'ok', meta, data: { kind: 'not_found' } }],
    ['archived', routine(false)],
    ['unreadable', { status: 'unavailable', reason: 'network', meta }],
  ];
  it.each(unusable)('train.start with a %s routine falls back to the sheet', async (_name, result) => {
    mockRoutine.mockResolvedValue(result);
    await mounted();
    await receive('train.start', { routine: routineId });
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/train');
    expect(store.peek(['train.start'])?.request.params).toEqual({});
  });

  it('train.start with a session already running offers to continue it', async () => {
    mockTraining.mockResolvedValue(active({ id: sessionId }));
    await mounted();
    await receive('train.start', {});
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/train');
    expect(store.peek(['train.start'])).toBeNull();
    expect(alert).toHaveBeenCalledWith('Ya tenés un entrenamiento en curso. Podés continuarlo desde acá.');
  });

  it('train.start does not push a sheet when it cannot know whether a session is running', async () => {
    mockTraining.mockResolvedValue({ status: 'unavailable', reason: 'network', meta });
    await mounted();
    await receive('train.start', {});
    expect(store.peek(['train.start'])).toBeNull();
    expect(alert).not.toHaveBeenCalled();
  });

  it('never calls the API client itself: only the two reads above', async () => {
    await mounted();
    for (const [action] of direct) await receive(action, {});
    await receive('train.resume', {});
    await receive('train.start', { routine: routineId });
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockRead).not.toHaveBeenCalled();
  });
});

describe('session', () => {
  it('cold start: waits for the restored session and for the app to leave the entry route', async () => {
    mockAuth = { status: 'BOOTSTRAPPING' };
    mockPathname = '/';
    store.receive('food.log', {});
    const view = await mounted();
    expect(mockNavigate).not.toHaveBeenCalled();
    mockAuth = signedIn('a');
    await view.rerender(host());
    await flush();
    expect(mockNavigate).not.toHaveBeenCalled();
    mockPathname = '/home';
    await view.rerender(host());
    await flush();
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  it('signed out: waits through the login and opens the action without the id it came with', async () => {
    mockAuth = { status: 'SIGNED_OUT' };
    mockPathname = '/sign-in';
    const view = await mounted();
    await receive('food.log', { saved: routineId });
    mockAuth = { status: 'SIGNING_IN' };
    await view.rerender(host());
    mockAuth = signedIn('b');
    mockPathname = '/home';
    await view.rerender(host());
    await flush();
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(store.peek(['food.log'])?.request.params).toEqual({});
  });

  it('does not resolve while the retained session is unconfirmed', async () => {
    mockAuth = { status: 'TRANSIENT_ERROR', message: 'x', session: { user: { id: 'a' } } } as unknown as MobileAuthState;
    await mounted();
    await receive('food.log', {});
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('logout discards what was waiting', async () => {
    mockPathname = '/';
    const view = await mounted();
    await receive('food.log', {});
    mockAuth = { status: 'SIGNED_OUT' };
    await view.rerender(host());
    mockAuth = signedIn('a');
    mockPathname = '/home';
    await view.rerender(host());
    await flush();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('a late answer for the previous account navigates nowhere', async () => {
    let answer: (value: unknown) => void = () => {};
    mockTraining.mockReturnValue(new Promise(resolve => { answer = resolve; }));
    const view = await mounted();
    await receive('train.resume', {});
    mockAuth = signedIn('b');
    await view.rerender(host());
    await act(async () => { answer(active({ id: sessionId })); await settle(); });
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

describe('what is already open', () => {
  it.each(['/nutrition/supplements/new', `/train/session/${sessionId}`, `/train/routines/${routineId}`, '/settings/account'])('does not navigate away from %s', async path => {
    mockPathname = path;
    const view = await mounted();
    await receive('food.log', {});
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('Tenés algo abierto', expect.any(String));
    // Refused means dropped: leaving that screen later does not replay it.
    mockPathname = '/home';
    await view.rerender(host());
    await flush();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('does not navigate under an open sheet', async () => {
    function Sheet() { useBlocksExternalEntry(); return null; }
    const sheet = await render(createElement(Sheet));
    await mounted();
    await receive('weight.log', {});
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('Tenés algo abierto', expect.any(String));
    await sheet.unmount();
  });

  it('checks again after its reads: a form opened meanwhile wins', async () => {
    let answer: (value: unknown) => void = () => {};
    mockTraining.mockReturnValue(new Promise(resolve => { answer = resolve; }));
    const view = await mounted();
    await receive('train.resume', {});
    mockPathname = '/nutrition/supplements/new';
    await view.rerender(host());
    await act(async () => { answer(active({ id: sessionId })); await settle(); });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('navigates once however many times it re-renders', async () => {
    const view = await mounted();
    await receive('food.log', {}, 'same');
    await view.rerender(host());
    await receive('food.log', {}, 'same');
    mockPathname = '/nutrition';
    await view.rerender(host());
    await flush();
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });
});

describe('while a resolution is in flight', () => {
  let answer: (value: unknown) => void = () => {};
  async function reading() {
    mockTraining.mockReturnValue(new Promise(resolve => { answer = resolve; }));
    const view = await mounted();
    await receive('train.resume', {});
    expect(mockTraining).toHaveBeenCalledTimes(1);
    return view;
  }
  const arrive = () => act(async () => { answer(active({ id: sessionId })); await settle(); });
  type View = Awaited<ReturnType<typeof reading>>;
  async function auth(view: View, state: MobileAuthState) {
    mockAuth = state;
    await view.rerender(host());
    await flush();
  }
  async function go(view: View, path: string) {
    mockPathname = path;
    await view.rerender(host());
    await flush();
  }

  const unconfirmed = { status: 'TRANSIENT_ERROR', message: 'x', session: { user: { id: 'a' } } } as unknown as MobileAuthState;
  const losses: [string, MobileAuthState][] = [['unconfirmed', unconfirmed], ['bootstrapping (retry)', { status: 'BOOTSTRAPPING' }]];
  it.each(losses)('the same account going %s and back: the old answer navigates nowhere', async (_name, lost) => {
    const view = await reading();
    await auth(view, lost);
    await auth(view, signedIn('a'));
    await arrive();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('after recovering, a new request works', async () => {
    const view = await reading();
    await auth(view, unconfirmed);
    await auth(view, signedIn('a'));
    await arrive();
    mockTraining.mockResolvedValue(active({ id: sessionId }));
    await receive('train.resume', {});
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  it('the request expires during the read', async () => {
    let now = Date.now();
    store = new IntegrationStore(() => now, () => '2026-12-16');
    await reading();
    now += PENDING_TTL_MS + 1;
    await arrive();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('the person went to another tab: they are not pulled out of it', async () => {
    const view = await reading();
    await go(view, '/progress');
    await arrive();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it('the person went to another tab and came back', async () => {
    const view = await reading();
    await go(view, '/progress');
    await go(view, '/home');
    await arrive();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('the person opened a sheet and closed it again', async () => {
    function Sheet() { useBlocksExternalEntry(); return null; }
    await reading();
    const sheet = await render(createElement(Sheet));
    await sheet.unmount();
    await arrive();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it('a sheet that is still open is refused out loud, as before', async () => {
    function Sheet() { useBlocksExternalEntry(); return null; }
    await reading();
    const sheet = await render(createElement(Sheet));
    await arrive();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('Tenés algo abierto', expect.any(String));
    await sheet.unmount();
  });
});
