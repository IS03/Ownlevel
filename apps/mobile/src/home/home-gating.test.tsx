import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { clearConfirmedReads, confirmedReads, invalidateConfirmedReads } from '@/api/confirmed-read-cache';
import { useNutritionReportResource } from '@/nutrition/report-resource';

import { HOME_FOCUS_REFRESH_MS, useHomeResources } from './home-data';
import type { HomeModule } from './home-preferences';
import { prepareHome, sharedHomeRead } from './shared-home-read';

/**
 * What Inicio asks for with each module hidden. These are requests issued by the hooks over simulated readers: they say how many
 * and which, never how long they take or how many bytes they move.
 */
const mockCounts: Record<string, number> = {};
let mockVersion = 1;
const mockWeek = jest.fn(() => () => {}), mockOffline = new Set<string>();
const mockGate: { hold: Map<string, (() => void)[]> | null } = { hold: null };
const mockRead = (name: string, signal?: AbortSignal) => {
  mockCounts[name] = (mockCounts[name] ?? 0) + 1;
  const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' };
  const result = mockOffline.has(name) ? { status: 'unavailable', reason: 'network', meta: { ...meta, httpStatus: null, outcome: 'unavailable' } }
    : { status: 'ok', data: name === 'training' ? { sessions: [], nextCursor: null } : { name, version: mockVersion }, meta };
  void signal;
  if (!mockGate.hold) return Promise.resolve(result);
  return new Promise(resolve => { const queue = mockGate.hold!.get(name) ?? []; queue.push(() => resolve(result)); mockGate.hold!.set(name, queue); });
};
const mockFocus: (() => (() => void) | void)[] = [];
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => (() => void) | void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      mockFocus.push(effect);
      return () => { const i = mockFocus.indexOf(effect); if (i >= 0) mockFocus.splice(i, 1); };
    }, [effect]);
  },
}));
jest.mock('@/progress/panorama-resource', () => ({ prefetchPanorama: () => () => {} }));
jest.mock('@/nutrition/day-resource', () => ({ prefetchNutritionWeek: () => mockWeek() }));
jest.mock('@/api', () => ({ useApiResource: jest.requireActual<typeof import('@/api/resource')>('@/api/resource').useApiResource }));
jest.mock('@/api/home', () => ({ fetchMobileHome: () => mockRead('home') }));
jest.mock('@/api/history', () => ({ fetchHistoryDay: () => mockRead('today') }));
jest.mock('@/api/nutrition-report', () => ({ ...jest.requireActual<object>('@/api/nutrition-report'), fetchNutritionReport: () => mockRead('calories') }));
jest.mock('@/api/progress', () => ({ fetchProgressHabitWeek: () => mockRead('habits'), fetchProgressBody: () => mockRead('progressBody'), fetchProgressTrainingRecords: () => mockRead('progressRecords') }));
jest.mock('@/api/training-history', () => ({ fetchTrainingHistory: () => mockRead('training') }));

const client = {} as never;
const DAY = '2026-10-10', START = Date.parse('2026-10-10T18:00:00Z');
let clock = START, appState: ((state: string) => void)[] = [], blurs: (() => void)[] = [];
const now = () => new Date(clock);
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });
const focus = async () => { act(() => { blurs = mockFocus.slice().map(effect => effect()).filter((blur): blur is () => void => !!blur); }); await settle(); };
const blur = () => { act(() => blurs.forEach(run => run())); blurs = []; };
const foreground = async () => { act(() => { for (const state of ['background', 'active']) appState.slice().forEach(listener => listener(state)); }); await settle(); };
const write = (path: string) => act(() => invalidateConfirmedReads(client, `/api/mobile/v1/${path}`));
/** Reads issued while `run` happens, by name. */
async function issued(run: () => Promise<unknown> | void) {
  const before = { ...mockCounts };
  await run(); await settle();
  return Object.fromEntries(Object.entries(mockCounts).map(([name, count]) => [name, count - (before[name] ?? 0)] as const).filter(([, count]) => count > 0));
}
const names = (reads: Record<string, number>) => Object.keys(reads).sort();
const total = (reads: Record<string, number>) => Object.values(reads).reduce((sum, count) => sum + count, 0);
const mount = (hidden: HomeModule[] = []) => renderHook((props: { hidden: HomeModule[] }) => useHomeResources(client, now, props.hidden), { initialProps: { hidden } });

beforeEach(() => {
  clock = START; mockVersion = 1; mockFocus.length = 0; appState = []; blurs = []; mockOffline.clear(); mockGate.hold = null; mockWeek.mockClear();
  for (const name of Object.keys(mockCounts)) delete mockCounts[name];
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appState.push(listener as never);
    return { remove: () => { appState = appState.filter(item => item !== listener); } } as never;
  });
});
afterEach(() => { clearConfirmedReads(client); jest.restoreAllMocks(); });

