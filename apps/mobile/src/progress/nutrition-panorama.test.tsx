import { fireEvent, render, within } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import { reportFixture } from '@/nutrition/report-fixture.test-helper';
import type { NutritionReport } from '@/api/nutrition-report';
import { NutritionTopics, NutritionTopicContent } from './nutrition-panorama';
import { nutritionChartDayHref, ReturnToNutritionChart } from './nutrition-chart-navigation';
import { nutritionSection } from './nutrition-sections';
import { nutritionDailyDifference } from './nutrition-topic-comparison';
const mockPush = jest.fn(), mockNavigate = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate }), useLocalSearchParams: () => mockParams }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), haptics: { selection: jest.fn() }, triggerHaptic: jest.fn() }));
const initialWindow = Dimensions.get('window');
afterEach(() => { Dimensions.set({ window: initialWindow, screen: Dimensions.get('screen') }); mockParams = {}; jest.clearAllMocks(); });
const wrap = (children: React.ReactNode, mode: 'light' | 'dark' = 'light') => render(<OwnlevelThemeProvider initialMode={mode}>{children}</OwnlevelThemeProvider>);
const openTopics = (report = reportFixture(), mode: 'light' | 'dark' = 'light') => wrap(<NutritionTopics report={report} timing={null} onCompare={jest.fn()} />, mode);
const row = (view: ReturnType<typeof wrap>, date: string) => view.getByTestId(`nutrition-history-day-${date}`);

function customReport(from: string, to: string, today = to): NutritionReport {
  const report = reportFixture({ period: 'custom', from, to });
  return { ...report, today, days: report.days.map(day => ({ ...day, isToday: day.date === today })) };
}

