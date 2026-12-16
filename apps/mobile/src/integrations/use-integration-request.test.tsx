import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import { createElement, Fragment } from 'react';

import type { MobileAuthState } from '@/auth/state';
import { IntegrationIntentHost } from './intent-host';
import { useBlocksExternalEntry } from './open-surfaces';
import { integrationStore, REQUEST_TTL_MS } from './store';
import { useIntegrationRequest } from './use-integration-request';

let mockPathname = '/home';
let mockAuth: MobileAuthState = { status: 'BOOTSTRAPPING' };
const mockRouter = { navigate: jest.fn() };
jest.mock('expo-router', () => ({
  usePathname: () => mockPathname,
  useRouter: () => mockRouter,
  // The destination is Nutrición: focused while that is the current path.
  useFocusEffect: (effect: () => (() => void) | void) => {
    const focused = mockPathname === '/nutrition';
    jest.requireActual<typeof import('react')>('react').useEffect(() => (focused ? effect() : undefined), [focused, effect]);
  },
}));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ state: mockAuth }) }));
const mockClient = {};
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));

const signedIn = { status: 'SIGNED_IN', session: { user: { id: 'a' } } } as unknown as MobileAuthState;
const unconfirmed = { status: 'TRANSIENT_ERROR', message: 'x', session: { user: { id: 'a' } } } as unknown as MobileAuthState;

const opened = jest.fn();
let ready = false;
let sheetOpen = false;
function Destination() {
  useIntegrationRequest(['food.log'], request => {
    if (!ready) return 'wait';
    opened(request.action);
    return 'done';
  });
  return null;
}
function Sheet() { useBlocksExternalEntry(); return null; }
const app = () => createElement(Fragment, null,
  createElement(IntegrationIntentHost), createElement(Destination), sheetOpen ? createElement(Sheet) : null);

const settle = () => new Promise<void>(resolve => { setTimeout(resolve, 0); });
let view: Awaited<ReturnType<typeof render>>;
async function update() {
  await view.rerender(app());
  await act(settle);
}
async function go(path: string) { mockPathname = path; await update(); }
async function ask() {
  await act(async () => { integrationStore.receive('food.log', {}); await settle(); });
  expect(mockRouter.navigate).toHaveBeenLastCalledWith('/(tabs)/nutrition');
}
async function dataArrives() { ready = true; await update(); }

beforeEach(async () => {
  jest.clearAllMocks();
  mockPathname = '/home';
  mockAuth = signedIn;
  ready = false;
  sheetOpen = false;
  view = await render(app());
  await act(settle);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await view.unmount();
  act(() => integrationStore.setAuth({ status: 'signed_out' }));
});

describe('a destination waiting for its data', () => {
  it('opens once when the data arrives', async () => {
    await ask();
    await go('/nutrition');
    expect(opened).not.toHaveBeenCalled();
    await dataArrives();
    await update();
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('opens when the person was already on it', async () => {
    await go('/nutrition');
    await ask();
    await dataArrives();
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('does not open over a sheet that is open when the data arrives', async () => {
    await ask();
    await go('/nutrition');
    sheetOpen = true;
    await update();
    await dataArrives();
    expect(opened).not.toHaveBeenCalled();
  });

  it('does not open after a sheet was opened and closed during the wait', async () => {
    await ask();
    await go('/nutrition');
    sheetOpen = true;
    await update();
    sheetOpen = false;
    await update();
    await dataArrives();
    expect(opened).not.toHaveBeenCalled();
  });

  it('is abandoned by leaving, and coming back does not revive it', async () => {
    await ask();
    await go('/nutrition');
    await go('/train');
    await go('/nutrition');
    await dataArrives();
    expect(opened).not.toHaveBeenCalled();
    expect(integrationStore.peek(['food.log'])).toBeNull();
  });

  it('is abandoned when the person goes elsewhere before the screen appears', async () => {
    await ask();
    await go('/progress');
    await go('/nutrition');
    await dataArrives();
    expect(opened).not.toHaveBeenCalled();
  });

  it('is abandoned by pushing a screen on top of the destination', async () => {
    await ask();
    await go('/nutrition');
    await go('/nutrition/supplements');
    await go('/nutrition');
    await dataArrives();
    expect(opened).not.toHaveBeenCalled();
  });

  it('is abandoned when the same account loses its confirmation and gets it back', async () => {
    await ask();
    await go('/nutrition');
    mockAuth = unconfirmed;
    await update();
    mockAuth = signedIn;
    await update();
    await dataArrives();
    expect(opened).not.toHaveBeenCalled();
  });

  it('expires', async () => {
    await ask();
    await go('/nutrition');
    const later = Date.now() + REQUEST_TTL_MS + 1;
    jest.spyOn(integrationStore as unknown as { now: () => number }, 'now').mockReturnValue(later);
    await dataArrives();
    expect(opened).not.toHaveBeenCalled();
  });

  it('a new request after an abandoned one opens normally', async () => {
    await ask();
    await go('/nutrition');
    await go('/train');
    await go('/home');
    await ask();
    await go('/nutrition');
    await dataArrives();
    expect(opened).toHaveBeenCalledTimes(1);
  });
});
