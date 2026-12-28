import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { NutritionDayMeal } from '../../../../src/lib/mobile-api/nutrition-day-contract';
import { OwnlevelThemeProvider } from '@/design-system';
import { NutritionDayContent } from './day-content';
import { nutritionFixture } from './day-fixture.test-helper';
import { proteinDay, proteinDomain } from './protein-day-model';

let mockSubtotals = false, mockFontScale = 1;
jest.mock('@/config/protein-subtotals-feature', () => ({ get PROTEIN_SUBTOTALS_ENABLED() { return mockSubtotals; } }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }) }));

const DATE = '2026-10-01';
/** Made-up meals. `time` in Córdoba; null is a meal without one. */
const meal = (id: string, time: string | null, proteinG: number | null, mealLabel: NutritionDayMeal['mealLabel'] = null, over: Partial<NutritionDayMeal> = {}): NutritionDayMeal => ({
  id, title: `Comida ${id}`, description: null, calories: 300, proteinG, carbsG: 10, fatG: 5, consumedAt: new Date(`${DATE}T${time ?? '12:00'}:00-03:00`).toISOString(),
  updatedAt: `${DATE}T12:00:00Z`, timeKnown: time !== null, entryKind: 'meal', sourceType: 'manual', precision: null, mealLabel, ...over });
function dayOf(meals: NutritionDayMeal[], target: number | null = 140, date = DATE) {
  const data = nutritionFixture(date);
  if (data.nutrition.status !== 'ok' || data.nutrition.data.dayState !== 'recorded') throw new Error('fixture');
  const n = data.nutrition.data;
  n.meals = meals; n.context.proteinTargetG = target; n.summary.entryCount = meals.length;
  n.summary.proteinG = { knownTotal: meals.reduce((sum, m) => sum + (m.proteinG ?? 0), 0), missingCount: meals.filter(m => m.proteinG === null).length };
  return data;
}
const open = (data: ReturnType<typeof dayOf>) => {
  const view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <OwnlevelThemeProvider initialMode="light"><NutritionDayContent data={data} /></OwnlevelThemeProvider></SafeAreaProvider>);
  fireEvent.press(view.getByTestId('protein-day-open'));
  act(() => { jest.runOnlyPendingTimers(); });
  return view;
};
beforeEach(() => { jest.useFakeTimers(); mockSubtotals = false; mockFontScale = 1; });
afterEach(() => { jest.useRealTimers(); });

describe('Proteína del día: modelo', () => {
  it('goes up one step per meal at its time and leaves out meals without a time or without the value', () => {
    const day = proteinDay([meal('c', '21:00', 40, 'dinner'), meal('a', '08:30', 20.1, 'breakfast'), meal('b', '13:00', null, 'lunch'), meal('d', null, 30, 'snack')], DATE);
    expect(day.steps).toEqual([{ id: 'a', minute: 510, grams: 20.1, total: 20.1 }, { id: 'c', minute: 1260, grams: 40, total: 60.1 }]);
    expect(day.untimed).toBe(30);
    expect(day.groups.map(g => [g.label, g.value, g.missing])).toEqual([['Desayuno', 20.1, 0], ['Almuerzo', null, 1], ['Merienda', 30, 0], ['Cena', 40, 0]]);
  });
  it('a registration time counts as the time of the meal; the server clock is without a time', () => {
    const day = proteinDay([meal('a', '10:00', 25, null, { timeKnown: false, timeSource: 'registration', automaticMealLabel: 'breakfast' }), meal('b', '11:00', 15, null, { timeKnown: false })], DATE);
    expect(day.steps.map(s => s.id)).toEqual(['a']);
    expect(day.untimed).toBe(15);
    expect(day.groups.map(g => g.label)).toEqual(['Desayuno', 'Sin momento']);
  });
  it('keeps a dinner after midnight at the end, and widens the hours only when a meal needs it', () => {
    const late = meal('b', '00:30', 10); late.consumedAt = '2026-10-02T03:30:00.000Z';
    const { steps } = proteinDay([late, meal('a', '12:00', 30)], DATE);
    expect(steps.map(s => [s.id, s.minute])).toEqual([['a', 720], ['b', 1470]]);
    expect(proteinDomain(steps)).toEqual({ start: 360, end: 1500 });
    expect(proteinDomain(steps.slice(0, 1))).toEqual({ start: 360, end: 1440 });
  });
  it('an imported daily summary has no curve and a known 0 is a value', () => {
    const imported = proteinDay([meal('s', '12:00', 90, null, { entryKind: 'legacy_daily_summary' })], DATE);
    expect(imported).toMatchObject({ steps: [], groups: [], imported: { value: 90, missing: 0 }, untimed: null });
    expect(proteinDay([meal('z', '12:00', 0, 'lunch')], DATE).groups[0]).toMatchObject({ value: 0, missing: 0 });
  });
});

