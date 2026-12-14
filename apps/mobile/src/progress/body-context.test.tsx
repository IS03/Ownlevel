import { act, fireEvent, render, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Modal, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider, spacing } from '@/design-system';
import type { ProgressBodyMetric } from '@/api/progress';
import { reportFixture } from '@/nutrition/report-fixture.test-helper';
import { BodyIntervalContext, BodyTimelineContext, WeeklyWeightReference } from './body-context';
import { pressFittedMark } from './fitted-chart.test-helper';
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
let mockReport = reportFixture({ period: 'custom', from: '2026-10-01', to: '2026-10-03' });
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));
jest.mock('@/stages/stages-provider', () => ({ useNutritionStages: () => null }));
jest.mock('./use-progress-resource', () => ({ useProgressResource: (_c: unknown, key: string, load: unknown) => {
  mockRead(key, load);
  const data = mockUnavailable ? undefined : key.includes('nutrition') ? mockReport : key.includes('training') ? mockTraining : key.includes('|metric.sleep|') ? mockSleepHistory : undefined;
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
  mockRead.mockClear();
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
    const view = wrap(<BodyIntervalContext range={range} />);
    expect(view.getByText('2.400 kcal')).toBeTruthy(); expect(view.getByText('0 g')).toBeTruthy();
    expect(view.getByText(/Días con dato de 2 cerrados · Calorías: 2 \(1 parcial\) · Proteína: 1/)).toBeTruthy();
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
    expect(view.getByText(/sin registro corporal en esta fecha/)).toBeTruthy();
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
    expect(view.getByText('Sin dato de este nutriente en esta fecha')).toBeTruthy();
  });
  it('labels today as in progress instead of implying a closed day', () => {
    mockReport.days = mockReport.days.map(d => ({ ...d, isToday: d.date === '2026-10-03' }));
    const view = wrap(<BodyTimelineContext range={range} metric={metric} selectedDate="2026-10-03" onSelect={jest.fn()} />);
    fireEvent.press(view.getByRole('button', { name: 'Ver junto a…' }));
    expect(view.getByText('Hoy en curso; no entra en el promedio.')).toBeTruthy();
  });
  it('groups training in one honest summary: plurals, one group per exercise, no jump to Entrenar', () => {
    const view = wrap(<BodyIntervalContext range={range} />);
    fireEvent.press(view.getByRole('button', { name: 'Mirar, Alimentación' }));
    fireEvent.press(view.getByRole('button', { name: /Entrenamiento/ }));
    finishDismiss(view);
    expect(view.getByRole('button', { name: 'Mirar, Entrenamiento' })).toBeTruthy();
    expect(mockRead.mock.calls.some(([key]) => String(key).startsWith('body-context-training|2026-10-01|2026-10-03'))).toBe(true);
    expect(view.getByText(/1 sesión · 1 serie/)).toBeTruthy();
    expect(view.getByText('1 serie')).toBeTruthy();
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
