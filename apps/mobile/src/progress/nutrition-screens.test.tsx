import { pressFittedMark } from './fitted-chart.test-helper';
import { useEffect } from 'react';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Dimensions, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import { parseNutritionReport, type ReportQuery } from '@/api/nutrition-report';
import { parseProgressNutritionTiming, type ProgressNutritionTiming } from '@/api/progress';
import { reportFixture } from '@/nutrition/report-fixture.test-helper';
import { ProgressRangeProvider, useProgressRange } from './progress-range-context';
import type { DateRange, ProgressRangeState } from './progress-range';
import { clearConfirmedReads, invalidateConfirmedReads } from '@/api/confirmed-read-cache';
import { NutritionTrendsScreen } from './nutrition-trends-screen';
import { ReturnToNutritionChart } from './nutrition-chart-navigation';
import { MealTimesScreen } from './meal-times-screen';

const TODAY = '2026-10-04',
  mockClient = {},
  mockPush = jest.fn(), mockNavigate = jest.fn();
let mockActiveClient: object | null = mockClient;
let mockParams: Record<string, string> = {};
const mockFocus = new Set<() => void | (() => void)>();
const mockReport = jest.fn<(client: unknown, q: ReportQuery) => Promise<unknown>>();
const mockTiming = jest.fn<(client: unknown, q: ReportQuery, compare: DateRange | null) => Promise<unknown>>();
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
  // Runs on mount, as before; the registry lets a test bring the screen back into view (#519).
  useFocusEffect: (callback: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(() => { mockFocus.add(callback); const release = callback(); return () => { mockFocus.delete(callback); release?.(); }; }, [callback]),
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockActiveClient }) }));
jest.mock('@/api/nutrition-report', () => ({
  ...jest.requireActual<typeof import('@/api/nutrition-report')>('@/api/nutrition-report'),
  fetchNutritionReport: (c: unknown, q: ReportQuery) => mockReport(c, q),
}));
jest.mock('@/api/progress', () => ({
  ...jest.requireActual<typeof import('@/api/progress')>('@/api/progress'),
  fetchProgressNutritionTiming: (c: unknown, q: ReportQuery, _s: unknown, compare: DateRange | null = null) =>
    mockTiming(c, q, compare),
}));
const rn = jest.requireActual<typeof import('react-native')>('react-native');
const ok = <T,>(data: T) => ({
  status: 'ok' as const,
  data,
  meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' as const },
});
const failure = {
  status: 'unavailable',
  reason: 'network',
  meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' },
};
const query = { period: 'custom' as const, from: '2026-10-01', to: TODAY };
/** Equal lengths share one plot keyed by the date of A; the A | B control picks whose date and meals it opens. */
const pressPairedB = (view: ReturnType<typeof wrap>) => {
  pressFittedMark(view.getByTestId('nutrition-chart-paired-2026-10-01-bar'));
  fireEvent.press(within(view.getByLabelText('Período de la fecha elegida')).getByRole('radio', { name: 'B' }));
};
const pairedB = (view: ReturnType<typeof wrap>) => ({
  day: view.getByTestId('nutrition-chart-paired-2026-10-01-bar').props.accessibilityState.selected,
  side: within(view.getByLabelText('Período de la fecha elegida')).getByRole('radio', { name: 'B' }).props.accessibilityState.checked,
});
const comparing: ProgressRangeState = { unit: 'month', anchor: TODAY, custom: null, compare: { kind: 'previous' } };
function report(q: ReportQuery = query) {
  const r = reportFixture(q),
    previous = q.from?.startsWith('2026-09');
  r.summary.metrics.calories = {
    value: previous ? 2195 : 2556,
    denominator: r.coverage.completedRegisteredDays,
    partialDays: 0,
  };
  r.summary.metrics.protein = {
    value: previous ? 144 : 156,
    denominator: r.coverage.completedRegisteredDays,
    partialDays: 0,
  };
  if (!previous)
    r.days = r.days.map((d) =>
      d.date === '2026-10-02'
        ? {
            ...d,
            hasNutrition: false,
            mealCount: 0,
            nutrients: Object.fromEntries(
              Object.keys(d.nutrients).map((k) => [k, { value: null, knownMeals: 0, missingMeals: 0, status: 'none' }]),
            ) as typeof d.nutrients,
          }
        : d,
    );
  return r;
}
function timing(q: ReportQuery = query, compare: DateRange | null = null): ProgressNutritionTiming {
  const t = {
    meals: 92,
    mealsWithTime: 86,
    kcal: 10000,
    proteinG: 1000,
    bands: (['morning', 'midday', 'afternoon', 'night'] as const).map((key, i) => ({
      key,
      kcal: [2200, 1200, 2500, 4100][i],
      proteinG: [300, 210, 310, 180][i],
      kcalShare: [0.22, 0.12, 0.25, 0.41][i],
      proteinShare: [0.3, 0.21, 0.31, 0.18][i],
    })),
  };
  return {
    today: TODAY,
    period: {
      preset: q.period,
      start: q.from ?? '2026-10-01',
      end: q.to ?? TODAY,
      days: Math.round((Date.parse(q.to ?? TODAY) - Date.parse(q.from ?? '2026-10-01')) / 86400000) + 1,
      previousStart: compare?.start ?? '2026-09-27',
      previousEnd: compare?.end ?? '2026-09-30',
      bucket: 'day',
      includesToday: q.to === TODAY,
    },
    current: t,
    reference: compare ? t : null,
  };
}
const tree = (el: React.ReactElement, initialState?: ProgressRangeState) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 47, left: 0, right: 0, bottom: 34 },
    }}
  >
    <OwnlevelThemeProvider initialMode="light">
      <ProgressRangeProvider initialToday={TODAY} initialState={initialState}>
        {el}
      </ProgressRangeProvider>
    </OwnlevelThemeProvider>
  </SafeAreaProvider>
);
const wrap = (el: React.ReactElement, initialState?: ProgressRangeState) => render(tree(el, initialState));
const flush = () =>
  act(async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  });
