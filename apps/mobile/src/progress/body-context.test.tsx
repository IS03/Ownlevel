import { act, fireEvent, render, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Modal, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider, spacing } from '@/design-system';
import type { ProgressBodyMetric } from '@/api/progress';
import { reportFixture } from '@/nutrition/report-fixture.test-helper';
import { BodyIntervalContext, BodyTimelineContext, WeeklyWeightReference } from './body-context';
import { pressFittedMark } from './fitted-chart.test-helper';
import { FittedChart } from './fitted-chart';
import { useState } from 'react';
const mockPush = jest.fn(), mockRead = jest.fn();
const mockClient = {};
let mockUnavailable = false;
const mockSleep = { id: 'sleep', name: 'Horas de sueño', unit: 'h', isActive: true };
const mockHydration = { id: 'water', name: 'Hidratación', unit: 'L', isActive: true };
const mockArchived = { id: 'archived', name: 'Métrica archivada', unit: 'g', isActive: false };
let mockDefinitions = [mockSleep, mockHydration, mockArchived];
let mockRefreshingMetrics = false;
let mockMetricsUnavailable = false;
const mockTraining = { summary: { sessions: 1, sets: 1, minutes: 50 }, muscles: [{ key: 'back', label: 'Espalda', sets: 1 }] };
const mockSleepHistory = {
  measure: { label: 'Horas de sueño', unit: 'h', valueType: 'number', aggregation: 'average' },
  current: { value: 7, coverage: { days: 1, eligible: 3 }, series: null },
};
const mockGroupedId = 'c1000000-0000-4000-8000-000000000001';
const mockGroupedHistory = {
  today: '2026-10-03',
  measure: { label: 'Horas de sueño', unit: 'h', valueType: 'decimal', aggregation: 'average' },
  current: { value: 0, coverage: { days: 2, eligible: 3 }, series: [
    { start: '2026-10-01', end: '2026-10-02', value: 0 },
    { start: '2026-10-03', end: '2026-10-03', value: null },
  ] },
};
let mockReport = reportFixture({ period: 'custom', from: '2026-10-01', to: '2026-10-03' });
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));
jest.mock('@/stages/stages-provider', () => ({ useNutritionStages: () => null }));
jest.mock('./use-progress-resource', () => ({ useProgressResource: (_c: unknown, key: string, load: unknown) => {
  mockRead(key, load);
  const data = mockUnavailable ? undefined : key.includes('nutrition') ? mockReport : key.includes('training') ? mockTraining
    : key.includes('|metric.sleep|') ? mockSleepHistory : key.includes(`|metric.${mockGroupedId}|`) ? mockGroupedHistory : undefined;
  return { data, state: { status: mockUnavailable ? 'unavailable' : 'ready' }, refresh: jest.fn() };
} }));
jest.mock('@/api/use-cached-read', () => ({ useCachedRead: (_c: unknown, family: string, key: string, load: unknown) => {
  mockRead(key, load, family);
  const snapshot = () => mockMetricsUnavailable ? { status: 'unavailable' }
    : { status: 'ready', refreshing: mockRefreshingMetrics, current: { data: { definitions: mockDefinitions } } };
  const state = snapshot();
  return { data: state.current?.data, state, snapshot, refresh: jest.fn() };
} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useLocalSearchParams: () => ({}) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<typeof import('react-native-safe-area-context')>('react-native-safe-area-context'),
  initialWindowMetrics: { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } },
}));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() }, triggerHaptic: jest.fn() }));
const metric = { key: 'body.waist', label: 'Cintura', unit: 'cm', observations: [{ date: '2026-10-01', value: 80 }] } as ProgressBodyMetric;
const range = { start: '2026-10-01', end: '2026-10-03' };
const tree = (node: React.ReactNode, bottom = 34) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom } }}>
  <SafeAreaInsetsContext.Provider value={{ top: 47, left: 0, right: 0, bottom }}><OwnlevelThemeProvider initialMode="dark">{node}</OwnlevelThemeProvider></SafeAreaInsetsContext.Provider>
