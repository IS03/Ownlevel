/**
 * Loss of authorization across the two memories of Suplementos: the controller (catalogue, days, writes; its own owner-bound
 * client) and the app client's read cache (history and the supplement measures of Explorar). Everything here is real —
 * API client, provider, controller, cache and journal— except `fetch`, the auth port and the storage backend.
 */
import { useEffect } from 'react';
import { act, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createMobileApiClient, type MobileApiClient, type MobileApiAuthPort } from '@/api/client';
import { confirmedReads, type RetainedRead } from '@/api/confirmed-read-cache';
import { ApiResourceController, isDeniedRead } from '@/api/resource';
import { SupplementsProvider, useSupplements } from './provider';
import type { SupplementController, SupplementRequest } from './controller';
import { DAY, catalog, dayOf, eventOf, occRevision, operationId, slotKey, supplementId } from './fixture.test-helper';

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const tokenFor = (sub: string) => `${b64({ alg: 'none' })}.${b64({ sub })}.sig`;
let mockUser = 'user-a';
type Token = 'ok' | 'unavailable' | 'throws';
type Revalidation = 'invalid' | 'unavailable' | 'throws';
let mockToken: Token = 'ok';
let mockRevalidation: Revalidation = 'invalid';
const mockGetToken: MobileApiAuthPort['getAccessToken'] = async () => {
  if (mockToken === 'throws') throw new Error('auth offline');
  return mockToken === 'ok' ? { status: 'ok', accessToken: tokenFor(mockUser) } : { status: 'unavailable', session: null };
};
const mockRevalidate: MobileApiAuthPort['revalidateAfterUnauthorized'] = async () => {
  if (mockRevalidation === 'throws') throw new Error('refresh offline');
  return (mockRevalidation === 'invalid' ? { status: 'invalid' } : { status: 'unavailable', session: null }) as Awaited<ReturnType<MobileApiAuthPort['revalidateAfterUnauthorized']>>;
};
const mockApi = {
  client: null as MobileApiClient | null,
  config: { appEnv: 'development', baseUrl: 'https://api.test', host: 'api.test', timeoutMs: 5000 },
  runtime: { platform: 'ios', appVersion: '1', build: '1' },
};
jest.mock('@/api', () => ({ useMobileApi: () => mockApi }));
jest.mock('@/auth', () => ({
  useMobileAuth: () => ({ session: { user: { id: mockUser } }, getAccessTokenForApi: mockGetToken, revalidateApiSession: mockRevalidate }),
}));
const mockStored = new Map<string, string>();
let mockBeforeStore: () => Promise<void> = async () => undefined;
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStored.get(k) ?? null,
    setItem: async (k: string, v: string) => { await mockBeforeStore(); mockStored.set(k, v); },
    removeItem: async (k: string) => { mockStored.delete(k); },
    getAllKeys: async () => [...mockStored.keys()],
  },
}));

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
type Kind = 'catalog' | 'day' | 'history' | 'measure' | 'write';
const kindOf = (url: string, method: string): Kind => method !== 'GET' ? 'write'
  : url.includes('/history') ? 'history' : url.includes('/progress/') ? 'measure' : url.includes('/days/') ? 'day' : 'catalog';
