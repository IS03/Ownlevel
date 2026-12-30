// First import on purpose: the hoisted mock factories below use `jest` from here, and `@/design-system` already loads
// `@/nutrition/day-format` (app-sheet → integrations/open-surfaces → integrations/store), which runs one of them.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import type { MobileApiClient } from '@/api/client';
import type { MobileNutritionDayResponse, NutritionDayMetric } from '@/api/nutrition-day';
import { clearConfirmedReads, confirmedReads } from '@/api/confirmed-read-cache';
import { nutritionDayRead } from '@/nutrition/day-resource';
import { nutritionFixture } from '@/nutrition/day-fixture.test-helper';
import { definition as mockDefinition } from '@/metrics/definitions-fixture.test-helper';
import {
  useHomeMetricEntry,
  type QuickMetricTap,
} from './use-home-metric-entry';
const mockRead = jest.fn<MobileApiClient['read']>(),
  mockRequest = jest.fn<MobileApiClient['request']>();
const mockClient = { read: mockRead, request: mockRequest };
const mockOtherClient = { read: jest.fn<MobileApiClient['read']>(), request: mockRequest };
const mockMemory = new Map<string, string>();
let mockUserId = 'owner';
let mockDate = '2026-10-02';
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockUserId === 'owner' ? mockClient : mockOtherClient }) }));
jest.mock('expo-symbols',()=>({SymbolView:()=>null}));
jest.mock('@/auth', () => ({
  useMobileAuth: () => ({ session: { user: { id: mockUserId } } }),
}));
jest.mock('@/nutrition/day-format', () => ({
  ...jest.requireActual<object>('@/nutrition/day-format'),
  nutritionToday: () => mockDate,
}));
jest.mock('@/metrics/presentation-provider', () => ({
  useMetricPresentations: () => [
    mockDefinition({
      id: '41100000-0000-4000-8000-000000000003',
      name: 'Agua',
      systemKey: 'water',
      valueType: 'decimal',
      unit: 'L',
      quickValue: 0.25,
      icon: 'book',
    }),
  ],
}));
jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(callback, [callback]);
  },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockMemory.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      mockMemory.set(k, v);
    },
    removeItem: async (k: string) => {
      mockMemory.delete(k);
    },
  },
}));
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
let day: MobileNutritionDayResponse;
const metric = () => {
  if (day.activity.status !== 'ok') throw new Error('fixture');
  return day.activity.data.metrics[0];
};
const tap = (): QuickMetricTap => ({
  value: metric().value,
  updatedAt: metric().updatedAt,
  definitionUpdatedAt: metric().definitionUpdatedAt,
  portion: 0.25,
  date: day.date,
});
const id = '41100000-0000-4000-8000-000000000003';
beforeEach(() => {
  clearConfirmedReads(mockClient as MobileApiClient);
  clearConfirmedReads(mockOtherClient as MobileApiClient);
  jest.clearAllMocks();
  jest.useRealTimers();
  mockUserId = 'owner';
  mockDate = '2026-10-02';
  mockMemory.clear();
  day = nutritionFixture();
  metric().value = 1.5;
  mockRead.mockImplementation(
    async () =>
      ({ status: 'ok', data: JSON.parse(JSON.stringify(day)), meta }) as never,
  );
  mockRequest.mockImplementation(async (options) => {
    const intent = options.body as {
      changes: { value: number; expectedUpdatedAt: string | null }[];
    };
    if (intent.changes[0].expectedUpdatedAt !== metric().updatedAt)
      return {
        status: 'conflict',
        code: 'METRICS_CHANGED',
        message: 'El valor cambió.',
        meta,
      } as never;
    metric().value = intent.changes[0].value;
    metric().updatedAt = '2026-10-02T13:00:00.123456Z';
    return {
      status: 'ok',
      data: { status: 'saved', operation: 'metrics', date: day.date },
      meta,
    } as never;
  });
});
async function mountMetricEntry() {
  let model!: ReturnType<typeof useHomeMetricEntry>;
  function Harness() {
    model = useHomeMetricEntry(() => {});
    return <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, bottom: 83, left: 0, right: 0 } }}>
      <OwnlevelThemeProvider initialMode="light">{model.element}</OwnlevelThemeProvider>
    </SafeAreaProvider>;
  }
  const view = render(<Harness />);
  await waitFor(() => expect(model.locked).toBe(false));
  return { ...view, current: () => model, rerenderHome: () => view.rerender(<Harness />) };
}

