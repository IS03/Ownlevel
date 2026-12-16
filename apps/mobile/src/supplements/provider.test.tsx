import { useEffect } from 'react';
import { act, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SupplementsProvider, useSupplements } from './provider';
import type { SupplementController } from './controller';
import { DAY, catalog, dayOf, eventOf, mealId, occRevision, operationId, slotKey, supplementId } from './fixture.test-helper';

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const tokenFor = (sub: string) => `${b64({ alg: 'none' })}.${b64({ sub })}.sig`;
let mockUser = 'user-a';
const mockFetch = jest.fn<typeof fetch>();
const mockMainClient = { id: 'app-client' };
const mockInvalidate = jest.fn<(client: unknown, path: string) => void>();
const mockApi = { client: mockMainClient, config: { appEnv: 'development', baseUrl: 'https://api.test', host: 'api.test', timeoutMs: 5000 }, runtime: { platform: 'ios', appVersion: '1', build: '1' } };
jest.mock('@/api', () => ({ useMobileApi: () => mockApi }));
jest.mock('@/api/confirmed-read-cache', () => ({
  ...jest.requireActual<object>('@/api/confirmed-read-cache'),
  invalidateConfirmedReads: (client: unknown, path: string) => mockInvalidate(client, path),
}));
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
    // The provider only reads the journal; the catalogue and the day are read by whoever shows them.
    await act(async () => { await probe.seen!.load(); await probe.seen!.loadDay('2026-12-15'); });
    mockUser = 'user-b';
    view.rerender(tree());
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    await act(async () => { await probe.seen!.load(); await probe.seen!.loadDay('2026-12-15'); });
    const headers = authorization();
    expect(headers.some(h => h.includes(tokenFor('user-a')))).toBe(true);
    const lastA = headers.lastIndexOf(`Bearer ${tokenFor('user-a')}`);
    const firstB = headers.indexOf(`Bearer ${tokenFor('user-b')}`);
    expect(firstB).toBeGreaterThan(lastA);
  });
});

describe('SupplementsProvider shared state and the app read cache', () => {
  const created = { mode: 'created', mealId, mealAvailable: true, mealChangedElsewhere: false, values: { foodQuantity: 3, foodUnit: 'g', calories: 12, proteinG: null, carbsG: null, fatG: null } } as const;
  const item = { supplementId, kind: 'consume' as const, slotKey, quantity: 2, unit: 'capsule' as const, customUnitLabel: null, declaredTime: null, revision: occRevision };
  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const route = (events: unknown[]) => mockFetch.mockImplementation(async (url, init) => {
    const method = (init as RequestInit | undefined)?.method ?? 'GET';
    if (method === 'GET') return answer(JSON.parse(JSON.stringify(dayOf())));
    return answer({ status: 'registered', operationId, date: DAY, events: JSON.parse(JSON.stringify(events)) }, 201);
  });
  const open = async () => {
    const view = render(<SupplementsProvider><Probe /></SupplementsProvider>);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    await act(async () => { await probe.seen!.loadDay(DAY); });
    return view;
  };

  it('a confirmed write that created a meal invalidates the app client Nutrición reads, once; one that did not, never', async () => {
    mockInvalidate.mockReset();
    route([eventOf({ nutrition: created })]);
    await open();
    await act(async () => { await probe.seen!.submit({ operation: 'register', date: DAY, items: [{ ...item, nutrition: { mode: 'create' } }] }); });
    expect(probe.seen!.getSnapshot().completed).toMatchObject({ nutritionTouched: true });
    // (the controller's own client invalidates its own cache on every write; only the app client matters here)
    const onApp = () => mockInvalidate.mock.calls.filter(call => call[0] === mockMainClient && call[1].includes('/nutrition/'));
    expect(onApp()).toHaveLength(1);
    expect(onApp()[0][1]).toBe(`/api/mobile/v1/nutrition/days/${DAY}`);
    mockInvalidate.mockReset();
    route([eventOf()]);
    await act(async () => { await probe.seen!.submit({ operation: 'register', date: DAY, items: [item] }); });
    expect(probe.seen!.getSnapshot().completed).toMatchObject({ seq: 2, nutritionTouched: false });
    expect(onApp()).toHaveLength(0);
  });
  it('every settled write invalidates the history reads once, whether it was confirmed, refused or left uncertain', async () => {
    const history = () => mockInvalidate.mock.calls.filter(call => call[0] === mockMainClient && call[1] === '/api/mobile/v1/supplements');
    route([eventOf()]);
    await open();
    mockInvalidate.mockReset();
    await act(async () => { await probe.seen!.loadDay(DAY, false); });
    expect(history()).toHaveLength(0);
    await act(async () => { await probe.seen!.submit({ operation: 'register', date: DAY, items: [item] }); });
    expect(history()).toHaveLength(1);
    mockInvalidate.mockReset();
    mockFetch.mockImplementation(async (_url, init) => ((init as RequestInit | undefined)?.method ?? 'GET') === 'GET'
      ? answer(JSON.parse(JSON.stringify(dayOf()))) : answer({ error: 'SUPPLEMENT_DAY_CHANGED', message: 'cambió', date: DAY }, 409));
    await act(async () => { await probe.seen!.submit({ operation: 'register', date: DAY, items: [item] }); });
    expect(probe.seen!.getSnapshot().write).toBe('idle');
    expect(history()).toHaveLength(1);
    mockInvalidate.mockReset();
    mockFetch.mockImplementation(async (_url, init) => ((init as RequestInit | undefined)?.method ?? 'GET') === 'GET'
      ? answer(JSON.parse(JSON.stringify(dayOf()))) : answer({ error: 'DATA_UNAVAILABLE' }, 503));
    await act(async () => { await probe.seen!.submit({ operation: 'register', date: DAY, items: [item] }); });
    expect(probe.seen!.getSnapshot().write).toBe('uncertain');
    expect(history()).toHaveLength(1);
  });
  it('every consumer receives the same controller instance (one queue), and the journal is all that starts', async () => {
    const seen: (SupplementController | null)[] = [];
    function Two() { const a = useSupplements(), b = useSupplements(); seen.push(a.controller, b.controller); return null; }
    mockFetch.mockClear();
    render(<SupplementsProvider><Two /></SupplementsProvider>);
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    expect(new Set(seen.filter(Boolean)).size).toBe(1);
    expect(mockFetch).not.toHaveBeenCalled();
  });
  it('requests use the owner-bound token and never carry a userId', async () => {
    route([eventOf()]);
    await open();
    await act(async () => { await probe.seen!.submit({ operation: 'register', date: DAY, items: [item] }); });
    const post = mockFetch.mock.calls.find(call => ((call[1] as RequestInit).method ?? 'GET') === 'POST')!;
    expect(String(post[0])).toBe(`https://api.test/api/mobile/v1/supplements/days/${DAY}/events`);
    expect(((post[1] as RequestInit).headers as Record<string, string>).Authorization).toBe(`Bearer ${tokenFor('user-a')}`);
    expect(String((post[1] as RequestInit).body)).not.toMatch(/userId|user_id/);
  });
});