describe('Nutrition panorama and topic histories', () => {
  it('calculates signed differences from the original daily averages and keeps absence distinct', () => {
    expect(nutritionDailyDifference(156.85, 156.43, 'g')).toBe('+0,42 g por día');
    expect(nutritionDailyDifference(99.997, 100, 'kcal')).toBe('−< 0,01 kcal por día');
    expect(nutritionDailyDifference(0, 0, 'kcal')).toBe('0 kcal por día');
    expect(nutritionDailyDifference(0, null, 'g')).toBeNull();
  });

  it('shows both exact dates in a pair and draws a recorded zero without filling the other side', () => {
    const a = customReport('2026-10-02', '2026-10-04');
    const b = customReport('2026-09-29', '2026-10-01', a.today);
    a.days[2] = { ...a.days[2]!, nutrients: { ...a.days[2]!.nutrients, protein: { value: 0, knownMeals: 1, missingMeals: 0, status: 'complete' } } };
    b.days[2] = { ...b.days[2]!, nutrients: { ...b.days[2]!.nutrients, protein: { value: null, knownMeals: 0, missingMeals: 1, status: 'unknown' } } };
    const view = wrap(<NutritionTopicContent section="protein" report={a} reference={b} onDate={jest.fn()} />);
    const mark = (key: string) => view.queryByTestId(`nutrition-topic-chart-paired-bar-ink-${key}`, { includeHiddenElements: true });
    expect(mark('2026-10-02')).toBeTruthy();
    expect(mark('2026-10-02-B')).toBeNull();
    expect(mark('2026-10-04')).toBeNull();
    expect(mark('2026-10-04-B')).toBeTruthy();
    fireEvent(view.getByTestId('nutrition-topic-chart-paired-plot'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(view.getByTestId('nutrition-topic-chart-paired-readout').props.accessibilityLabel).toMatch(/A · 0 g.*B · Sin dato.*02\/10\/2026.*29\/09\/2026/);
  });

  it('shares the scale without pairing weekly cuts that cover different positions', () => {
    const a = customReport('2026-09-05', '2026-10-04');
    const b = customReport('2026-08-03', '2026-09-01', a.today);
    const view = wrap(<NutritionTopicContent section="targets" report={a} reference={b} onDate={jest.fn()} />);
    expect(view.getByTestId('nutrition-topic-chart')).toBeTruthy();
    expect(view.getByTestId('nutrition-topic-chart-reference')).toBeTruthy();
    expect(view.queryByTestId('nutrition-topic-chart-paired')).toBeNull();
    expect(view.getByText(/Escala común/)).toBeTruthy();
  });

  it('warns on historical goal changes and uses stored comparable deviations and independent sample counts', () => {
    const a = customReport('2026-10-02', '2026-10-04');
    const b = customReport('2026-09-29', '2026-10-01', a.today);
    a.summary.metrics.targetDeviation = { value: 0, denominator: 2, partialDays: 1 };
    b.summary.metrics.targetDeviation = { value: -0.42, denominator: 1, partialDays: 0 };
    b.days[0] = { ...b.days[0]!, targetCalories: 220 };
    const view = wrap(<NutritionTopicContent section="targets" report={a} reference={b} onDate={jest.fn()} />);
    expect(view.getByTestId('nutrition-comparison-goals-changed')).toBeTruthy();
    expect(view.getByLabelText(/^Desviación frente al objetivo.*A: 0 kcal por día · 2 días con dato · 1 día con suma parcial.*B: −0,42 kcal por día · 1 día con dato.*Diferencia A menos B: \+0,42 kcal por día$/)).toBeTruthy();
  });
  it.each(['light', 'dark'] as const)('shows four editorial topics and keeps their destinations in %s', mode => {
    const compare = jest.fn();
    const view = wrap(<NutritionTopics report={reportFixture()} timing={null} onCompare={compare} />, mode);
    const grid = view.getByTestId('nutrition-topics-grid');
    expect(grid.props.children).toHaveLength(2);
    for (const section of ['protein', 'targets', 'macros', 'balance']) {
      const tile = view.getByTestId(`nutrition-topic-${section}`);
      const style = StyleSheet.flatten(tile.props.style);
      expect(style.backgroundColor).toBeUndefined();
      expect(style.experimental_backgroundImage).toBeUndefined();
      fireEvent.press(tile);
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/progress/trends/nutrition', params: { section } });
    }
    fireEvent.press(view.getByRole('button', { name: 'Comparar períodos' }));
    expect(compare).toHaveBeenCalledTimes(1);
    fireEvent.press(view.getByRole('button', { name: 'Etapas y objetivos históricos' }));
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/progress/stages');
  });

  it('shows the daily average of each macro in its tile, with absence apart from zero', () => {
    const report = reportFixture();
    const stat = (value: number | null, denominator: number) => ({ value, denominator, partialDays: 0 });
    report.summary.metrics = { ...report.summary.metrics, protein: stat(120.4, 6), carbs: stat(null, 0), fat: stat(0, 6) };
    const view = wrap(<NutritionTopics report={report} timing={null} onCompare={jest.fn()} />);
    const tile = within(view.getByTestId('nutrition-topic-macros'));
    expect(view.queryByText('P · C · G')).toBeNull();
    for (const text of ['120', '—', '0', 'Gramos por día · 6, 0 y 6 días con dato']) expect(tile.getByText(text)).toBeTruthy();
    expect(view.getByTestId('nutrition-topic-macros').props.accessibilityLabel)
      .toBe('Tus macros. Proteína: 120 g por día, 6 días. Carbohidratos: sin dato. Grasas: 0 g por día, 6 días. Gramos por día · 6, 0 y 6 días con dato');
  });

  it('shows the macro split on days only, never over a partial sum or in the summary', () => {
    const report = reportFixture({ period: 'custom', from: '2026-10-01', to: '2026-10-02' });
    report.days[1] = { ...report.days[1]!, nutrients: { ...report.days[1]!.nutrients, fat: { value: 5, knownMeals: 1, missingMeals: 1, status: 'partial' } } };
    const view = wrap(<NutritionTopicContent section="macros" report={report} onDate={jest.fn()} />);
    expect(within(row(view, '2026-10-02')).getByText(/^Reparto: P 50 % · C 50 % · G 0 %$/)).toBeTruthy();
    expect(within(row(view, '2026-10-01')).queryByText(/Reparto/)).toBeNull();
    expect(view.getAllByText(/Reparto/)).toHaveLength(1);
  });

  it('a new period takes its own grouping and side, and keeps the filter and the macro', () => {
    const tree = (from: string) => <OwnlevelThemeProvider initialMode="light">
      <NutritionTopicContent section="macros" report={customReport(from, '2026-10-04')} onDate={jest.fn()} /></OwnlevelThemeProvider>;
    const view = render(tree('2026-09-20'));
    const checked = (name: string) => view.getByRole('radio', { name }).props.accessibilityState.checked;
    expect(checked('Día')).toBe(true);
    fireEvent.press(view.getByRole('radio', { name: 'Con dato' }));
    fireEvent.press(view.getByRole('radio', { name: 'Grasas' }));
    view.rerender(tree('2026-07-01'));
    expect(checked('Mes')).toBe(true); expect(checked('Con dato')).toBe(true); expect(checked('Grasas')).toBe(true);
  });

  it('stacks the topic grid for large text and narrow screens', () => {
    for (const dimensions of [{ width: 320, fontScale: 1 }, { width: 390, fontScale: 1.5 }]) {
      Dimensions.set({ window: { ...initialWindow, ...dimensions }, screen: Dimensions.get('screen') });
      const view = openTopics();
      expect(StyleSheet.flatten(view.getByTestId('nutrition-topic-protein').props.style).width).toBe('100%');
      view.unmount();
    }
  });

  it('filters zero, partial and missing values without losing the original day route', () => {
    const report = reportFixture({ period: 'custom', from: '2026-10-01', to: '2026-10-03' });
    report.days = report.days.map((day, i) => ({ ...day, nutrients: { ...day.nutrients,
      protein: i === 0 ? { value: 0, status: 'complete', knownMeals: 1, missingMeals: 0 }
        : i === 1 ? { value: null, status: 'unknown', knownMeals: 0, missingMeals: 1 }
          : { value: 40, status: 'partial', knownMeals: 1, missingMeals: 1 } } }));
    const onDate = jest.fn(), view = wrap(<NutritionTopicContent section="protein" report={report} onDate={onDate} />);
    fireEvent.press(view.getByRole('radio', { name: 'Con dato' }));
    expect(view.getByText('0 g')).toBeTruthy();
    expect(view.getByText('40 g')).toBeTruthy();
    fireEvent.press(view.getByRole('radio', { name: 'Sin dato' }));
    expect(view.queryByText('0 g')).toBeNull();
    expect(view.queryByText('40 g')).toBeNull();
    fireEvent.press(row(view, '2026-10-02'));
    expect(onDate).toHaveBeenCalledWith('2026-10-02');
    expect(nutritionChartDayHref('2026-10-02', 'protein')?.params).toEqual({ date: '2026-10-02', fromProgressNutrition: '1', fromProgressNutritionSection: 'protein' });
    fireEvent.press(view.getByRole('radio', { name: 'Parciales' }));
    expect(view.getByText('40 g')).toBeTruthy();
    expect(view.queryByText('0 g')).toBeNull();
  });

  it('labels a day within 5 % of its own target or expenditure, and preserves a positive value below display precision', () => {
    const exact = reportFixture({ period: 'custom', from: '2026-10-01', to: '2026-10-02' });
    exact.days[0] = { ...exact.days[0]!, targetDeviationKcal: 0, energyBalanceKcal: 0 };
    const targets = wrap(<NutritionTopicContent section="targets" report={exact} onDate={jest.fn()} />);
    expect(targets.getAllByText('Igual al objetivo (±5 %)').length).toBeGreaterThan(0);
    const balance = wrap(<NutritionTopicContent section="balance" report={exact} onDate={jest.fn()} />);
    expect(balance.getAllByText('Neutro (±5 %)').length).toBeGreaterThan(0);

    const macro = reportFixture();
    macro.days = macro.days.map(day => ({ ...day, nutrients: { ...day.nutrients, protein: { ...day.nutrients.protein, value: 0.04 } } }));
    const view = wrap(<NutritionTopicContent section="macros" report={macro} onDate={jest.fn()} />);
    expect(view.getAllByText('< 0,1 g').length).toBeGreaterThan(0);
    expect(view.queryAllByText('0 g')).toHaveLength(0);
  });

  it('uses the selected macro for both graph and folded, paginated day history', () => {
    const report = reportFixture({ period: '30' });
    report.days = report.days.map((day, index) => ({ ...day, nutrients: { ...day.nutrients, carbs: { ...day.nutrients.carbs, value: index + 20 } } }));
    const view = wrap(<NutritionTopicContent section="macros" report={report} onDate={jest.fn()} />);
    expect(view.getByText('Evolución')).toBeTruthy();
    expect(view.getByTestId('nutrition-topic-chart')).toBeTruthy();
    expect(view.queryByTestId('nutrition-history-week-2026-09-28')).toBeTruthy();
    expect(view.queryByTestId('nutrition-topic-chart-2026-10-04-bar')).toBeNull();
    fireEvent.press(view.getByRole('radio', { name: 'Día' }));
    expect(row(view, '2026-10-03')).toBeTruthy();

    fireEvent.press(view.getByRole('radio', { name: 'Carbos' }));
    expect(view.getByTestId('nutrition-topic-chart')).toBeTruthy();
    expect(view.getByText('21 g')).toBeTruthy();

    const daysView = wrap(<NutritionTopicContent section="days" report={report} onDate={jest.fn()} />);
    fireEvent.press(daysView.getByRole('radio', { name: 'Día' }));
    const dayRows = () => within(daysView.getByTestId('nutrition-report-day-rows')).getAllByRole('button');
    expect(dayRows()).toHaveLength(20);
    fireEvent.press(daysView.getByRole('button', { name: 'Ver más días' }));
    expect(dayRows()).toHaveLength(29);
  });

  it('keeps today visible but outside detail and chart aggregates', () => {
    const report = reportFixture({ period: 'custom', from: '2026-10-01', to: '2026-10-04' });
    report.days[0] = { ...report.days[0]!, isToday: true, nutrients: { ...report.days[0]!.nutrients, calories: { ...report.days[0]!.nutrients.calories, value: 0 } } };
    const view = wrap(<NutritionTopicContent section="balance" report={report} onDate={jest.fn()} />);
    expect(view.getByTestId('nutrition-history-today')).toBeTruthy();
    expect(view.getByText('El resumen y la evolución no cuentan el día de hoy.')).toBeTruthy();
    expect(view.queryByTestId('nutrition-topic-chart-2026-10-04-bar')).toBeNull();
  });

  it('folds calendar months and weeks and clips weeks at the month edge', () => {
    const report = customReport('2026-09-27', '2026-10-05');
    const view = wrap(<NutritionTopicContent section="days" report={report} onDate={jest.fn()} />);
    fireEvent.press(view.getByRole('radio', { name: 'Mes' }));
    const september = view.getByTestId('nutrition-history-month-2026-09-27');
    expect(september.props.accessibilityState.expanded).toBe(false);
    fireEvent.press(september);
    const firstWeek = view.getByTestId('nutrition-history-nested-2026-09-27');
    expect(view.queryByTestId('nutrition-history-day-2026-09-27')).toBeNull();
    fireEvent.press(firstWeek);
    const clippedRows = within(view.getByTestId('nutrition-report-day-rows'));
    expect(clippedRows.getByRole('button', { name: /^dom 27 sep 2026/ })).toBeTruthy();
    expect(clippedRows.queryByRole('button', { name: /^lun 28 sep 2026/ })).toBeNull();
    expect(view.getByTestId('nutrition-history-nested-2026-09-28').props.accessibilityLabel).toContain('28/09/2026 – 30/09/2026');
    const october = view.getByTestId('nutrition-history-month-2026-10-01');
    fireEvent.press(october);
    expect(view.getByTestId('nutrition-history-nested-2026-10-01')).toBeTruthy();
    expect(view.queryByTestId('nutrition-history-nested-2026-10-05')).toBeNull();
    expect(within(view.getByTestId('nutrition-history-today')).getByTestId('nutrition-history-day-2026-10-05')).toBeTruthy();
  });

  it('paginates a 366-day calendar by folded months before loading daily rows', () => {
    const report = customReport('2025-10-04', '2026-10-04');
    const view = wrap(<NutritionTopicContent section="days" report={report} onDate={jest.fn()} />);
    const months = () => view.getAllByRole('button').filter(button => String(button.props.testID).startsWith('nutrition-history-month-'));
    expect(months().length).toBeLessThanOrEqual(8);
    expect(view.queryByTestId('nutrition-report-day-rows')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Ver más meses' }));
    expect(months()).toHaveLength(13);
    expect(view.queryByTestId('nutrition-report-day-rows')).toBeNull();

    fireEvent.press(months()[0]!);
    const week = view.getAllByRole('button').find(button => String(button.props.testID).startsWith('nutrition-history-nested-'));
    expect(week).toBeTruthy();
    expect(view.queryByTestId('nutrition-report-day-rows')).toBeNull();
    fireEvent.press(week!);
    expect(within(view.getByTestId('nutrition-report-day-rows')).getAllByRole('button').length).toBeLessThanOrEqual(7);
  });

  it('keeps the period filters and the return path to the original nutrition chart', () => {
    const view = wrap(<NutritionTopicContent section="days" report={reportFixture({ period: '30' })} onDate={jest.fn()} />);
    fireEvent.press(view.getByRole('radio', { name: 'Parciales' }));
    expect(view.getByRole('radio', { name: 'Todos' })).toBeTruthy();
    expect(view.getByRole('radio', { name: 'Con dato' })).toBeTruthy();
    expect(view.getByRole('radio', { name: 'Sin dato' })).toBeTruthy();
    expect(nutritionSection('/settings')).toBeNull();
    expect(nutritionSection(['protein'])).toBeNull();
    expect(nutritionSection('__proto__')).toBeNull();

    mockParams = { fromProgressNutrition: '1', fromProgressNutritionSection: 'protein' };
    const returnView = wrap(<ReturnToNutritionChart />);
    fireEvent.press(returnView.getByRole('button', { name: 'Volver al gráfico de Nutrición' }));
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/(tabs)/progress/trends/nutrition', params: { section: 'protein' } });
  });

  it('retains a previously imported nutrition record when meal originals are unavailable', () => {
    const report = reportFixture({ period: 'custom', from: '2026-10-01', to: '2026-10-01' });
    report.days = report.days.map(day => ({ ...day, imported: true, mealCount: 0, hasNutrition: true }));
    const view = wrap(<NutritionTopicContent section="days" report={report} onDate={jest.fn()} />);
    expect(view.getByRole('button', { name: /100 kcal.*registro importado/i })).toBeTruthy();
    expect(view.queryByText('sin registro')).toBeNull();
  });
});