describe('Proteína del día: hoja', () => {
  it('opens from the day with the total against its target, the curve and one row per moment', () => {
    const view = open(dayOf([meal('a', '08:00', 20, 'breakfast'), meal('b', '13:00', 42, 'lunch')]));
    expect(view.getByTestId('protein-day-open').props.accessibilityRole).toBe('button');
    expect(view.getByTestId('protein-day-open').props.accessibilityLabel).toBe('Proteína del día');
    expect(StyleSheet.flatten(view.getByTestId('protein-day-open').props.style).minHeight).toBe(44);
    expect(view.getByTestId('protein-day-open').findAllByProps({ name: 'chevronRight' })).toHaveLength(0);
    expect(view.getByTestId('nutrition-summary-mode')).toHaveTextContent('Llevás');
    expect(view.getByTestId('protein-day-total')).toHaveTextContent('62 gde 140 g');
    expect(view.getByTestId('protein-day-curve').props.accessibilityLabel).toBe('Proteína acumulada por hora. 08:00, 20 g. 13:00, 62 g. Objetivo del día: 140 g.');
    expect(view.getByText('Objetivo 140 g')).toBeTruthy();
    expect(view.getByLabelText('Desayuno: 20 g')).toBeTruthy(); expect(view.getByLabelText('Almuerzo: 42 g')).toBeTruthy();
    expect(view.queryByText(/Sin hora|Falta el dato/)).toBeNull();
  });
  it('says apart what has no time and what lacks the value, and the total is partial', () => {
    const view = open(dayOf([meal('a', '08:00', 20, 'breakfast'), meal('b', null, 30, 'lunch'), meal('c', '13:00', null, 'lunch')], null));
    expect(view.getByTestId('protein-day-total')).toHaveTextContent('50 gparcial');
    expect(view.getByText('Sin hora: 30 g')).toBeTruthy(); expect(view.getByText('Falta el dato en 1 comida')).toBeTruthy();
    expect(view.getByLabelText('Almuerzo: 30 g · parcial')).toBeTruthy();
    expect(view.queryByText(/Objetivo/)).toBeNull();
  });
  it('with every value missing there is no figure and no curve, never a 0', () => {
    const view = open(dayOf([meal('a', '08:00', null, 'breakfast'), meal('b', '13:00', null, 'lunch')]));
    expect(view.getByTestId('protein-day-total')).toHaveTextContent('Sin datoObjetivo: 140 g');
    expect(view.queryByTestId('protein-day-curve')).toBeNull();
    expect(view.getByText('Falta el dato en 2 comidas')).toBeTruthy(); 
    expect(within(view.getByTestId('protein-day-sheet')).queryByText('0 g')).toBeNull();
  });
  it('an imported summary says why there is no curve', () => {
    const view = open(dayOf([meal('s', '12:00', 90, null, { entryKind: 'legacy_daily_summary' })]));
    expect(view.getByText('Incluye un resumen importado, sin horas: no hay curva.')).toBeTruthy();
    expect(view.getByLabelText('Resumen importado: 90 g')).toBeTruthy(); expect(view.queryByTestId('protein-day-curve')).toBeNull();
  });
  it("today's line stops now, a past day reaches midnight, and large text keeps fewer hours and stacks the rows", () => {
    const end = (date: string, now: string) => {
      jest.setSystemTime(new Date(now));
      const view = open(dayOf([meal('a', '08:00', 20, 'breakfast', { consumedAt: `${date}T11:00:00Z` })], 140, date));
      const d = String(view.getByTestId('protein-day-path').props.d); view.unmount();
      return Number(d.slice(d.lastIndexOf('H') + 1));
    };
    expect(end('2026-10-01', '2026-10-02T15:00:00Z')).toBeCloseTo(297);
    expect(end('2026-10-02', '2026-10-02T15:00:00Z')).toBeCloseTo(3 + 294 / 3); // 12 h of 6–24
    mockFontScale = 2;
    const view = open(dayOf([meal('a', '08:00', 20, 'breakfast')]));
    expect(view.queryByText('18 h')).toBeNull(); expect(view.getByText('12 h')).toBeTruthy();
    expect(view.getByTestId('protein-day-row-Desayuno')).toHaveStyle({ flexDirection: 'column' });
  });
  it('a recorded day with no meals still has the summary access, not a loose meal row', () => {
    const view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <OwnlevelThemeProvider initialMode="light"><NutritionDayContent data={dayOf([])} /></OwnlevelThemeProvider></SafeAreaProvider>);
    expect(view.getByTestId('protein-day-open')).toBeTruthy();
    expect(view.queryByText('Proteína del día')).toBeNull();
    fireEvent.press(view.getByTestId('protein-day-open'));
    expect(view.getByTestId('protein-day-sheet')).toBeTruthy();
  });
});

describe('Subtotal por momento (interruptor)', () => {
  const data = () => dayOf([meal('a', '13:00', 42.4, 'lunch'), meal('b', '14:00', null, 'lunch'), meal('c', '21:00', null, 'dinner')]);
  const headings = () => render(<OwnlevelThemeProvider initialMode="light"><NutritionDayContent data={data()} /></OwnlevelThemeProvider>);
  it('ships off: the headings stay as they were', () => {
    expect(jest.requireActual<{ PROTEIN_SUBTOTALS_ENABLED: boolean }>('@/config/protein-subtotals-feature').PROTEIN_SUBTOTALS_ENABLED).toBe(false);
    expect(headings().getByText('Almuerzo')).toBeTruthy();
  });
  it('on, each moment adds its known protein and says when it is partial or unknown', () => {
    mockSubtotals = true; const view = headings();
    expect(view.getByText('Almuerzo · P 42 g · parcial')).toBeTruthy(); expect(view.getByText('Cena · P —')).toBeTruthy();
  });
});