</SafeAreaProvider>;
const wrap = (node: React.ReactNode) => render(tree(node));
const finishDismiss = (view: ReturnType<typeof render>) => fireEvent(view.UNSAFE_getByType(Modal), 'dismiss');
beforeEach(() => {
  mockUnavailable = false;
  mockDefinitions = [mockSleep, mockHydration, mockArchived];
  mockRefreshingMetrics = false;
  mockMetricsUnavailable = false;
  mockRead.mockClear(); mockPush.mockClear();
  mockReport = reportFixture({ period: 'custom', from: range.start, to: range.end });
});
describe('Cuerpo interval and timeline context', () => {
  it('does not request context when endpoint exclusion leaves no days, or a timeline is closed', () => {
    const view = wrap(<BodyIntervalContext range={null} />);
    expect(view.getByText('No hay días intermedios para resumir contexto.')).toBeTruthy();
    expect(mockRead).not.toHaveBeenCalled();
    view.unmount(); wrap(<BodyTimelineContext range={range} metric={metric} selectedDate={null} onSelect={jest.fn()} />);
    expect(mockRead).not.toHaveBeenCalled();
  });
  it('shows each nutrient denominator and partial sums beside the numbers', () => {
    mockReport.summary.metrics.calories = { value: 2400, denominator: 2, partialDays: 1 };
    mockReport.summary.metrics.protein = { value: 0, denominator: 1, partialDays: 0 };
    mockReport.summary.metrics.targetCalories = { value: 2250, denominator: 1, partialDays: 0 };
    const view = wrap(<BodyIntervalContext range={range} />);
    expect(view.getByText('2.400 kcal')).toBeTruthy(); expect(view.getByText('0 g')).toBeTruthy();
    expect(view.getByText(/Días con dato de 2 cerrados · Calorías: 2 \(1 parcial\) · Proteína: 1/)).toBeTruthy();
    expect(view.getByText(/Objetivo 2\.250 kcal · 1 día/)).toBeTruthy();
    expect(mockRead.mock.calls[0][0]).toBe('body-context-nutrition|2026-10-01|2026-10-03');
  });
  it('preserves unavailable instead of claiming empty meals or zero intake', () => {
    mockUnavailable = true;
    const view = wrap(<BodyIntervalContext range={range} />);
    expect(view.getAllByText(/No significa que no haya registros/).length).toBeGreaterThan(0);
    expect(view.queryByText('0 kcal')).toBeNull();
  });
  it('aligns selection without borrowing a body record and returns food inspection to Cuerpo', async () => {
    const selected = jest.fn();
    const view = wrap(<BodyTimelineContext range={range} metric={metric} selectedDate="2026-10-02" onSelect={selected} />);
    fireEvent.press(view.getByRole('button', { name: 'Ver junto a…' }));
    expect(view.getByText(/No hay un registro corporal en esa fecha/)).toBeTruthy();
    const count = mockRead.mock.calls.length;
    pressFittedMark(view.getByTestId('body-context-chart-2026-10-01-bar'));
    expect(selected).toHaveBeenCalledWith('2026-10-01');
    expect(mockRead.mock.calls.length).toBe(count);
    fireEvent.press(view.getByRole('button', { name: 'Ver comidas de esa fecha' }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/nutrition', params: { date: '2026-10-02', fromProgressNutrition: '1', fromProgressBody: '1', fromProgressBodyMetric: 'body.waist' } });
    await act(async () => {});
  });
  it('keeps missing nutrient values as gaps in the timeline', () => {
    mockReport.days = mockReport.days.map(d => d.date === '2026-10-02' ? { ...d, nutrients: { ...d.nutrients, calories: { value: null, knownMeals: 0, missingMeals: 1, status: 'unknown' } } } : d);
    const view = wrap(<BodyTimelineContext range={range} metric={metric} selectedDate="2026-10-02" onSelect={jest.fn()} />);
    fireEvent.press(view.getByRole('button', { name: 'Ver junto a…' }));
    expect(view.getByTestId('body-context-chart-2026-10-02-gap')).toBeTruthy();
    expect(view.getByText(/Sin dato de este nutriente en esta fecha/)).toBeTruthy();
  });
  it('labels today as in progress instead of implying a closed day', () => {
    mockReport.days = mockReport.days.map(d => ({ ...d, isToday: d.date === '2026-10-03' }));
    const view = wrap(<BodyTimelineContext range={range} metric={metric} selectedDate="2026-10-03" onSelect={jest.fn()} />);
    fireEvent.press(view.getByRole('button', { name: 'Ver junto a…' }));
    expect(view.getByText(/Hoy en curso; no entra en el promedio\./)).toBeTruthy();
  });
  it('groups training in one honest summary: plurals, one group per exercise, no jump to Entrenar', () => {
    const view = wrap(<BodyIntervalContext range={range} />);
    fireEvent.press(view.getByRole('button', { name: 'Mirar, Alimentación' }));
    fireEvent.press(view.getByRole('button', { name: /Entrenamiento/ }));
    finishDismiss(view);
    expect(view.getByRole('button', { name: 'Mirar, Entrenamiento' })).toBeTruthy();
    expect(mockRead.mock.calls.some(([key]) => String(key).startsWith('body-context-training|2026-10-01|2026-10-03'))).toBe(true);
    expect(view.getByText('Sesiones')).toBeTruthy();
    expect(view.getByText('Series')).toBeTruthy();
    expect(view.getByText('0 h 50 min')).toBeTruthy();
    expect(view.getByText('1 serie')).toBeTruthy();
    expect(StyleSheet.flatten(view.getByTestId('body-context-muscle-back', { includeHiddenElements: true }).props.style).width).toBe('100%');
    expect(view.queryByRole('button', { name: 'Ver sesiones en el historial' })).toBeNull();
  });
  it.each(['interval', 'timeline'])('shows all active names and units without offering archived choices in %s', route => {
    const isTimeline = route === 'timeline';
    const view = wrap(isTimeline ? <BodyTimelineContext range={range} metric={metric} selectedDate={null} onSelect={jest.fn()} /> : <BodyIntervalContext range={range} />);
    if (isTimeline) fireEvent.press(view.getByRole('button', { name: 'Ver junto a…' }));
    expect(mockRead.mock.calls.some(([key]) => String(key).includes('choices'))).toBe(false);
    fireEvent.press(view.getByRole('button', { name: isTimeline ? 'Mirar, Calorías' : 'Mirar, Alimentación' }));
    expect(mockRead).toHaveBeenCalledWith('body-context-choices|2026-10-01|2026-10-03', expect.any(Function), 'progress-extra');
    expect(view.getByRole('header', { name: 'Métricas activas' })).toBeTruthy();
    if (isTimeline) {
      expect(view.getByRole('header', { name: 'Alimentación' })).toBeTruthy();
      expect(view.getByRole('header', { name: 'Entrenamiento' })).toBeTruthy();
      expect(view.getByRole('button', { name: 'Calorías, kcal', selected: true })).toBeTruthy();
    }
    expect(view.getByRole('button', { name: 'Hidratación, L' })).toBeTruthy();
    expect(view.queryByRole('button', { name: /Métrica archivada/ })).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Horas de sueño, h' }));
    finishDismiss(view);
    expect(view.getByRole('button', { name: 'Mirar, Horas de sueño · h' })).toBeTruthy();
    expect(view.getByText('7 h')).toBeTruthy();
    expect(mockRead.mock.calls.some(([key]) => String(key).endsWith(`|metric.sleep|${isTimeline}`))).toBe(true);
    fireEvent.press(view.getByRole('button', { name: 'Mirar, Horas de sueño · h' }));
    expect(view.getByRole('button', { name: 'Horas de sueño, h', selected: true })).toBeTruthy();
  });
  it('keeps the two plots mounted and aligned when inspecting, sliding or clearing an exact date', () => {
    function Linked() {
      const [date, setDate] = useState<string | null>(null);
      return <>
        <FittedChart testID="linked-body" mode="dots" showExtrema showScale={false} range={range}
          points={[{ key: range.start, start: range.start, end: range.start, value: 80, text: '1 de octubre, 80 cm' }]}
          selectedKey={date} selectedDate={date} onSelect={next => setDate(next === date ? null : next)} />
        <BodyTimelineContext range={range} metric={metric} selectedDate={date} onSelect={setDate} />
      </>;
    }
    const view = wrap(<Linked />);
    fireEvent.press(view.getByRole('button', { name: 'Ver junto a…' }));
    const body = view.getByTestId('linked-body-plot');
    const context = view.getByTestId('body-context-chart-plot');
    const inspection = view.getByTestId('body-point-inspection');
    const reserve = view.getByTestId('body-point-reading-reserve');
    const measure = reserve.findAll(node => typeof node.props.onLayout === 'function')[0];
    fireEvent(measure, 'layout', { nativeEvent: { layout: { height: 96 } } });

    pressFittedMark(view.getByTestId('linked-body-2026-10-01-mark'));
    expect(view.getByTestId('body-context-chart-2026-10-01-bar').props.accessibilityState.selected).toBe(true);
    const cursor = (id: string) => StyleSheet.flatten(view.getByTestId(`${id}-cursor`, { includeHiddenElements: true }).props.style).left;
    expect(cursor('linked-body')).toBe(cursor('body-context-chart'));
    const position = (date: string) => {
      const { left, width } = StyleSheet.flatten(view.getByTestId(`body-context-chart-${date}-bar`).props.style);
      return { nativeEvent: { locationX: left + width / 2 } };
    };
    fireEvent(context, 'pressIn', position(range.start));
    fireEvent(context, 'longPress', position(range.start));
    fireEvent(context, 'touchMove', position('2026-10-02'));
    expect(cursor('linked-body')).toBe(cursor('body-context-chart'));
    expect(within(inspection).getByText('2 oct 2026')).toBeTruthy();
    expect(within(inspection).getByText('No hay un registro corporal en esa fecha.')).toBeTruthy();
    expect(view.queryByRole('button', { name: 'Ver registro original' })).toBeNull();
    fireEvent(context, 'pressOut');
    fireEvent.press(view.getByRole('button', { name: 'Quitar selección del gráfico' }));
    expect(view.queryByTestId('linked-body-cursor', { includeHiddenElements: true })).toBeNull();
    expect(view.getByTestId('linked-body-plot')).toBe(body);
    expect(view.getByTestId('body-context-chart-plot')).toBe(context);
    expect(view.getByTestId('body-point-reading-reserve')).toBe(reserve);
    expect(reserve.props.style.minHeight).toBe(96);
  });
  it('preserves recorded zero in a grouped interval and links to that interval, never to an adjacent body date', () => {
    mockDefinitions = [{ ...mockSleep, id: mockGroupedId }];
    const view = wrap(<BodyTimelineContext range={range} metric={metric} selectedDate="2026-10-02" onSelect={jest.fn()} />);
    fireEvent.press(view.getByRole('button', { name: 'Ver junto a…' }));
    fireEvent.press(view.getByRole('button', { name: 'Mirar, Calorías' }));
    fireEvent.press(view.getByRole('button', { name: 'Horas de sueño, h' }));
    finishDismiss(view);
    const inspection = within(view.getByTestId('body-point-inspection'));
    expect(inspection.getByText('2 oct 2026')).toBeTruthy();
    expect(inspection.getByText('No hay un registro corporal en esa fecha.')).toBeTruthy();
    expect(inspection.getByText('Horas de sueño · 0 h')).toBeTruthy();
    expect(inspection.getByText(/1 oct 2026 → 2 oct 2026 · promedio por día con dato del intervalo/)).toBeTruthy();
    expect(view.getByText('Promedio por día con dato · 2 de 3 días con dato.')).toBeTruthy();
    fireEvent.press(inspection.getByRole('button', { name: 'Ver registros de la métrica' }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/progress/metrics',
      params: {
        date: '2026-10-01', fromMetricsChart: '1', metricsChartMetric: mockGroupedId,
        metricsChartStart: '2026-10-01', metricsChartEnd: '2026-10-02',
        fromProgressBody: '1', fromProgressBodyMetric: 'body.waist',
      },
    });
  });
  it('keeps an archived selection and its historical result until the user picks an alternative', () => {
    const screen = <BodyIntervalContext range={range} />;
    const view = wrap(screen);
    fireEvent.press(view.getByRole('button', { name: 'Mirar, Alimentación' }));
    fireEvent.press(view.getByRole('button', { name: 'Horas de sueño, h' }));
    finishDismiss(view);
    fireEvent.press(view.getByRole('button', { name: 'Mirar, Horas de sueño · h' }));
    mockDefinitions = [{ ...mockSleep, isActive: false }, mockHydration, mockArchived];
    view.rerender(tree(screen));
    expect(view.getByText(/Horas de sueño está archivada.*Seguís viendo su historial/)).toBeTruthy();
    expect(view.queryByRole('button', { name: 'Horas de sueño, h' })).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Cerrar Mirar' }));
    finishDismiss(view);
    expect(view.getByRole('button', { name: 'Mirar, Horas de sueño · h' })).toBeTruthy();
    expect(view.getByText('7 h')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Mirar, Horas de sueño · h' }));
    fireEvent.press(view.getByRole('button', { name: 'Hidratación, L' }));
    finishDismiss(view);
    expect(view.getByRole('button', { name: 'Mirar, Hidratación · L' })).toBeTruthy();
  });
  it('blocks a stale metric press before the refreshed options render and checks again after closing', () => {
    const view = wrap(<BodyIntervalContext range={range} />);
    fireEvent.press(view.getByRole('button', { name: 'Mirar, Alimentación' }));
    const sleep = view.getByRole('button', { name: 'Horas de sueño, h' });
    mockDefinitions = [{ ...mockSleep, isActive: false }, mockHydration];
    fireEvent.press(sleep);
    expect(view.getByRole('header', { name: 'Qué querés mirar' })).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Hidratación, L' }));
    mockDefinitions = [{ ...mockSleep, isActive: false }, { ...mockHydration, isActive: false }];
    finishDismiss(view);
    expect(view.getByRole('button', { name: 'Mirar, Alimentación' })).toBeTruthy();
    expect(mockRead.mock.calls.some(([key]) => String(key).includes('context-explore'))).toBe(false);
  });
  it('distinguishes revalidating, unavailable and successfully empty metrics', () => {
    const view = wrap(<BodyIntervalContext range={range} />);
    const update = () => view.rerender(tree(<BodyIntervalContext range={range} />));
    mockRefreshingMetrics = true;
    fireEvent.press(view.getByRole('button', { name: 'Mirar, Alimentación' }));
    expect(view.getByRole('button', { name: 'Horas de sueño, h', disabled: true })).toBeTruthy();
    expect(view.getByText('Actualizando tus métricas…')).toBeTruthy();
    mockRefreshingMetrics = false;
    mockMetricsUnavailable = true;
    update();
    expect(view.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(view.queryByText('No tenés métricas activas.')).toBeNull();
    mockMetricsUnavailable = false;
    mockDefinitions = [mockArchived];
    update();
    expect(view.getByText('No tenés métricas activas.')).toBeTruthy();
  });
  it('protects the window inset inside the scroll content without reserving the inherited tab inset', () => {
    mockDefinitions = Array.from({ length: 24 }, (_, index) => ({ id: `metric-${index}`, name: `Métrica ${index + 1}`, isActive: true, unit: 'g' }));
    const screen = <BodyIntervalContext range={range} />;
    const view = render(tree(screen, 83));
    fireEvent.press(view.getByRole('button', { name: 'Mirar, Alimentación' }));
    const scroll = () => view.UNSAFE_getByType(ScrollView);
    expect(scroll().props.contentInsetAdjustmentBehavior).toBe('never');
    expect(StyleSheet.flatten(scroll().props.style).flexShrink).toBe(1);
    expect(StyleSheet.flatten(view.getByTestId('body-context-picker').props.style).paddingBottom).toBeUndefined();
    expect(StyleSheet.flatten(scroll().props.contentContainerStyle).paddingBottom).toBe(34 + spacing.sm);
    expect(scroll().props.scrollIndicatorInsets).toEqual({ bottom: 34 });
    expect(within(view.getByTestId('body-context-picker-scroll')).getByRole('button', { name: 'Métrica 24, g' })).toBeTruthy();
  });
  it('does not read ineligible weekly references, nor replace exact weights by default', () => {
    const view = wrap(<WeeklyWeightReference a="2026-11-16" b="2026-11-18" today="2026-11-19" />);
    expect(mockRead).not.toHaveBeenCalled();
    fireEvent.press(view.getByRole('button', { name: 'Peso semanal de referencia' }));
    expect(view.getByText(/dos semanas distintas, completas y cerradas/)).toBeTruthy();
    expect(mockRead).not.toHaveBeenCalled();
  });
});