const ALL = ['calories', 'habits', 'home', 'progressBody', 'progressRecords', 'today', 'training'];
const CASES: [string, HomeModule[], string[]][] = [
  ['nothing', [], ALL],
  ['modules without reads of their own', ['training', 'nutrition', 'supplements', 'metrics'], ALL],
  ['Esta semana', ['week'], ['home', 'progressBody', 'progressRecords', 'today']],
  ['Progreso', ['progress'], ['calories', 'habits', 'home', 'today', 'training']],
  ['both', ['week', 'progress'], ['home', 'today']],
];

/** The table of the PR: requests per moment, in order cold, warm, focus, foreground, pull, meal, weight, session. */
async function measure(hidden: HomeModule[]) {
  const moments: Record<string, Record<string, number>> = {};
  let hook!: ReturnType<typeof mount>;
  moments.cold = await issued(async () => { hook = mount(hidden); await settle(); await focus(); });
  clock += HOME_FOCUS_REFRESH_MS + 1_000; moments.focus = await issued(focus);
  clock += 1_000; moments.foreground = await issued(foreground);
  clock += 1_000; moments.pull = await issued(() => act(async () => { await hook.result.current.refresh(); }));
  for (const [name, path] of [['meal', `nutrition/days/${DAY}/meals`], ['weight', `body/weights/${DAY}`], ['session', 'training/sessions/s/finish']] as const) {
    clock += 1_000; blur();
    moments[name] = await issued(async () => { write(path); await focus(); });
  }
  hook.unmount(); clearConfirmedReads(client);
  // Warm: the splash prepared the summary and today, and Nutrición already confirmed this week's report.
  const prepared = await issued(async () => {
    await prepareHome(client, DAY);
    const report = renderHook(() => useNutritionReportResource(client, { period: 'custom', from: '2026-10-05', to: DAY })); await settle(); report.unmount();
  });
  expect(total(prepared)).toBe(3);
  moments.warm = await issued(async () => { hook = mount(hidden); await settle(); await focus(); });
  hook.unmount();
  return moments;
}
describe('requests per moment', () => {
  it.each(CASES)('hiding %s', async (name, hidden, reads) => {
    const moments = await measure(hidden);
    if (process.env.HOME_GATING_TABLE) process.stdout.write(`TABLE ${name}: ${Object.entries(moments).map(([moment, issuedReads]) => `${moment}=${total(issuedReads)}`).join(' ')}\n`);
    const only = (all: string[]) => all.filter(read => reads.includes(read));
    for (const moment of ['cold', 'focus', 'foreground', 'pull']) expect([moment, names(moments[moment]!)]).toEqual([moment, reads]);
    expect(names(moments.warm!)).toEqual(only(['habits', 'progressBody', 'progressRecords', 'training']));
    expect(names(moments.meal!)).toEqual(only(['calories', 'habits', 'home', 'today']));
    expect(names(moments.weight!)).toEqual(only(['calories', 'home', 'progressBody', 'today']));
    expect(names(moments.session!)).toEqual(only(['calories', 'home', 'progressRecords', 'today', 'training']));
    for (const reading of Object.values(moments)) for (const count of Object.values(reading)) expect(count).toBe(1);
  });
});

