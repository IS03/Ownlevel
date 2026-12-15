import { useEffect } from 'react';
import { act, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SupplementsProvider, useSupplements } from './provider';
import type { SupplementController } from './controller';
import { catalog, supplementId } from './fixture.test-helper';

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const tokenFor = (sub: string) => `${b64({ alg: 'none' })}.${b64({ sub })}.sig`;
let mockUser = 'user-a';
const mockFetch = jest.fn<typeof fetch>();
const mockApi = { config: { appEnv: 'development', baseUrl: 'https://api.test', host: 'api.test', timeoutMs: 5000 }, runtime: { platform: 'ios', appVersion: '1', build: '1' } };
jest.mock('@/api', () => ({ useMobileApi: () => mockApi }));
jest.mock('@/auth', () => ({
  useMobileAuth: () => ({
    session: { user: { id: mockUser } },
    // Like the real provider: reads the CURRENT session, not the one of the client that asks.
    getAccessTokenForApi: async () => ({ status: 'ok', accessToken: tokenFor(mockUser) }),
    revalidateApiSession: async () => ({ status: 'valid', session: { user: { id: mockUser } } }),
  }),
}));
jest.mock('@react-native-async-storage/async-storage', () => {
  const map = new Map<string, string>();
  return { __esModule: true, default: { getItem: async (k: string) => map.get(k) ?? null, setItem: async (k: string, v: string) => { map.set(k, v); }, removeItem: async (k: string) => { map.delete(k); }, getAllKeys: async () => [...map.keys()] } };
});

const probe: { seen: SupplementController | null } = { seen: null };
function Probe() {
  const { controller } = useSupplements();
  useEffect(() => { probe.seen = controller; });
  return null;
}
const tree = () => <SupplementsProvider><Probe /></SupplementsProvider>;
const authorization = () => mockFetch.mock.calls.map(c => String((c[1] as RequestInit).headers && ((c[1] as RequestInit).headers as Record<string, string>).Authorization));

beforeEach(async () => {
  mockUser = 'user-a'; probe.seen = null; mockFetch.mockReset();
  mockFetch.mockImplementation(async () => new Response(JSON.stringify(catalog), { status: 200, headers: { 'content-type': 'application/json' } }));
  globalThis.fetch = mockFetch as unknown as typeof fetch;
  await AsyncStorage.removeItem('ownlevel.supplements.catalog.v1.user-a');
});

describe('SupplementsProvider account isolation', () => {
  it('each account gets its own controller, and the one of the previous account is retired', async () => {
    const view = render(tree());
    await act(async () => { await Promise.resolve(); });
    const a = probe.seen!;
    expect(a).toBeTruthy();
    mockUser = 'user-b';
    view.rerender(tree());
    await act(async () => { await Promise.resolve(); });
    const b = probe.seen!;
    expect(b).not.toBe(a);
    // The retired controller starts nothing, even with a payload ready.
    mockFetch.mockClear();
    await act(async () => { await a.submit({ operation: 'archive', supplementId, expectedUpdatedAt: 't' }); });
    expect(mockFetch).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem('ownlevel.supplements.catalog.v1.user-a')).toBeNull();
  });
  it('every request of the new account carries its own token; none carries the previous one', async () => {
    const view = render(tree());
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    mockUser = 'user-b';
    view.rerender(tree());
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    const headers = authorization();
    expect(headers.some(h => h.includes(tokenFor('user-a')))).toBe(true);
    const lastA = headers.lastIndexOf(`Bearer ${tokenFor('user-a')}`);
    const firstB = headers.indexOf(`Bearer ${tokenFor('user-b')}`);
    expect(firstB).toBeGreaterThan(lastA);
  });
});