beforeEach(() => {
  mockActiveClient = mockClient;
  clearConfirmedReads(mockClient as never);
  jest.clearAllMocks(); mockReport.mockReset(); mockTiming.mockReset();
  mockParams = {};
  mockReport.mockImplementation(async (_c, q) => ok(report(q)));
  mockTiming.mockImplementation(async (_c, q, compare) => ok(timing(q, compare)));
});

describe('Progress Nutrition', () => {
  it('keeps the «Cuándo comés» row height while consulting, with a result and on failure (#310)', async () => {
    let finish!: (value: unknown) => void;
    mockTiming.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = wrap(<NutritionTrendsScreen />);
    await flush(); // the report is on screen; the timing read is still running
    const subtitle = () => within(view.getByTestId('nutrition-timing-entry')).getAllByText(/./).at(-1)!;
    const reserved = (node: ReturnType<typeof subtitle>) => StyleSheet.flatten(node.props.style).minHeight;
    expect(subtitle().props.children).toBe('Consultando comidas con hora…');
    const loading = reserved(subtitle());
    expect(loading).toBe(2 * 18 * Dimensions.get('window').fontScale); // two footnote lines, scaled
    await act(async () => { finish(ok(timing())); });
    expect(subtitle().props.children).not.toBe('Consultando comidas con hora…');
    expect(reserved(subtitle())).toBe(loading);
  });
  it('names missing meal days and omits the generic partial-report notice', async () => {
    mockReport.mockImplementation(async (_c, q) => { const data = report(q); data.status = 'partial'; data.coverage.missingDays = 2; return ok(data); });
    const view = wrap(<NutritionTrendsScreen />); await flush();
    expect(view.getByText('Faltan 2 días con comidas')).toBeTruthy();
    expect(view.queryByText('Reporte con cobertura parcial')).toBeNull();
    mockReport.mockImplementation(async (_c, q) => { const data = report(q); data.status = 'partial'; return ok(data); });
    clearConfirmedReads(mockClient as import('@/api/client').MobileApiClient); view.unmount();
    const complete = wrap(<NutritionTrendsScreen />); await flush();
    expect(complete.queryByText(/Faltan .* días con comidas/)).toBeNull();
  });
  it('shows the current report, real gaps, the preserved detail and navigation, without comparison', async () => {
    expect(parseNutritionReport(report())).toBeDefined();
    expect(parseProgressNutritionTiming(timing())).toBeDefined();
    const view = wrap(<NutritionTrendsScreen />);
    await flush();
    expect(mockReport).toHaveBeenCalledTimes(1);
    expect(mockReport).toHaveBeenLastCalledWith(mockClient, query);
    expect(within(view.getByTestId('nutrition-progress-summary')).getByText('2.556')).toBeTruthy();
    expect(within(view.getByTestId('nutrition-progress-summary')).getByText('156 g')).toBeTruthy();
    // How many days the averages cover is said once, not under every number.
    expect(within(view.getByTestId('nutrition-progress-summary')).getAllByText(/^Promedio de \d+ días? con dato/)).toHaveLength(1);
    expect(view.queryByText(/gris =|Frente a/)).toBeNull();
    // The legend only names what the chart shows (here: a gap), once.
    // #519 · The general explanations live in «Cómo leer el gráfico»: opening it is local.
    fireEvent.press(view.getByRole('button', { name: 'Cómo leer el gráfico' }));
    expect(view.getByText(/Hueco: ese día no tiene valor\. Línea en la base: cero registrado/)).toBeTruthy();
    expect(view.getByTestId('nutrition-chart-current-2026-10-02-gap')).toBeTruthy();
    expect(view.getByTestId('nutrition-topic-macros')).toBeTruthy();
    pressFittedMark(view.getByTestId('nutrition-chart-current-2026-10-01-bar'));
    expect(mockPush).not.toHaveBeenCalled();
    expect(within(view.getByTestId('nutrition-chart-inspection')).getByText('100 kcal')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: /^Ver comidas de ese día/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/nutrition', params: { date: '2026-10-01', fromProgressNutrition: '1' } });
    fireEvent.press(view.getByTestId('nutrition-timing-entry'));
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/progress/trends/meal-times');
    // Day by day opens a compact table; a day without meals says so, never 0 kcal.
    fireEvent.press(view.getByRole('button', { name: 'Día por día' }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/progress/trends/nutrition', params: { section: 'days' } });
  });
  it('opens every topic from the same confirmed report and returns from its original day to that topic', async () => {
    const view = wrap(<NutritionTrendsScreen />); await flush();
    const calls = mockReport.mock.calls.length;
    for (const section of ['protein', 'targets', 'macros', 'balance', 'days', 'coverage']) {
      mockParams = { section };
      view.rerender(tree(<NutritionTrendsScreen />)); await flush();
      expect(view.getByTestId('nutrition-topic-content')).toBeTruthy();
      expect(mockReport).toHaveBeenCalledTimes(calls);
    }
    mockParams = { section: 'protein' };
    view.rerender(tree(<NutritionTrendsScreen />)); await flush();
    fireEvent.press(view.getByRole('button', { name: /^01\/10\/2026/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/nutrition', params: { date: '2026-10-01', fromProgressNutrition: '1', fromProgressNutritionSection: 'protein' } });
  });
  it('keeps a server range notice visible in a topic and identifies the current side of a comparison', async () => {
    mockParams = { section: 'protein' };
    mockReport.mockImplementation(async (_c, q) => { const r = report(q); r.range.notice = 'El período se ajustó a las fechas disponibles.'; return ok(r); });
    const view = wrap(<NutritionTrendsScreen />, comparing); await flush();
    expect(view.getByText('El período se ajustó a las fechas disponibles.')).toBeTruthy();
    expect(view.getByText('A · 01/10/2026 – 04/10/2026')).toBeTruthy();
    expect(view.getByText('B · 01/09/2026 – 04/09/2026')).toBeTruthy();
    expect(mockReport).toHaveBeenCalledTimes(2);
  });
  it('reuses the confirmed B report in a topic, keeps A selected by default and switches sides without another read', async () => {
    const view = wrap(<NutritionTrendsScreen />, comparing); await flush();
    expect(mockReport).toHaveBeenCalledTimes(2);
    const reads = mockReport.mock.calls.length;
    mockParams = { section: 'protein' };
    view.rerender(tree(<NutritionTrendsScreen />, comparing)); await flush();

    expect(view.getByTestId('nutrition-topic-comparison')).toBeTruthy();
    const side = (name: string) => view.getByRole('radio', { name });
    expect(side('A').props.accessibilityState).toMatchObject({ checked: true });
    expect(side('B').props.accessibilityState).toMatchObject({ checked: false });
    expect(view.getByTestId('nutrition-topic-chart-paired')).toBeTruthy();
    fireEvent.press(side('B'));
    expect(side('B').props.accessibilityState).toMatchObject({ checked: true });
    expect(view.getByTestId('nutrition-topic-chart-paired')).toBeTruthy();
    expect(mockReport).toHaveBeenCalledTimes(reads);
  });
  it('keeps A visible in a topic when B fails, then retries B without rereading A', async () => {
    mockReport.mockImplementation(async (_c, q) => q.from?.startsWith('2026-09') ? failure : ok(report(q)));
    mockParams = { section: 'protein' };
    const view = wrap(<NutritionTrendsScreen />, comparing); await flush();
    expect(view.getByTestId('nutrition-protein-summary')).toBeTruthy();
    expect(view.getByText('No pudimos cargar el período de comparación')).toBeTruthy();
    expect(view.queryByTestId('nutrition-topic-chart-paired')).toBeNull();
    mockReport.mockImplementation(async (_c, q) => ok(report(q)));
    fireEvent.press(within(view.getByTestId('nutrition-comparison-error')).getByRole('button', { name: 'Reintentar' })); await flush();
    expect(view.getByTestId('nutrition-topic-comparison')).toBeTruthy();
    expect(mockReport).toHaveBeenCalledTimes(3);
  });
  it('uses paired evolution for equal seven-day ranges and separate common-scale charts for a shorter B', async () => {
    const sevenDays: ProgressRangeState = {
      ...comparing, unit: 'custom', custom: { start: '2026-09-28', end: TODAY },
    };
    mockParams = { section: 'macros' };
    const paired = wrap(<NutritionTrendsScreen />, sevenDays); await flush();
    expect(paired.getByTestId('nutrition-topic-chart-paired')).toBeTruthy();
    expect(paired.queryByTestId('nutrition-topic-chart-reference')).toBeNull();
    paired.unmount(); clearConfirmedReads(mockClient as never);

    const shortB: ProgressRangeState = {
      ...sevenDays, compare: { kind: 'custom', range: { start: '2026-10-01', end: '2026-10-03' } },
    };
    const separate = wrap(<NutritionTrendsScreen />, shortB); await flush();
    expect(separate.getByTestId('nutrition-topic-chart-reference')).toBeTruthy();
    expect(separate.queryByTestId('nutrition-topic-chart-paired')).toBeNull();
    expect(separate.getByText(/Escala común/)).toBeTruthy();
  });
  it('keeps topic history grouping and filter when switching A/B and opens the actual B date', async () => {
    mockParams = { section: 'protein' };
    const state: ProgressRangeState = {
      unit: 'custom', anchor: TODAY, custom: { start: '2026-09-08', end: '2026-09-14' },
      compare: { kind: 'custom', range: { start: '2026-09-01', end: '2026-09-07' } },
    };
    const view = wrap(<NutritionTrendsScreen />, state); await flush();
    const group = (label: string) => view.getByRole('radio', { name: label });
    fireEvent.press(group('Semana'));
    fireEvent.press(group('Con dato'));
    expect(group('Semana').props.accessibilityState).toMatchObject({ checked: true });
    expect(group('Con dato').props.accessibilityState).toMatchObject({ checked: true });

    fireEvent.press(view.getByRole('radio', { name: 'B' }));
    expect(group('Semana').props.accessibilityState).toMatchObject({ checked: true });
    expect(group('Con dato').props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.press(view.getByTestId('nutrition-history-week-2026-09-01'));
    fireEvent.press(view.getByTestId('nutrition-history-day-2026-09-01'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/nutrition', params: { date: '2026-09-01', fromProgressNutrition: '1', fromProgressNutritionSection: 'protein' } });
  });
  it('groups, filters and switches the macro locally while keeping the requested range', async () => {
    mockParams = { section: 'macros' };
    const state: ProgressRangeState = {
      unit: 'custom', anchor: TODAY, custom: { start: '2026-09-05', end: TODAY }, compare: { kind: 'previous' },
    };
    const view = wrap(<NutritionTrendsScreen />, state);
    await flush();
    expect(mockReport).toHaveBeenCalledWith(mockClient, { period: 'custom', from: '2026-09-05', to: TODAY });
    expect(view.getByTestId('nutrition-history-today')).toBeTruthy();
    const week = view.getByTestId('nutrition-history-week-2026-09-28');
    expect(week.props.accessibilityState.expanded).toBe(false);
    fireEvent.press(week);
    expect(view.getByTestId('nutrition-history-day-2026-10-01')).toBeTruthy();
    fireEvent.press(view.getByRole('radio', { name: /^Mes$/ }));
    fireEvent.press(view.getByRole('radio', { name: 'Carbos' }));
    expect(view.getByTestId('nutrition-history-month-2026-10-01')).toBeTruthy();
    fireEvent.press(view.getByRole('radio', { name: 'Sin dato' }));
    expect(view.getByTestId('nutrition-topic-chart-plot').props.accessibilityLabel).toMatch(/^A · Carbohidratos/);
    expect(view.getByTestId('nutrition-history-today')).toBeTruthy();
    expect(view.getByText('No hay días con este filtro.')).toBeTruthy();
    expect(mockReport).toHaveBeenCalledTimes(2);
    expect(mockTiming).not.toHaveBeenCalled();
  });
  it('opens the comparison from Explore without reading another report until it is applied', async () => {
    const view = wrap(<NutritionTrendsScreen />); await flush();
    const calls = mockReport.mock.calls.length;
    fireEvent.press(within(view.getByTestId('nutrition-explore')).getByRole('button', { name: 'Comparar períodos' }));
    expect(view.getByTestId('compare-ab')).toBeTruthy();
    expect(mockReport).toHaveBeenCalledTimes(calls);
  });
  it('keeps a shorter reference on its own calendar without padding or pairing positions', async () => {
    const initial: ProgressRangeState = {
      ...comparing,
      compare: { kind: 'custom', range: { start: '2026-09-01', end: '2026-09-02' } },
    };
    mockReport.mockImplementation(async (_c, q) => {
      const r = report(q); r.summary.metrics.protein = { ...r.summary.metrics.protein, value: q.from?.startsWith('2026-09') ? 156.43 : 156.85 }; return ok(r);
    });
    const view = wrap(<NutritionTrendsScreen />, initial);
    await flush();
    expect(mockReport).toHaveBeenCalledWith(mockClient, { period: 'custom', from: '2026-09-01', to: '2026-09-02' });
    // The difference is on screen, over the unrounded daily averages, each with its own days.
    const table = within(view.getByTestId('nutrition-comparison-table'));
    expect(table.getByText('B · 2.195 kcal por día · 1 día con dato')).toBeTruthy();
    expect(table.getByText('A − B · +361 kcal por día')).toBeTruthy();
    expect(table.getByText('A − B · +0,42 g por día')).toBeTruthy();
    expect(table.getByText(/^A · \d de \d días? finalizados? con registro$/)).toBeTruthy();
    expect(table.getByText(/^B · \d de \d días? finalizados? con registro$/)).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Cómo leer el gráfico' }));
    expect(view.getByText(/sin emparejar posiciones/)).toBeTruthy();

    expect(view.queryByTestId('nutrition-chart-reference-2-gap')).toBeNull();
    expect(within(view.getByTestId('nutrition-chart-series-reference')).getAllByTestId(/^nutrition-chart-reference-.*-(bar|gap)$/)).toHaveLength(2);
    expect(view.getByTestId('nutrition-chart-reference-2026-09-01-bar')).toBeTruthy();
  });
  it('pairs equal lengths in one plot, reads both dates at once and opens the meals of the chosen side', async () => {
    const view = wrap(<NutritionTrendsScreen />, comparing); await flush();
    expect(view.queryByTestId('nutrition-chart-series-reference')).toBeNull();
    pressFittedMark(view.getByTestId('nutrition-chart-paired-2026-10-02-bar')); // A has no data that day, B does
    const reading = within(view.getByTestId('nutrition-chart-readout'));
    expect(reading.getByText('Día 2 de 4')).toBeTruthy();
    expect(reading.getByText(/^A · Sin dato\s+B · [\d.]+ kcal$/)).toBeTruthy();
    expect(reading.getByText(/02\/10\/2026.*02\/09\/2026/)).toBeTruthy();
    fireEvent.press(within(view.getByLabelText('Período de la fecha elegida')).getByRole('radio', { name: 'B' }));
    fireEvent.press(view.getByRole('button', { name: /^Ver comidas de ese día/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/nutrition', params: { date: '2026-09-02', fromProgressNutrition: '1' } });
  });
  it('without a bar the reading names both averages, and clearing one keeps the chosen side', async () => {
    const view = wrap(<NutritionTrendsScreen />, comparing); await flush();
    const both = () => within(view.getByTestId('nutrition-chart-readout')).getByText(/^A · 2\.556 kcal\s+B · 2\.195 kcal$/);
    expect(both()).toBeTruthy();
    pressPairedB(view);
    fireEvent.press(view.getByRole('button', { name: 'Quitar selección del gráfico' }));
    expect(pairedB(view)).toEqual({ day: false, side: true });
    expect(both()).toBeTruthy();
  });
  it('warns on the landing when a target changed between A and B, and stays quiet when it did not', async () => {
    const goal = (b: number) => mockReport.mockImplementation(async (_c, q) => {
      const r = report(q); r.days = r.days.map(d => ({ ...d, targetCalories: q.from?.startsWith('2026-09') ? b : 2000, targetProteinG: 120 })); return ok(r);
    });
    goal(2200);
    const changed = wrap(<NutritionTrendsScreen />, comparing); await flush();
    expect(changed.getByTestId('nutrition-comparison-goals-changed')).toBeTruthy();
    changed.unmount(); clearConfirmedReads(mockClient as never); goal(2000);
    const same = wrap(<NutritionTrendsScreen />, comparing); await flush();
    expect(same.getByTestId('nutrition-comparison-table')).toBeTruthy();
    expect(same.queryByTestId('nutrition-comparison-goals-changed')).toBeNull();
  });
  it('«Qué datos hay» shows the coverage of B as data, without subtracting it', async () => {
    mockParams = { section: 'coverage' };
    const view = wrap(<NutritionTrendsScreen />, comparing); await flush();
    const table = within(view.getByTestId('nutrition-coverage-comparison'));
    expect(table.getByText('B · 01/09/2026 – 04/09/2026')).toBeTruthy();
    expect(table.getAllByText(/^B · .*con dato/)).toHaveLength(4);
    expect(table.queryByText(/A − B/)).toBeNull();
  });
  it('keeps A visible when B fails, and never presents a failed A as empty', async () => {
    mockReport.mockImplementation(async (_c, q) => (q.from?.startsWith('2026-09') ? failure : ok(report(q))));
    const view = wrap(<NutritionTrendsScreen />, comparing);
    await flush();
    expect(view.getByText('No pudimos cargar el período de comparación')).toBeTruthy();
    expect(view.getByTestId('nutrition-progress-summary')).toBeTruthy();

    expect(view.queryByTestId('nutrition-chart-series-reference')).toBeNull();
    expect(view.queryByRole('button', { name: /^Ver comidas de ese día/ })).toBeNull();
    mockReport.mockImplementation(async (_c, q) => ok(report(q)));
    fireEvent.press(within(view.getByTestId('nutrition-comparison-error')).getByRole('button', { name: 'Reintentar' })); await flush();
    expect(view.getByTestId('nutrition-chart-paired-2026-10-01-bar')).toBeTruthy();
    view.unmount();
    // A new visit outside the reuse window (a retained reading would be shown, marked by its time).
    clearConfirmedReads(mockClient as never);
    mockReport.mockResolvedValue(failure);
    const failed = wrap(<NutritionTrendsScreen />);
    await flush();
    expect(failed.getByText('No pudimos cargar Nutrición')).toBeTruthy();
    expect(failed.queryByText(/No hay comidas/)).toBeNull();
  });
  it('retains the selected reference and A/B on return, with zero additional reads on inspection', async () => {
    const view = wrap(<><NutritionTrendsScreen /><ReturnToNutritionChart /></>, comparing); await flush();
    const initial = { reports: mockReport.mock.calls.length, timing: mockTiming.mock.calls.length };
    expect(initial).toEqual({ reports: 2, timing: 1 });

    pressPairedB(view);
    expect(mockPush).not.toHaveBeenCalled();
    fireEvent.press(view.getByRole('button', { name: /^Ver comidas de ese día/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/nutrition', params: { date: '2026-09-01', fromProgressNutrition: '1' } });
    mockParams = { fromProgressNutrition: '1' };
    view.rerender(tree(<><NutritionTrendsScreen /><ReturnToNutritionChart /></>, comparing)); await flush();
    fireEvent.press(view.getByRole('button', { name: 'Volver al gráfico de Nutrición' }));
    expect(mockNavigate).toHaveBeenLastCalledWith('/(tabs)/progress/trends/nutrition');
    expect(pairedB(view)).toEqual({ day: true, side: true });
    expect(mockReport).toHaveBeenCalledWith(mockClient, { period: 'custom', from: '2026-09-01', to: '2026-09-04' });
    expect({ reports: mockReport.mock.calls.length, timing: mockTiming.mock.calls.length }).toEqual(initial);
    console.info('[QA nutrition chart source reads]', { initial, afterInspectionAndReturn: { reports: mockReport.mock.calls.length, timing: mockTiming.mock.calls.length } });
    fireEvent.press(view.getByTestId('nutrition-period-picker'));
    fireEvent.press(view.getByTestId('progress-unit-2w')); await flush();
    expect(view.queryByRole('button', { name: /^Ver comidas de ese día/ })).toBeNull();
  });
  it('manual refresh rereads both report scopes and retains the selected reference', async () => {
    const view = wrap(<NutritionTrendsScreen />, comparing); await flush();

    pressPairedB(view);
    const initial = mockReport.mock.calls.length;
    act(() => view.UNSAFE_getByType(RefreshControl).props.onRefresh()); await flush();
    expect(mockReport.mock.calls.length).toBe(initial + 2);
    expect(pairedB(view)).toEqual({ day: true, side: true });
  });
  it('uses confirmed invalidations after a meal edit/delete, retains an honest error state, and clears another account', async () => {
    const view = wrap(<NutritionTrendsScreen />); await flush();
    pressFittedMark(view.getByTestId('nutrition-chart-current-2026-10-01-bar'));
    const edited = report(); edited.days = edited.days.map(d => d.date === '2026-10-01' ? { ...d, nutrients: { ...d.nutrients, calories: { ...d.nutrients.calories, value: 250 } } } : d);
    let finish!: (value: unknown) => void;
    mockReport.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    act(() => invalidateConfirmedReads(mockClient as never, '/api/mobile/v1/nutrition/days/2026-10-01/meals/fake')); await flush();
    expect(view.queryByText('Actualizando el período elegido; mostramos la última lectura confirmada.')).toBeNull();
    expect(within(view.getByTestId('nutrition-chart-inspection')).getByText('100 kcal')).toBeTruthy();
    await act(async () => finish(ok(edited))); await flush();
    expect(within(view.getByTestId('nutrition-chart-inspection')).getByText('250 kcal')).toBeTruthy();
    mockReport.mockImplementation(async (_c, q) => { const r = report(q); r.days = r.days.map(d => d.date === '2026-10-01' ? { ...d, mealCount: 0, hasNutrition: false, nutrients: { ...d.nutrients, calories: { value: null, knownMeals: 0, missingMeals: 0, status: 'none' } } } : d); return ok(r); });
    act(() => invalidateConfirmedReads(mockClient as never, '/api/mobile/v1/nutrition/days/2026-10-01/meals/fake')); await flush();
    expect(view.queryByText('250 kcal')).toBeNull();
    expect(view.getByText(/Sin registros nutricionales; no equivale a cero/)).toBeTruthy();
    mockReport.mockResolvedValueOnce(failure);
    act(() => view.UNSAFE_getByType(RefreshControl).props.onRefresh()); await flush();
    expect(view.getByText('No se pudo actualizar. Mostramos la última lectura confirmada de este período.')).toBeTruthy();
    expect(view.getByText(/Sin registros nutricionales; no equivale a cero/)).toBeTruthy();
    mockActiveClient = {}; mockReport.mockImplementation(async (_c, q) => ok(report(q)));
    view.rerender(tree(<NutritionTrendsScreen />)); await flush();
    expect(view.queryByRole('button', { name: /^Ver comidas de ese día/ })).toBeNull();
    expect(view.getByTestId('nutrition-chart-current-2026-10-01-bar').props.accessibilityState.selected).toBe(false);
    mockActiveClient = null; view.rerender(tree(<NutritionTrendsScreen />)); await flush();
    expect(view.queryByTestId('nutrition-chart-inspection')).toBeNull();
  });
  it('applies an incoming calendar range once, then allows normal period changes', async () => {
    mockParams = { from: '2026-09-28', to: TODAY };
    const view = wrap(<NutritionTrendsScreen />);
    await flush();
    expect(mockReport).toHaveBeenCalledTimes(1);
    expect(mockReport).toHaveBeenLastCalledWith(mockClient, { period: 'custom', from: '2026-09-28', to: TODAY });
    expect(view.getByTestId('nutrition-period-picker')).toBeTruthy();
    fireEvent.press(view.getByTestId('nutrition-period-picker'));
    fireEvent.press(view.getByTestId('progress-unit-month'));
    await flush();
    expect(mockReport).toHaveBeenLastCalledWith(mockClient, { period: 'custom', from: '2026-10-01', to: TODAY });
    mockParams = { from: '2026-09-10', to: '2026-09-12' };
    view.rerender(tree(<NutritionTrendsScreen />));
    await flush();
    expect(mockReport).toHaveBeenLastCalledWith(mockClient, { period: 'custom', from: '2026-09-10', to: '2026-09-12' });
    const calls = mockReport.mock.calls.length;
    fireEvent.press(view.getByTestId('nutrition-period-picker'));
    fireEvent.press(view.getByTestId('progress-unit-month'));
    await flush();
    // The month read a moment ago is reused (same account, day and range), not requested again.
    expect(mockReport).toHaveBeenCalledTimes(calls);
    expect(view.getByTestId('nutrition-period-picker')).toBeTruthy();
  });
  it('P1-B3: an absent average reads as «sin dato», context lines span the width and figures stack with large text', async () => {
    const standard = jest.spyOn(rn, 'useWindowDimensions').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
    mockReport.mockImplementation(async (_c, q) => { const r = report(q); r.summary.metrics.protein = { value: null, denominator: 0, partialDays: 0 }; return ok(r); });
    const view = wrap(<NutritionTrendsScreen />); await flush();
    expect(view.getByTestId('nutrition-progress-protein').props.accessibilityLabel).toMatch(/^Proteína: sin dato/);
    expect(within(view.getByTestId('nutrition-progress-protein')).getByText('—')).toBeTruthy();
    const figures = () => StyleSheet.flatten(view.getByTestId('nutrition-progress-figures').props.style).flexDirection;
    fireEvent(view.getByTestId('nutrition-progress-summary'), 'layout', { nativeEvent: { layout: { width: 288, height: 300, x: 0, y: 0 } } });
    expect(figures()).toBe('column');
    view.unmount(); standard.mockRestore();
    const spy = jest.spyOn(rn, 'useWindowDimensions').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1.5 });
    try {
      const large = wrap(<NutritionTrendsScreen />); await flush();
      expect(StyleSheet.flatten(large.getByTestId('nutrition-progress-figures').props.style).flexDirection).toBe('column');
      const value = within(large.getByTestId('nutrition-progress-calories')).getByText('2.556');
      expect(value.props.numberOfLines).toBeUndefined(); expect(value.props.adjustsFontSizeToFit).not.toBe(true);
    } finally { spy.mockRestore(); }
  });
  it('P1-C1: a portada point (average of complete days) never selects a daily bar; it says where the reader came from', async () => {
    mockParams = { point: '2026-10-01~2026-10-02', pointValue: '2000', pointText: '1–2 oct 2026: 2.000 kcal' };
    const view = wrap(<NutritionTrendsScreen />); await flush();
    expect(view.getByTestId('portada-point-note').props.accessibilityLabel).toBe('Desde la portada: 1–2 oct 2026: 2.000 kcal. La portada promedia los días completos de ese intervalo y este gráfico muestra cada día: no hay un dato equivalente para seleccionar.');
    expect(view.queryByText('Ver comidas de ese día')).toBeNull();
    pressFittedMark(view.getByTestId('nutrition-chart-current-2026-10-01-bar'));
    expect(view.queryByTestId('portada-point-note')).toBeNull(); expect(view.getByText('Ver comidas de ese día')).toBeTruthy();
    expect(mockReport).toHaveBeenCalledTimes(1);
  });
});

describe('Cuándo comés', () => {
  it('describes the most/least caloric bands, shares and timed coverage, with optional reference lines', async () => {
    const view = wrap(<MealTimesScreen />, comparing);
    await flush();
    expect(view.getByText('De 20 a 5 h comés el 41 % de tus calorías y el 18 % de tu proteína.')).toBeTruthy();
    expect(view.getByText('Al mediodía, el 12 % de tus calorías.')).toBeTruthy();
    expect(view.getByText('86 de 92 comidas con hora · hora de Córdoba')).toBeTruthy();
    expect(view.getAllByText(/1–4 sep: /)).toHaveLength(4);
    expect(view.getByTestId('timing-night')).toBeTruthy();
  });
  it('says in one line how many meals lack protein, and a band without any known one is unknown, not 0 %', async () => {
    const t = timing(), c = t.current;
    const share = [0.375, 0.2625, 0.3625, 0];
    t.current = { ...c, proteinG: 800, bands: c.bands.map((b, i) => ({ ...b, proteinG: [300, 210, 290, 0][i], proteinShare: share[i],
      known: { meals: [20, 20, 20, 26][i], missingKcal: 0, missingProtein: [0, 1, 0, 26][i] } })) };
    expect(parseProgressNutritionTiming(JSON.parse(JSON.stringify(t)))).toEqual(t);
    mockTiming.mockResolvedValue(ok(t));
    const view = wrap(<MealTimesScreen />); await flush();
    expect(view.getByText('De 20 a 5 h comés el 41 % de tus calorías.')).toBeTruthy();
    expect(view.getByTestId('timing-missing')).toHaveTextContent('Falta el dato de proteína en 27 comidas.');
    expect(view.getByLabelText(/^Noche.*proteína sin dato$/)).toBeTruthy();
  });
  it('hides all percentages below ten timed meals; unavailable never becomes a few-data state', async () => {
    const t = timing();
    t.current = { ...t.current, mealsWithTime: 9 };
    mockTiming.mockResolvedValue(ok(t));
    const view = wrap(<MealTimesScreen />);
    await flush();
    expect(view.getByText('Todavía hay pocas comidas con hora para ver un patrón (9).')).toBeTruthy();
    expect(view.queryByTestId('timing-bands')).toBeNull();
    expect(view.queryAllByText(/%/)).toHaveLength(0);
    view.unmount();
    clearConfirmedReads(mockClient as never); // a later visit, outside the reuse window
    mockTiming.mockResolvedValue(failure);
    const failed = wrap(<MealTimesScreen />);
    await flush();
    expect(failed.getByText('No pudimos cargar cuándo comés')).toBeTruthy();
    expect(failed.queryByText(/Todavía hay pocas/)).toBeNull();
  });
});

describe('#519 · del dato al día y de vuelta', () => {
  const refocus = async () => { await act(async () => { for (const callback of [...mockFocus]) callback(); }); await flush(); };
  it('comes back to the same period, A/B side and selection with a fresh and an expired cache; a datum that left says so', async () => {
    let now = Date.parse('2026-10-04T15:00:00Z');
    const clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      const view = wrap(<><NutritionTrendsScreen /><ReturnToNutritionChart /></>, comparing); await flush();
      const initial = { reports: mockReport.mock.calls.length, timing: mockTiming.mock.calls.length };

      pressPairedB(view);
      fireEvent.press(view.getByRole('button', { name: 'Cómo leer el gráfico' }));
      fireEvent.press(view.getByRole('button', { name: /^Ver comidas de ese día/ }));
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/nutrition', params: { date: '2026-09-01', fromProgressNutrition: '1' } });
      // Selecting, opening the help and leaving for the day read nothing here.
      expect({ reports: mockReport.mock.calls.length, timing: mockTiming.mock.calls.length }).toEqual(initial);
      const selected = () => pairedB(view);
      // Back within the reuse window: nothing read, same side and day.
      now += 5_000; await refocus();
      expect(mockReport.mock.calls.length).toBe(initial.reports);
      expect(selected()).toEqual({ day: true, side: true });
      // Back after it expired: both reports are read again; the period, side and day stay.
      now += 31_000; await refocus();
      expect(mockReport.mock.calls.length).toBe(initial.reports + 2);
      expect(mockReport).toHaveBeenLastCalledWith(mockClient, expect.objectContaining({ period: 'custom' }));
      expect(selected()).toEqual({ day: true, side: true });
      // The reference no longer has that day: the screen says so instead of selecting another.
      mockReport.mockImplementation(async (_c, q) => { const r = report(q); if (q.from?.startsWith('2026-09')) r.days = r.days.filter(d => d.date !== '2026-09-01'); return ok(r); });
      now += 31_000; await refocus();
      expect(view.getByText('El dato seleccionado ya no está disponible en esta lectura. Elegí otra barra.')).toBeTruthy();
      expect(view.queryByRole('button', { name: /^Ver comidas de ese día/ })).toBeNull();
    } finally { clock.mockRestore(); }
  });
  it('switches Calorías → Proteína from B with zero reads, and keeps the nutrient, side and day through the meals and back (fresh and expired cache)', async () => {
    let now = Date.parse('2026-10-04T15:00:00Z');
    const clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      const view = wrap(<><NutritionTrendsScreen /><ReturnToNutritionChart /></>, comparing); await flush();
      const reads = () => ({ reports: mockReport.mock.calls.length, timing: mockTiming.mock.calls.length });
      const initial = reads();
      const nutrient = (name: string) => within(view.getByLabelText('Nutriente del gráfico')).getByRole('radio', { name });
      expect(nutrient('Calorías').props.accessibilityState).toMatchObject({ checked: true });

      pressPairedB(view);
      fireEvent.press(nutrient('Proteína')); fireEvent.press(nutrient('Calorías')); fireEvent.press(nutrient('Proteína')); await flush();
      // Switching the series reads nothing: both reports already carry protein.
      expect(reads()).toEqual(initial);
      const state = () => ({
        protein: nutrient('Proteína').props.accessibilityState.checked,
        ...pairedB(view),
        title: !!view.queryByRole('header', { name: 'Proteína registrada' }),
      });
      expect(state()).toEqual({ protein: true, side: true, day: true, title: true });
      expect(within(view.getByTestId('nutrition-chart-inspection')).getByText(/^A · 100 g\s+B · 100 g$/)).toBeTruthy();
      fireEvent.press(view.getByRole('button', { name: /^Ver comidas de ese día/ }));
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/nutrition', params: { date: '2026-09-01', fromProgressNutrition: '1' } });
      mockParams = { fromProgressNutrition: '1' };
      view.rerender(tree(<><NutritionTrendsScreen /><ReturnToNutritionChart /></>, comparing)); await flush();
      fireEvent.press(view.getByRole('button', { name: 'Volver al gráfico de Nutrición' }));
      now += 5_000; await refocus();
      expect(reads()).toEqual(initial); expect(state()).toEqual({ protein: true, side: true, day: true, title: true });
      now += 31_000; await refocus();
      expect(mockReport.mock.calls.length).toBe(initial.reports + 2);
      expect(state()).toEqual({ protein: true, side: true, day: true, title: true });
      console.info('[QA #519 serie]', { initial, afterSwitchAndReturn: reads() });
      // Changing the period on this screen keeps the chosen series (the selection resets with the scope, as before).
      fireEvent.press(view.getByTestId('nutrition-period-picker'));
    fireEvent.press(view.getByTestId('progress-unit-2w')); await flush();
      expect(nutrient('Proteína').props.accessibilityState).toMatchObject({ checked: true });
      expect(view.getByRole('header', { name: 'Proteína registrada' })).toBeTruthy();
    } finally { clock.mockRestore(); mockParams = {}; }
  });
});

describe('#531 · Etapas en la pantalla', () => {
  const H = { includeHiddenElements: true };
  const reads = () => ({ reports: mockReport.mock.calls.length, timing: mockTiming.mock.calls.length });
  const chip = (view: ReturnType<typeof wrap>) => view.getByRole('checkbox', { name: 'Etapas' });
  it('the chip, the nutrient, the side and inspecting read nothing once A and B are loaded', async () => {
    const view = wrap(<NutritionTrendsScreen />, comparing); await flush();
    const initial = reads();
    expect(chip(view).props.accessibilityState).toMatchObject({ checked: false });
    pressFittedMark(view.getByTestId('nutrition-chart-paired-2026-10-01-bar'));
    fireEvent.press(chip(view));
    expect(view.getByTestId('nutrition-chart-paired-stage-2026-10-01', H)).toBeTruthy();
    fireEvent.press(within(view.getByLabelText('Nutriente del gráfico')).getByRole('radio', { name: 'Proteína' }));

    fireEvent.press(within(view.getByLabelText('Período de la fecha elegida')).getByRole('radio', { name: 'B' }));
    expect(pairedB(view)).toEqual({ day: true, side: true });
    expect(view.getByTestId('nutrition-chart-stage').props.children).toBe('B · Etapa: Etapa.');
    fireEvent.press(chip(view)); fireEvent.press(chip(view));
    await flush();
    expect(reads()).toEqual(initial);
    console.info('[QA #531 costo]', { initial, afterChipNutrientSideAndInspection: reads() });
  });
  it('A keeps its bands, chip and selection while B loads, and when B fails', async () => {
    let settle: (value: unknown) => void = () => undefined;
    mockReport.mockImplementation((_c, q) => q.from?.startsWith('2026-09') ? new Promise(resolve => { settle = resolve; }) : Promise.resolve(ok(report(q))));
    const view = wrap(<NutritionTrendsScreen />, comparing); await flush();
    expect(view.getByText('Cargando el período de comparación…')).toBeTruthy();
    pressFittedMark(view.getByTestId('nutrition-chart-current-2026-10-02-gap'));
    fireEvent.press(chip(view));
    const context = () => ({
      checked: chip(view).props.accessibilityState.checked,
      band: !!view.queryByTestId('nutrition-chart-current-stage-2026-10-03', H),
      selected: view.getByTestId('nutrition-chart-current-2026-10-02-gap').props.accessibilityState.selected,
      stage: view.getByTestId('nutrition-chart-stage').props.children,
    });
    expect(context()).toEqual({ checked: true, band: true, selected: true, stage: 'Etapa: Etapa.' });
    await act(async () => { settle(failure); }); await flush();
    expect(view.getByText('No pudimos cargar el período de comparación')).toBeTruthy();
    expect(context()).toEqual({ checked: true, band: true, selected: true, stage: 'Etapa: Etapa.' });
  });
});

describe('cambiar de período mantiene la lectura anterior (pulido-06)', () => {
  let change: (state: ProgressRangeState) => void;
  function Probe() { const { setState } = useProgressRange(); useEffect(() => { change = setState; }, [setState]); return null; }
  const WEEK: ProgressRangeState = { unit: 'week', anchor: TODAY, custom: null, compare: { kind: 'none' } };
  async function start(settled: (resolve: (value: unknown) => void) => void) {
    const view = wrap(<><Probe /><NutritionTrendsScreen /></>, { ...comparing, compare: { kind: 'none' } }); await flush();
    expect(view.getByTestId('progress-reading').props.pointerEvents).toBe('auto');
    mockReport.mockImplementation(() => new Promise(settled));
    act(() => change(WEEK)); await flush();
    return view;
  }
  it('atenuada y sin tocar, sin silueta ni aviso de error, hasta que llega la nueva', async () => {
    let settle!: (value: unknown) => void;
    const view = await start(resolve => { settle = resolve; });
    const waiting = view.getByTestId('progress-reading');
    expect(waiting.props).toMatchObject({ pointerEvents: 'none', accessibilityState: { busy: true } });
    expect(StyleSheet.flatten(waiting.props.style).opacity).toBeUndefined(); // holds a glass control: a veil, never opacity
    expect(view.getByTestId('previous-veil', { includeHiddenElements: true })).toBeTruthy();
    expect(view.queryByLabelText('Cargando Nutrición')).toBeNull(); expect(view.queryByText(/No se pudo actualizar/)).toBeNull();
    await act(async () => { settle(ok(report(mockReport.mock.calls.at(-1)![1]))); }); await flush();
    expect(view.getByTestId('progress-reading').props.pointerEvents).toBe('auto');
  });
  it('si el período nuevo falla, se ve el error de siempre y no la lectura anterior', async () => {
    let settle!: (value: unknown) => void;
    const view = await start(resolve => { settle = resolve; });
    await act(async () => { settle(failure); }); await flush();
    expect(view.queryByTestId('progress-reading')).toBeNull(); expect(view.getByText('No pudimos cargar Nutrición')).toBeTruthy();
  });
});