describe('Home quick entry orchestration', () => {
  it('keeps the cold editor pending through 1,499 ms and opens at 1,500 ms', async () => {
    const view = await mountMetricEntry();
    expect(mockRead).not.toHaveBeenCalled();
    jest.useFakeTimers();
    mockRead.mockImplementationOnce(() => new Promise(resolve => setTimeout(() => resolve({ status: 'ok', data: JSON.parse(JSON.stringify(day)), meta }), 1500)) as never);
    const started = jest.now();
    act(() => { void view.current().open(metric(), day.date); });
    expect(jest.now() - started).toBe(0);
    expect(view.getByTestId('nutrition-metric-preparing')).toBeTruthy();
    await act(async () => { await jest.advanceTimersByTimeAsync(1499); });
    expect(jest.now() - started).toBe(1499);
    expect(view.queryByTestId('nutrition-metric-sheet')).toBeNull();
    await act(async () => { await jest.advanceTimersByTimeAsync(1); });
    expect(jest.now() - started).toBe(1500);
    expect(view.getByTestId('nutrition-metric-sheet')).toBeTruthy();
    expect(view.getByLabelText('Valor de Agua')).toBeTruthy();
    expect(mockRead).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
  it('uses a hot full-day confirmation to open immediately without a dedicated read', async () => {
    const cache = confirmedReads(mockClient as MobileApiClient), resource = nutritionDayRead(mockClient as MobileApiClient, day.date);
    await act(async () => { await cache.ensure(resource, 'initial'); });
    mockRead.mockClear();
    const view = await mountMetricEntry();
    expect(mockRead).not.toHaveBeenCalled();
    jest.useFakeTimers();
    const started = jest.now();
    act(() => { void view.current().open(metric(), day.date); });
    expect(jest.now() - started).toBe(0);
    expect(view.getByTestId('nutrition-metric-sheet')).toBeTruthy();
    expect(view.getByLabelText('Valor de Agua')).toBeTruthy();
    expect(mockRead).not.toHaveBeenCalled();
    jest.useRealTimers();
  });
  it('joins an existing day refresh instead of issuing a second read', async () => {
    let release!: (value: unknown) => void;
    mockRead.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }) as never);
    const cache = confirmedReads(mockClient as MobileApiClient), resource = nutritionDayRead(mockClient as MobileApiClient, day.date);
    void cache.ensure(resource, 'initial');
    await waitFor(() => expect(mockRead).toHaveBeenCalledTimes(1));
    const view = await mountMetricEntry();
    act(() => { void view.current().open(metric(), day.date); });
    expect(view.getByTestId('nutrition-metric-preparing')).toBeTruthy();
    await act(async () => { release({ status: 'ok', data: JSON.parse(JSON.stringify(day)), meta }); });
    expect(view.getByTestId('nutrition-metric-sheet')).toBeTruthy();
    expect(mockRead).toHaveBeenCalledTimes(1);
  });
  it('does not create a draft when the metric type or unit changed', async () => {
    const changed = JSON.parse(JSON.stringify(day)) as MobileNutritionDayResponse;
    if (changed.activity.status !== 'ok') throw new Error('fixture');
    changed.activity.data.metrics[0].unit = 'ml';
    mockRead.mockImplementationOnce(async () => ({ status: 'ok', data: changed, meta }) as never);
    const view = await mountMetricEntry();
    act(() => { void view.current().open(metric(), day.date); });
    expect(view.getByTestId('nutrition-metric-preparing')).toBeTruthy();
    expect(await view.findByText(/Esta métrica cambió/)).toBeTruthy();
    expect(view.queryByLabelText('Valor de Agua')).toBeNull();
    expect(view.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });
  it('offers a retry after the shared day confirmation fails', async () => {
    mockRead.mockImplementationOnce(async () => ({ status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } }) as never);
    const view = await mountMetricEntry();
    act(() => { void view.current().open(metric(), day.date); });
    expect(await view.findByRole('button', { name: 'Reintentar' })).toBeTruthy();
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Reintentar' })); });
    expect(view.getByLabelText('Valor de Agua')).toBeTruthy();
    expect(mockRead).toHaveBeenCalledTimes(2);
  });
  it('abandons a pending open when dismissal starts, even if the day read then resolves', async () => {
    let release!: (value: unknown) => void;
    mockRead.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }) as never);
    const view = await mountMetricEntry();
    act(() => { void view.current().open(metric(), day.date); });
    const sheet = view.UNSAFE_root.findAll(node => node.props.testID === 'nutrition-metric-editor')[0];
    expect(sheet).toBeTruthy();
    act(() => { sheet!.props.beforeDismiss(() => {}); });
    await act(async () => { release({ status: 'ok', data: JSON.parse(JSON.stringify(day)), meta }); });
    expect(view.queryByLabelText('Valor de Agua')).toBeNull();
    expect(view.queryByTestId('nutrition-metric-sheet')).toBeNull();
  });
  it('does not present a pending editor after the signed-in account changes', async () => {
    let release!: (value: unknown) => void;
    mockRead.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }) as never);
    const view = await mountMetricEntry();
    act(() => { void view.current().open(metric(), day.date); });
    expect(view.getByTestId('nutrition-metric-preparing')).toBeTruthy();
    mockUserId = 'another-owner';
    view.rerenderHome();
    await act(async () => { release({ status: 'ok', data: JSON.parse(JSON.stringify(day)), meta }); });
    expect(view.queryByTestId('nutrition-metric-sheet')).toBeNull();
    expect(view.queryByLabelText('Valor de Agua')).toBeNull();
    expect(view.queryByTestId('nutrition-metric-preparing')).toBeNull();
    expect(mockOtherClient.read).not.toHaveBeenCalled();
  });
  it('discards the response after midnight and rejects taps from the previous day', async () => {
    let release!: (value: unknown) => void;
    mockRead.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }) as never);
    const view = await mountMetricEntry();
    act(() => { void view.current().open(metric(), day.date); });
    expect(view.getByTestId('nutrition-metric-preparing')).toBeTruthy();
    mockDate = '2026-10-03';
    await act(async () => { release({ status: 'ok', data: structuredClone(day), meta }); });
    expect(view.queryByTestId('nutrition-metric-editor')).toBeNull();
    expect(view.current().locked).toBe(false);

    await act(async () => { await view.current().open(metric(), day.date); });
    expect(view.current().error).toBe('Cambió el día. Volvé a tocar la métrica.');
    expect(view.queryByTestId('nutrition-metric-editor')).toBeNull();
    expect(mockRead).toHaveBeenCalledTimes(1);
  });
  it('refreshes a confirmed day whose metric data cannot authorize an edit', async () => {
    const cache = confirmedReads(mockClient as MobileApiClient);
    const resource = nutritionDayRead(mockClient as MobileApiClient, day.date);
    const incomplete = structuredClone(day);
    if (incomplete.activity.status !== 'ok') throw new Error('fixture');
    incomplete.activity.data.metrics = [];
    mockRead.mockResolvedValueOnce({ status: 'ok', data: incomplete, meta } as never);
    await cache.ensure(resource, 'initial');
    mockRead.mockClear();
    const view = await mountMetricEntry();
    act(() => { void view.current().open(metric(), day.date); });
    expect(view.getByTestId('nutrition-metric-preparing')).toBeTruthy();
    expect(await view.findByLabelText('Valor de Agua')).toBeTruthy();
    expect(mockRead).toHaveBeenCalledTimes(1);
  });
  it('switches to the latest metric tapped while the shared day read is pending', async () => {
    let release!: (value: unknown) => void;
    const secondId = '41100000-0000-4000-8000-000000000004';
    const secondMetric: NutritionDayMetric = { ...metric(), id: secondId, label: 'Pasos', unit: 'pasos', valueType: 'integer', systemKey: 'steps' };
    if (day.activity.status !== 'ok') throw new Error('fixture');
    day.activity.data.metrics.push(secondMetric);
    mockRead.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }) as never);
    const view = await mountMetricEntry();
    act(() => { void view.current().open(metric(), day.date); });
    act(() => { void view.current().open(secondMetric, day.date); });
    expect(view.getByText('Pasos')).toBeTruthy();
    await act(async () => { release({ status: 'ok', data: JSON.parse(JSON.stringify(day)), meta }); });
    expect(view.getByLabelText('Valor de Pasos')).toBeTruthy();
    expect(view.queryByLabelText('Valor de Agua')).toBeNull();
    expect(mockRead).toHaveBeenCalledTimes(1);
  });
  it('shows recovery only after confirmed readback fails, never while it is still pending', async()=>{
    let model!:ReturnType<typeof useHomeMetricEntry>;
    function Harness(){model=useHomeMetricEntry(()=>{});return <SafeAreaProvider initialMetrics={{frame:{x:0,y:0,width:390,height:844},insets:{top:44,bottom:83,left:0,right:0}}}><OwnlevelThemeProvider initialMode="light">{model.element}</OwnlevelThemeProvider></SafeAreaProvider>;}
    const view=render(<Harness/>);await waitFor(()=>expect(model.locked).toBe(false));
    const held:((value:unknown)=>void)[]=[];let afterWrite=false;
    const original=mockRequest.getMockImplementation()!;
    mockRequest.mockImplementationOnce(async options=>{const result=await original(options);afterWrite=true;return result;});
    mockRead.mockImplementation(async()=>afterWrite?new Promise(done=>held.push(done)) as never:({status:'ok',data:JSON.parse(JSON.stringify(day)),meta}) as never);
    let flight!:Promise<void>;
    await act(async()=>{flight=model.open(metric(), day.date, tap());});await waitFor(()=>expect(held.length).toBeGreaterThan(0));
    expect(view.getByText('Guardando agua…')).toBeTruthy();expect(view.queryByRole('button',{name:'Actualizar el día'})).toBeNull();
    expect(view.queryByTestId('nutrition-metric-notice')).toBeNull();
    await act(async()=>{for(const release of held)release({status:'unavailable',reason:'network',meta:{...meta,outcome:'unavailable'}});await flight;});
    expect(view.getByText('Guardado. Falta actualizar el día')).toBeTruthy();
    afterWrite=false;await act(async()=>{fireEvent.press(view.getByRole('button',{name:'Actualizar el día'}));});
    expect(mockRequest).toHaveBeenCalledTimes(1);expect(view.getByText('Agua: 1,75 L')).toBeTruthy();
  });
  it('shows the confirmed notice in the Home stack above the tab bar, and a VoiceOver dismissal hides it without a second write (#472)', async()=>{
    let model!:ReturnType<typeof useHomeMetricEntry>;
    function Harness(){model=useHomeMetricEntry(()=>{});return <SafeAreaProvider initialMetrics={{frame:{x:0,y:0,width:390,height:844},insets:{top:44,bottom:83,left:0,right:0}}}><OwnlevelThemeProvider initialMode="light">{model.element}</OwnlevelThemeProvider></SafeAreaProvider>;}
    const view=render(<Harness/>);await waitFor(()=>expect(model.locked).toBe(false));
    await act(async()=>{await model.open(metric(), day.date, tap());});
    const notice=await view.findByTestId('nutrition-metric-notice');
    expect(StyleSheet.flatten(notice.props.style).position).toBeUndefined();
    expect(view.getByRole('button',{name:'Deshacer cambio de métrica'})).toBeTruthy();
    fireEvent(view.getByLabelText('Registrado. Agua: 1,75 L'),'accessibilityAction',{nativeEvent:{actionName:'dismiss'}});
    expect(view.queryByTestId('nutrition-metric-notice')).toBeNull();expect(mockRequest).toHaveBeenCalledTimes(1);
  });
  it('blocks the second synchronous tap and writes the displayed snapshot exactly once', async () => {
    const onSaved = jest.fn(),
      hook = renderHook(() => useHomeMetricEntry(onSaved));
    await waitFor(() => expect(hook.result.current.locked).toBe(false));
    const visible = tap();
    await act(async () => {
      await Promise.all([
        hook.result.current.open(metric(), day.date, visible),
        hook.result.current.open(metric(), day.date, visible),
      ]);
    });
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(metric().value).toBe(1.75);
    expect(onSaved).toHaveBeenCalled();
    expect(mockRequest.mock.calls[0][0].body).toMatchObject({
      operation: 'metrics',
      changes: [
        { metricId: id, value: 1.75, expectedUpdatedAt: visible.updatedAt },
      ],
    });
  });
  it('a server conflict rereads without another increment; a stale visible timestamp also never writes', async () => {
    const cache = confirmedReads(mockClient as MobileApiClient), resource = nutritionDayRead(mockClient as MobileApiClient, day.date);
    await act(async () => { await cache.ensure(resource, 'initial'); });
    const hook = renderHook(() => useHomeMetricEntry(jest.fn()));
    await waitFor(() => expect(hook.result.current.locked).toBe(false));
    const visibleMetric = { ...metric() }, visible = tap();
    metric().value = 2;
    metric().updatedAt = '2026-10-02T12:00:00.000001Z';
    await act(async () => {
      await hook.result.current.open(visibleMetric, day.date, visible);
    });
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(metric().value).toBe(2);
    expect(hook.result.current.error).toBeNull();
    const stale = { ...tap(), updatedAt: '2026-10-02T12:00:00.000002Z' };
    await act(async () => {
      await hook.result.current.open(visibleMetric, day.date, stale);
    });
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(metric().value).toBe(2);
  });
});