const healthy: Record<Kind, () => Response> = {
  catalog: () => answer(catalog),
  day: () => answer(dayOf()),
  history: () => answer({ protected: 'history' }),
  measure: () => answer({ protected: 'measure' }),
  write: () => answer({ status: 'registered', operationId, date: DAY, events: [eventOf()] }, 201),
};
let server: Partial<Record<Kind, () => Response | Promise<Response>>> = {};
const calls: { kind: Kind; body: string | null }[] = [];
const fakeFetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const kind = kindOf(String(input), init?.method ?? 'GET');
  calls.push({ kind, body: typeof init?.body === 'string' ? init.body : null });
  return (server[kind] ?? healthy[kind])();
}) as typeof fetch;
const deferred = <T,>() => { let resolve!: (v: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; };
const settle = () => act(async () => { for (let n = 0; n < 6; n++) await new Promise(r => setTimeout(r, 0)); });

const newAppClient = () => createMobileApiClient({
  auth: { getAccessToken: mockGetToken, revalidateAfterUnauthorized: mockRevalidate },
  config: mockApi.config as Parameters<typeof createMobileApiClient>[0]['config'],
  runtime: mockApi.runtime as Parameters<typeof createMobileApiClient>[0]['runtime'],
  fetchImplementation: fakeFetch,
});
const protectedEntry = (client: MobileApiClient, key: string, path: `/${string}`) =>
  confirmedReads(client).get<object>('supplements', key, signal => client.read({ path, signal, parse: value => value as object }));
const historyOf = (client: MobileApiClient) => protectedEntry(client, 'history', `/api/mobile/v1/supplements/${supplementId}/history`);
const measureOf = (client: MobileApiClient) => protectedEntry(client, 'measure', '/api/mobile/v1/progress/explore');
const refresh = (client: MobileApiClient, entry: RetainedRead<object>) => act(async () => { await confirmedReads(client).ensure(entry, 'manual'); });
const shown = (entry: RetainedRead<object>) => {
  const state = entry.resource.getSnapshot();
  return state.status === 'ready' ? state.current.data : state.status === 'loading' ? undefined : state.previous?.data;
};

const probe: { seen: SupplementController | null } = { seen: null };
function Probe() {
  const { controller } = useSupplements();
  useEffect(() => { probe.seen = controller; });
  return null;
}
const tree = () => <SupplementsProvider><Probe /></SupplementsProvider>;
const controller = () => probe.seen!;
const app = () => mockApi.client!;
const journal = () => mockStored.get('ownlevel.supplements.catalog.v1.user-a') ?? null;
const register: SupplementRequest = { operation: 'register', date: DAY, items: [{ supplementId, kind: 'consume', slotKey, quantity: 2, unit: 'capsule', customUnitLabel: null, declaredTime: null, revision: occRevision }] };

/** Both memories hold confirmed protected data. */
async function loaded() {
  const view = render(tree());
  await settle();
  await act(async () => { await controller().load(); await controller().loadDay(DAY); });
  await refresh(app(), historyOf(app()));
  await refresh(app(), measureOf(app()));
  expect(controller().getSnapshot()).toMatchObject({ load: 'ready', catalog, days: { [DAY]: { load: 'ready' } } });
  expect(shown(historyOf(app()))).toEqual({ protected: 'history' });
  expect(shown(measureOf(app()))).toEqual({ protected: 'measure' });
  return view;
}
function expectNothingProtected() {
  const state = controller().getSnapshot();
  expect(state.catalog).toBeNull();
  expect(state.load).toBe('denied');
  expect(state.days[DAY]).toMatchObject({ load: 'denied', day: null });
  for (const entry of [historyOf(app()), measureOf(app())]) {
    expect(shown(entry)).toBeUndefined();
    expect(isDeniedRead(entry.resource.getSnapshot())).toBe(true);
  }
}
function expectEverythingKept() {
  const state = controller().getSnapshot();
  expect(state.catalog).toEqual(catalog);
  expect(state.days[DAY]?.day).toEqual(dayOf());
  expect(shown(historyOf(app()))).toEqual({ protected: 'history' });
  expect(shown(measureOf(app()))).toEqual({ protected: 'measure' });
}

/** The ways the real client reports a confirmed denial. */
const denials: [string, number, Revalidation][] = [
  ['401, session invalid', 401, 'invalid'],
  ['401, revalidation unavailable', 401, 'unavailable'],
  ['401, revalidation throws', 401, 'throws'],
  ['403', 403, 'invalid'],
];
const deny = (kind: Kind, status: number, revalidation: Revalidation) => {
  mockRevalidation = revalidation;
  server[kind] = () => answer({}, status);
};

beforeEach(() => {
  mockUser = 'user-a'; mockToken = 'ok'; mockRevalidation = 'invalid'; mockBeforeStore = async () => undefined;
  mockStored.clear(); calls.length = 0; server = {}; probe.seen = null;
  globalThis.fetch = fakeFetch;
  mockApi.client = newAppClient();
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
});

describe('P1: what the real client answers, and whether it is a denial', () => {
  const read = async () => {
    const client = app();
    const resource = new ApiResourceController<object>(signal => client.read({ path: '/api/mobile/v1/supplements', signal, parse: value => value as object }));
    await resource.refresh('manual');
    return resource.getSnapshot();
  };
  it.each(['unavailable', 'throws'] as const)('a 401 whose revalidation %s comes back as unavailable/auth with httpStatus 401', async revalidation => {
    deny('catalog', 401, revalidation);
    const state = await read();
    expect(state).toMatchObject({ status: 'unavailable', reason: 'auth', result: { meta: { httpStatus: 401 } } });
    expect(isDeniedRead(state)).toBe(true);
  });
  it.each(['unavailable', 'throws'] as const)('no token (%s) is unavailable/auth with no HTTP answer, and is not a denial', async token => {
    mockToken = token;
    const state = await read();
    expect(state).toMatchObject({ status: 'unavailable', reason: 'auth', result: { meta: { httpStatus: null } } });
    expect(isDeniedRead(state)).toBe(false);
    expect(calls).toHaveLength(0);
  });
  it.each([500, 503])('a %i is not a denial', async status => {
    server.catalog = () => answer({}, status);
    expect(isDeniedRead(await read())).toBe(false);
  });
});

describe('P2: a denial in the read cache reaches the controller', () => {
  it.each(denials)('%s on history', async (_name, status, revalidation) => {
    await loaded();
    deny('history', status, revalidation);
    await refresh(app(), historyOf(app()));
    expectNothingProtected();
  });
  it.each(denials)('%s on a measure of Explorar', async (_name, status, revalidation) => {
    await loaded();
    deny('measure', status, revalidation);
    await refresh(app(), measureOf(app()));
    expectNothingProtected();
  });
  it('a denial on a read of another family touches neither memory', async () => {
    await loaded();
    server.measure = () => answer({}, 403);
    const client = app();
    const other = confirmedReads(client).get<object>('body', 'weights', signal => client.read({ path: '/api/mobile/v1/progress/body', signal, parse: value => value as object }));
    await refresh(client, other);
    expect(isDeniedRead(other.resource.getSnapshot())).toBe(true);
    expectEverythingKept();
  });
});

describe('P2: a denial in the controller reaches the read cache', () => {
  it.each(denials)('%s on the catalogue', async (_name, status, revalidation) => {
    await loaded();
    deny('catalog', status, revalidation);
    await act(async () => { await controller().load(); });
    expectNothingProtected();
  });
  it.each(denials)('%s on a day', async (_name, status, revalidation) => {
    await loaded();
    deny('day', status, revalidation);
    await act(async () => { await controller().loadDay(DAY, false); });
    expectNothingProtected();
  });
});

describe('P2: answers asked for before the denial', () => {
  it('a catalogue answer in flight when history is denied is not adopted', async () => {
    await loaded();
    const late = deferred<Response>();
    server.catalog = () => late.promise;
    let reading!: Promise<void>;
    act(() => { reading = controller().load(); });
    await settle();
    deny('history', 403, 'invalid');
    await refresh(app(), historyOf(app()));
    await act(async () => { late.resolve(answer(catalog)); await reading; });
    expect(controller().getSnapshot()).toMatchObject({ load: 'denied', catalog: null });
  });
  it('a day answer in flight when a measure is denied is not adopted', async () => {
    await loaded();
    const late = deferred<Response>();
    server.day = () => late.promise;
    let reading!: Promise<void>;
    act(() => { reading = controller().loadDay(DAY, false); });
    await settle();
    deny('measure', 401, 'throws');
    await refresh(app(), measureOf(app()));
    await act(async () => { late.resolve(answer(dayOf())); await reading; });
    expect(controller().getSnapshot().days[DAY]).toMatchObject({ load: 'denied', day: null });
  });
  it('a history answer in flight when the catalogue is denied is not adopted', async () => {
    await loaded();
    const late = deferred<Response>();
    server.history = () => late.promise;
    let reading!: Promise<void>;
    act(() => { reading = confirmedReads(app()).ensure(historyOf(app()), 'manual'); });
    await settle();
    deny('catalog', 401, 'unavailable');
    await act(async () => { await controller().load(); });
    await act(async () => { late.resolve(answer({ protected: 'history' })); await reading; });
    await settle();
    expectNothingProtected();
  });
  it('a retry after the denial asks again: it never joins the identical GET that was already in flight', async () => {
    await loaded();
    const late = deferred<Response>();
    server.catalog = () => late.promise;
    let before!: Promise<void>;
    act(() => { before = controller().load(); });
    await settle();
    deny('history', 403, 'invalid');
    await refresh(app(), historyOf(app()));
    calls.length = 0;
    server.catalog = () => answer({}, 403);
    let after!: Promise<void>;
    act(() => { after = controller().load(); });
    await settle();
    expect(calls.filter(call => call.kind === 'catalog')).toHaveLength(1);
    await act(async () => { late.resolve(answer(catalog)); await Promise.all([before, after]); });
    expect(controller().getSnapshot()).toMatchObject({ load: 'denied', catalog: null });
  });
});

describe('P2: accounts and loops', () => {
  it('a denial of the previous account reaches nothing of the new one', async () => {
    const view = await loaded();
    const oldClient = app(), oldController = controller();
    const late = deferred<Response>();
    server.day = () => late.promise;
    let reading!: Promise<void>;
    act(() => { reading = oldController.loadDay(DAY, false); });
    await settle();
    mockUser = 'user-b';
    mockApi.client = newAppClient();
    view.rerender(tree());
    await settle();
    expect(controller()).not.toBe(oldController);
    server = {};
    await act(async () => { await controller().load(); await controller().loadDay(DAY); });
    await refresh(app(), historyOf(app()));
    await refresh(app(), measureOf(app()));
    await act(async () => { late.resolve(answer({}, 403)); await reading; });
    server.history = () => answer({}, 403);
    await refresh(oldClient, historyOf(oldClient));
    expectEverythingKept();
  });
  it('one denial is one request: propagating it asks the server for nothing, in either direction', async () => {
    await loaded();
    calls.length = 0;
    deny('history', 403, 'invalid');
    await refresh(app(), historyOf(app()));
    await settle();
    expect(calls.map(call => call.kind)).toEqual(['history']);
    calls.length = 0;
    deny('catalog', 403, 'invalid');
    await act(async () => { await controller().load(); });
    await settle();
    expect(calls.map(call => call.kind)).toEqual(['catalog']);
  });
});

describe('P2: writes', () => {
  it('no new write goes out from readings that a denial elsewhere retired', async () => {
    await loaded();
    deny('history', 403, 'invalid');
    await refresh(app(), historyOf(app()));
    await act(async () => { await controller().submit(register); });
    await act(async () => { await controller().submit({ operation: 'archive', supplementId, expectedUpdatedAt: catalog.supplements[0].updatedAt }); });
    expect(calls.some(call => call.kind === 'write')).toBe(false);
    expect(journal()).toBeNull();
  });
  it('a write still being stored when the denial arrives is not sent', async () => {
    await loaded();
    const storing = deferred<void>();
    mockBeforeStore = () => storing.promise;
    let writing!: Promise<void>;
    act(() => { writing = controller().submit(register); });
    await settle();
    deny('measure', 403, 'invalid');
    await refresh(app(), measureOf(app()));
    await act(async () => { storing.resolve(); await writing; });
    expect(calls.some(call => call.kind === 'write')).toBe(false);
    expect(journal()).toBeNull();
    expect(controller().getSnapshot()).toMatchObject({ write: 'idle', intent: null });
  });
  it.each(denials)('%s on a write drops both memories and keeps the intent, which is resent with the same key', async (_name, status, revalidation) => {
    await loaded();
    deny('write', status, revalidation);
    await act(async () => { await controller().submit(register); });
    expectNothingProtected();
    expect(controller().getSnapshot()).toMatchObject({ write: 'uncertain', notice: { message: expect.stringContaining('sesión') } });
    expect(journal()).not.toBeNull();
    const first = calls.filter(call => call.kind === 'write');
    expect(first).toHaveLength(1);
    server = {};
    await act(async () => { await controller().recover(); });
    const sent = calls.filter(call => call.kind === 'write');
    expect(sent).toHaveLength(2);
    expect(sent[1].body).toBe(sent[0].body);
    expect(controller().getSnapshot()).toMatchObject({ write: 'idle', intent: null, days: { [DAY]: { load: 'ready' } } });
    expect(journal()).toBeNull();
  });
  it('an operation that was already uncertain survives a denial elsewhere, in memory and in the journal', async () => {
    await loaded();
    server.write = () => answer({}, 503);
    await act(async () => { await controller().submit(register); });
    expect(controller().getSnapshot().write).toBe('uncertain');
    const stored = journal(), intent = controller().getSnapshot().intent;
    deny('history', 401, 'throws');
    await refresh(app(), historyOf(app()));
    expect(controller().getSnapshot()).toMatchObject({ load: 'denied', catalog: null, write: 'uncertain', intent });
    expect(journal()).toBe(stored);
  });
  it('a write that could not get a token is uncertain and drops nothing', async () => {
    await loaded();
    mockToken = 'unavailable';
    await act(async () => { await controller().submit(register); });
    expect(controller().getSnapshot().write).toBe('uncertain');
    expect(journal()).not.toBeNull();
    expectEverythingKept();
  });
});

describe('P2: ordinary failures and recovery', () => {
  const failures: [string, () => void][] = [
    ['network', () => { const down = () => Promise.reject(new TypeError('offline')); server = { catalog: down, day: down, history: down, measure: down }; }],
    ['5xx', () => { const down = () => answer({}, 503); server = { catalog: down, day: down, history: down, measure: down }; }],
    ['auth unreachable, no HTTP answer', () => { mockToken = 'throws'; }],
  ];
  it.each(failures)('%s keeps what both memories had confirmed', async (_name, fail) => {
    await loaded();
    fail();
    await act(async () => { await controller().load(); await controller().loadDay(DAY, false); });
    await refresh(app(), historyOf(app()));
    await refresh(app(), measureOf(app()));
    expectEverythingKept();
  });
  it('after a denial, each memory comes back with its own authorized read, and writes work again', async () => {
    await loaded();
    deny('history', 401, 'unavailable');
    await refresh(app(), historyOf(app()));
    server = {};
    await refresh(app(), historyOf(app()));
    expect(shown(historyOf(app()))).toEqual({ protected: 'history' });
    expect(controller().getSnapshot()).toMatchObject({ load: 'denied', catalog: null });
    expect(shown(measureOf(app()))).toBeUndefined();
    await refresh(app(), measureOf(app()));
    await act(async () => { await controller().load(); await controller().loadDay(DAY, false); });
    expectEverythingKept();
    await act(async () => { await controller().submit(register); });
    expect(calls.filter(call => call.kind === 'write')).toHaveLength(1);
    expect(controller().getSnapshot()).toMatchObject({ write: 'idle', intent: null });
  });
});