describe('hiding and showing again', () => {
  it('drops what the module had read, asks for nothing while hidden, and reads once when it is on screen again', async () => {
    const hook = mount(); await settle(); await focus();
    expect(hook.result.current.progressBody.state).toMatchObject({ status: 'ready', current: { data: { version: 1 } } });
    blur(); hook.rerender({ hidden: ['progress', 'week'] }); await settle();
    // Two weights and a session while hidden, then the interval: none of it brings the hidden reads back.
    const hidden = await issued(async () => {
      write(`body/weights/${DAY}`); await focus(); blur(); write('training/sessions/s/finish'); await focus();
      clock += HOME_FOCUS_REFRESH_MS + 1_000; blur(); await focus(); await foreground();
      await act(async () => { await hook.result.current.refresh(); });
      act(() => hook.result.current.invalidate());
    });
    expect(names(hidden)).toEqual(['home', 'today']);
    expect(hook.result.current.progressBody.state.status).toBe('loading');
    // Switched on from Ajustes, with Inicio behind it: nothing is asked for yet, and the old value does not come back.
    mockVersion = 2; blur();
    expect(await issued(() => { hook.rerender({ hidden: [] }); })).toEqual({});
    expect(hook.result.current.progressBody.state.status).toBe('loading');
    const shown = await issued(focus);
    expect(shown).toMatchObject({ progressBody: 1, progressRecords: 1, habits: 1, training: 1 });
    expect(shown.calories).toBe(1);
    expect(hook.result.current.progressBody.state).toMatchObject({ status: 'ready', current: { data: { version: 2 } } });
    // Caught up: the next focus inside the interval reads nothing.
    clock += 1_000; blur();
    expect(await issued(focus)).toEqual({});
    hook.unmount();
  });
  it('the shared week report comes back as loading, never as an error nor with the calories from before', async () => {
    const hook = mount(); await settle(); await focus();
    const seen: string[] = [];
    const look = () => { const { state } = hook.result.current.calories; seen.push(state.status === 'ready' ? `v${(state.current.data as never as { version: number }).version}` : state.status); };
    look(); blur(); hook.rerender({ hidden: ['week'] }); await settle(); look();
    write(`nutrition/days/${DAY}/meals`); mockVersion = 2;
    // Switched on in Ajustes: Inicio already draws the module behind it.
    hook.rerender({ hidden: [] }); look();
    mockGate.hold = new Map();
    await focus(); look();
    await act(async () => { mockGate.hold!.get('calories')!.forEach(finish => finish()); await Promise.resolve(); });
    await settle(); look();
    expect(seen).toEqual(['v1', 'loading', 'loading', 'loading', 'v2']);
    hook.unmount();
  });
  it('a report Nutrición confirmed seconds ago answers at once, without a request', async () => {
    const hook = mount(['week']); await settle(); await focus(); blur();
    const report = renderHook(() => useNutritionReportResource(client, { period: 'custom', from: '2026-10-05', to: DAY })); await settle(); report.unmount();
    clock += 5_000;
    hook.rerender({ hidden: [] });
    expect(await issued(focus)).toEqual({ habits: 1, training: 1 });
    expect(hook.result.current.calories.state.status).toBe('ready');
    hook.unmount();
  });
  it('a report that fails on the way back says so', async () => {
    const hook = mount(['week']); await settle(); await focus(); blur();
    mockOffline.add('calories');
    hook.rerender({ hidden: [] }); await focus();
    expect(hook.result.current.calories.state.status).toBe('unavailable');
    hook.unmount();
  });
  it('turning a module off and on before coming back costs one read, not one per switch', async () => {
    const hook = mount(); await settle(); await focus(); blur();
    const reads = await issued(async () => {
      for (const hidden of [['progress'], [], ['progress'], []] as HomeModule[][]) { hook.rerender({ hidden }); await settle(); }
      await focus();
    });
    expect(reads).toEqual({ progressBody: 1, progressRecords: 1 });
    hook.unmount();
  });
  it('a read in flight when its module is hidden is dropped: it never lands', async () => {
    mockGate.hold = new Map();
    const hook = mount(); await settle(); await focus(); blur();
    hook.rerender({ hidden: ['progress', 'week'] });
    await act(async () => { for (const queue of mockGate.hold!.values()) queue.forEach(finish => finish()); await Promise.resolve(); });
    await settle();
    for (const read of ['progressBody', 'progressRecords', 'habits', 'training'] as const) expect([read, hook.result.current[read].state.status]).toEqual([read, 'loading']);
    expect(hook.result.current.home.state.status).toBe('ready');
    hook.unmount();
  });
});

describe('shared consumers keep theirs', () => {
  it('Nutrición keeps its week report, and its read in flight, when Inicio stops needing it', async () => {
    mockGate.hold = new Map();
    const report = renderHook(() => useNutritionReportResource(client, { period: 'custom', from: '2026-10-05', to: DAY }));
    const hook = mount(); await settle(); await focus();
    expect(mockCounts.calories).toBe(1); // one shared request
    hook.rerender({ hidden: ['week'] }); await settle();
    await act(async () => { mockGate.hold!.get('calories')!.forEach(finish => finish()); await Promise.resolve(); });
    await settle();
    expect(report.result.current.state).toMatchObject({ status: 'ready', current: { data: { name: 'calories' } } });
    expect(mockCounts.calories).toBe(1);
    report.unmount(); hook.unmount();
  });
  it('Entrenar still finds the summary Inicio confirmed, with every module hidden', async () => {
    const hook = mount(['training', 'nutrition', 'supplements', 'week', 'metrics', 'progress']); await settle(); await focus();
    expect(await issued(() => confirmedReads(client).ensure(sharedHomeRead(client, DAY), 'initial'))).toEqual({});
    hook.unmount();
  });
  it('the next screens are prepared as soon as what Inicio shows settled: a hidden read never holds them', async () => {
    mockOffline.add('progressBody');
    const hook = mount(['week', 'progress']); await focus();
    expect(mockWeek).toHaveBeenCalled();
    hook.unmount();
  });
});
