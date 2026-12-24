import { fireEvent, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { StyleSheet } from 'react-native';

import type { HistoryDay } from '@/api/history';
import type { MobileHomeResponse } from '@/api/home';
import type { NutritionReport } from '@/api/nutrition-report';
import { OwnlevelThemeProvider, type ThemeMode } from '@/design-system';
import { reportFixture } from '@/nutrition/report-fixture.test-helper';

import { HomeDashboard, type HomeDashboardProps } from './home-dashboard';
import { DEFAULT_HOME_PREFERENCES, type HomePreferences } from './home-preferences';
import type { HomeResource } from './home-resource';
import { homeProgressBody, homeProgressHabits, homeProgressRecords } from './home-test-fixtures';
import { MetricSavedNotice } from '@/nutrition/metric-notice';
import { MealAddedNotice } from '@/nutrition/meal-notice';
import { NoticeCoverProvider, isPrivateMetric, type HomePrivacy } from './home-view';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 393, height: 852, scale: 3, fontScale: mockFontScale }) }));
jest.mock('./home-page-control', () => jest.requireActual('./home-page-control.tsx'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/training/start-confirm', () => jest.requireActual('../training/start-confirm.tsx'));
jest.mock('@/design-system', () => ({ ...jest.requireActual<object>('@/design-system'), useReduceMotion: () => true }));
jest.mock('expo-glass-effect', () => ({ isGlassEffectAPIAvailable: () => false, isLiquidGlassAvailable: () => false }));
jest.mock('react-native-safe-area-context', () => ({ ...jest.requireActual<object>('react-native-safe-area-context'), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('./home-add-menu', () => ({ HomeAddMenu: () => null }));

const TODAY = '2026-10-10', WEEK = '2026-10-05', NOW = Date.parse('2026-10-10T21:23:00.000Z');
const ready = <T,>(data: T): HomeResource<T> => ({ confirmedAt: NOW, data, status: 'ready' });
const stale = <T,>(data: T): HomeResource<T> => ({ confirmedAt: NOW - 7_200_000, data, status: 'unavailable' });

// Figures nothing else on Inicio repeats, so finding one is finding a leak.
const home: MobileHomeResponse = {
  date: TODAY, profile: { status: 'ok', data: { displayName: 'Nacho' } },
  nutrition: { status: 'ok', data: { calories: 1847, calorieTarget: 2613, proteinG: 127, proteinTargetG: 163, mealCount: 3, waterL: 2.25, waterTargetL: 3, energyBalanceKcal: -739, missingMeals: { calories: 0, proteinG: 0 } } },
  training: { activeSession: { status: 'ok', data: null }, workoutStartRoutines: { status: 'ok', data: [] },
    week: { status: 'ok', data: { todaySessions: [], summary: { weekStart: WEEK, weekEnd: '2026-10-11', sessions: 3, sets: 54, minutes: 157, routines: {}, muscleGroups: {}, trainingDays: [WEEK] } } } },
};
const total = (knownTotal: number) => ({ knownTotal, missingCount: 0 });
const metric = (id: string, label: string, unit: string, value: number, target: number | null = null) => ({ id, systemKey: null, label, unit, valueType: 'decimal', target, value, isActive: true, updatedAt: null });
const today = { date: TODAY, today: TODAY, discovery: null, training: { status: 'ok', data: { sessions: [] } }, activeSession: { status: 'ok', data: null },
  nutrition: { status: 'ok', data: { dayState: 'recorded', context: {}, summary: { calories: total(1847), proteinG: total(127), carbsG: total(218), fatG: total(56), entryCount: 3, mealCount: 3 } } },
  body: { date: TODAY, today: TODAY, weight: { status: 'ok', data: null }, measurement: { status: 'ok', data: null } },
  metrics: { status: 'ok', data: { metrics: [metric('sleep', 'Sueño', 'h', 7.5), metric('fasting', 'Peso en ayunas', 'kg', 77.9, 74.2), metric('snack', 'Picoteo', 'kcal', 317, 351), metric('waist', 'Cintura al ombligo', '', 91.3), metric('protein', 'Proteína en polvo', 'g', 43)] } } } as unknown as HistoryDay;
const body = homeProgressBody();
body.metrics[0]!.latest = { ...body.metrics[0]!.latest!, value: 78.4 };
body.metrics.push({ ...body.metrics[0]!, key: 'body.waist', label: 'Cintura', unit: 'cm', latest: { ...body.metrics[0]!.latest!, value: 83.6 } } as (typeof body.metrics)[number]);
const habits = homeProgressHabits();
habits.items.push({ ...habits.items[0]!, id: 'fasting', systemKey: null, name: 'Peso en ayunas', unit: 'kg', average: 76.8 }, { ...habits.items[0]!, id: 'snack', systemKey: null, name: 'Picoteo', unit: 'kcal', average: 294 });
/** The week's report over the shared fixture, with a distinct figure per day and per average. */
const report = ((): NutritionReport => {
  // Through JSON: the fixture shares objects between days and averages, and each needs its own figure.
  const data = JSON.parse(JSON.stringify(reportFixture({ period: 'custom', from: WEEK, to: TODAY }))) as NutritionReport;
  data.today = TODAY; data.range = { ...data.range, start: WEEK, end: TODAY };
  data.days.forEach((row, index) => {
    row.date = `2026-10-${String(5 + index).padStart(2, '0')}`; row.targetCalories = 2613; row.hasNutrition = true;
    row.nutrients.calories = { ...row.nutrients.calories, status: 'complete', value: 1901 + index } as typeof row.nutrients.calories;
  });
  const { calories, protein, carbs, fat } = data.summary.metrics;
  calories.value = 1973; protein.value = 131; carbs.value = 223; fat.value = 61;
  return data;
})();

const BODY_FIGURES = ['78,4', '83,6', '77,9', '76,8', '91,3'];
// Calories and target, what is left, macros and their shares, the balance, custom kcal metrics, and the week's averages and days.
const CALORIE_FIGURES = ['1.847', '2.613', '766', '127', '163', '36', '218', '56', '739', '317', '43', '294', '1.973', '131', '223', '61', '1.901', '1.902', '1.903', '1.904', '1.905', '1.906'];
const LABELS = ['accessibilityLabel', 'accessibilityHint', 'accessibilityValue', 'accessibilityActions', 'aria-label', 'aria-valuetext'];

/** Everything a person or a screen reader can get out of the tree, hidden pages included: texts, labels, values and drawn proportions. */
function exposed(view: ReturnType<typeof render>) {
  const words: string[] = [], shapes: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node === 'string') { words.push(node); return; }
    if (Array.isArray(node)) {
      const text = node.filter(child => typeof child === 'string').join(''); if (text) words.push(text);
      node.forEach(child => { if (typeof child !== 'string') walk(child); }); return;
    }
    const { children, props = {} } = (node ?? {}) as { children?: unknown; props?: Record<string, unknown> };
    for (const key of LABELS) if (props[key] !== undefined) words.push(JSON.stringify(props[key]));
    const style = StyleSheet.flatten(props.style as never) as { height?: unknown; width?: unknown; top?: unknown } | undefined;
    if (typeof props.testID === 'string' && /calorie|protein|split|ring-(fasting|snack)/u.test(props.testID)) shapes.push(`${props.testID}:${[style?.height, style?.width, style?.top].filter(size => typeof size === 'string').join()}`);
    if (children) walk(children);
  };
  walk(view.toJSON());
  return { shapes, text: words.join('\n').replaceAll('\u00a0', ' ') };
}
const has = (text: string, figure: string) => new RegExp(`(?<![\\d.,])${figure.replaceAll('.', '\\.')}(?![\\d]|[.,]\\d)`, 'u').test(text);
const found = (text: string, figures: string[]) => figures.filter(figure => has(text, figure));

function show(preferences: Partial<HomePreferences>, overrides: Partial<HomeDashboardProps> = {}, theme: ThemeMode = 'light') {
  const on = { onConfigureNutrition: jest.fn(), onMealEntry: jest.fn(), onNavigate: jest.fn(), onOpenCalories: jest.fn(), onOpenCompletedSession: jest.fn(), onOpenDay: jest.fn(),
    onOpenHabit: jest.fn(), onOpenProgress: jest.fn(), onOpenSession: jest.fn(), onRefresh: jest.fn(), onRegister: jest.fn(), onReveal: jest.fn(), onPrepareRoutine: jest.fn(), onStartRoutine: jest.fn(), onStartWorkout: jest.fn() };
  const view = render(<OwnlevelThemeProvider initialMode={theme}><HomeDashboard {...on} avatarUrl={null} calories={ready(report)} day={{ today: TODAY, weekStart: WEEK }} habits={ready(habits)}
    home={ready(home)} now={() => NOW} progressBody={ready(body)} progressRecords={ready(homeProgressRecords())} today={ready(today)}
    training={ready({ weekStart: WEEK, sessions: [], everTrained: true, recent: [], historyComplete: true })} {...overrides}
    preferences={{ ...DEFAULT_HOME_PREFERENCES, balance: true, ...preferences }} /></OwnlevelThemeProvider>);
  return { ...view, ...on };
}
beforeEach(() => { mockFontScale = 1; });

describe('Private mode: the leak gate', () => {
  it('without it every figure is there, so the gate looks for things it can find', () => {
    const { text } = exposed(show({}));
    expect(found(text, BODY_FIGURES)).toEqual(BODY_FIGURES);
    expect(found(text, CALORIE_FIGURES)).toEqual(CALORIE_FIGURES);
  });
  it('is off by default, without a control on Inicio', () => { expect(show({}).queryByTestId('home-reveal')).toBeNull(); });
  it.each(['light', 'dark'] as const)('covers weight and measures, custom ones included, and leaves calories (%s)', theme => {
    const { text } = exposed(show({ privateMode: true }, {}, theme));
    expect(found(text, BODY_FIGURES)).toEqual([]);
    expect(found(text, CALORIE_FIGURES)).toEqual(CALORIE_FIGURES);
    expect(text).toContain('Peso, oculto');
  });
  it.each(['light', 'dark'] as const)('with calories too: totals, goals, what is left, macros, balance, averages and bars (%s)', theme => {
    const view = show({ privateMode: true, privateCalories: true }, {}, theme);
    const { shapes, text } = exposed(view);
    expect(found(text, [...BODY_FIGURES, ...CALORIE_FIGURES])).toEqual([]);
    // No proportion of a covered figure is drawn either.
    expect(shapes.filter(shape => shape.includes('%'))).toEqual([]);
    expect(view.queryByTestId('home-register-ring-fasting-base')).toBeNull();
    expect(view.queryByTestId('home-register-ring-snack-base')).toBeNull();
    // What it does not cover is still there.
    expect(text).toContain('Agua: 2,25 L, objetivo 3 L');
    expect(has(text, '54')).toBe(true);
  });
  it('covers a kept reading a refresh could not renew', () => {
    const { text } = exposed(show({ privateMode: true, privateCalories: true }, { calories: stale(report), habits: stale(habits), home: stale(home), progressBody: stale(body), today: stale(today) }));
    expect(found(text, [...BODY_FIGURES, ...CALORIE_FIGURES])).toEqual([]);
  });
  it('calories alone do nothing without private mode', () => {
    expect(found(exposed(show({ privateCalories: true })).text, CALORIE_FIGURES)).toEqual(CALORIE_FIGURES);
  });
  it('the eye shows and covers again, and says which', () => {
    const covered = show({ privateMode: true });
    fireEvent.press(covered.getByRole('button', { name: 'Mostrar datos ocultos' }));
    expect(covered.onReveal).toHaveBeenCalledTimes(1);
    expect(StyleSheet.flatten(covered.getByTestId('home-reveal').props.style)).toMatchObject({ height: 44, width: 44 }); covered.unmount();
    const revealed = show({ privateMode: true, privateCalories: true }, { revealed: true });
    expect(revealed.getByRole('button', { name: 'Ocultar datos' })).toBeTruthy();
    expect(found(exposed(revealed).text, [...BODY_FIGURES, ...CALORIE_FIGURES])).toEqual([...BODY_FIGURES, ...CALORIE_FIGURES]);
  });
  it('the saving notices over Inicio keep the name and drop the figure, also the ones raised in Nutrición', () => {
    const on = { disabled: false, pending: false, onUndo: () => undefined, onClose: () => undefined };
    const text = (privacy: HomePrivacy | null, metricMessage: string, mealMessage = 'Milanesa · 640 kcal') => {
      const view = render(<OwnlevelThemeProvider initialMode="light"><NoticeCoverProvider value={privacy}>
        <MetricSavedNotice {...on} notice={{ id: 1, date: TODAY, message: metricMessage, undo: null } as never} />
        <MealAddedNotice {...on} notice={{ id: 2, date: TODAY, message: mealMessage } as never} />
      </NoticeCoverProvider></OwnlevelThemeProvider>);
      const all = exposed(view).text; view.unmount();
      return all;
    };
    const both = { body: true, calories: true };
    expect(text(null, 'Peso en ayunas: 77,9 kg')).toContain('Peso en ayunas: 77,9 kg');
    const covered = text(both, 'Peso en ayunas: 77,9 kg');
    expect(covered).toContain('Peso en ayunas: guardado'); expect(covered).toContain('Milanesa');
    expect(found(covered, ['77,9', '640'])).toEqual([]);
    expect(text(both, 'Peso en ayunas: 77,9 kg · deshecho')).toContain('Peso en ayunas: deshecho');
    expect(text(both, 'Agua: 2 L')).toContain('Agua: 2 L');
    expect(text({ body: true, calories: false }, 'Agua: 2 L')).toContain('Milanesa · 640 kcal');
  });
  it('knows a private metric by its unit or its name', () => {
    const both = { body: true, calories: true };
    const is = (name: string, unit: string | null = null, privacy: HomePrivacy = both) => isPrivateMetric({ name, unit }, privacy);
    for (const unit of ['kg', ' KG ', 'cm', 'mm', 'lb', 'libras', 'centímetros', 'pulgadas', 'kcal', 'calorías']) expect([unit, is('Otra', unit)]).toEqual([unit, true]);
    for (const name of ['Peso', 'Cintura', 'Tórax', 'Bíceps', 'Proteínas', 'Déficit']) expect([name, is(name)]).toEqual([name, true]);
    for (const [name, unit] of [['Sueño', 'h'], ['Agua', 'L'], ['Pasos', 'pasos'], ['Correr', 'km'], ['Creatina', 'g'], ['Ánimo', null]] as const) expect([name, is(name, unit)]).toEqual([name, false]);
    expect(is('Peso', 'kg', { body: false, calories: true })).toBe(false);
  });
});

describe('Density', () => {
  type Sized = { gap?: number; marginTop?: number; paddingVertical?: number; minHeight?: number; height?: number };
  const style = (view: ReturnType<typeof show>, id: string) => StyleSheet.flatten(view.getByTestId(id).props.style) as Sized;
  const fonts = (view: ReturnType<typeof show>) => {
    const sizes: unknown[] = [];
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) { node.forEach(walk); return; }
      const { children, props, type } = (node ?? {}) as { children?: unknown; props?: { style?: never }; type?: string };
      if (type === 'Text') sizes.push((StyleSheet.flatten(props?.style) as { fontSize?: number } | undefined)?.fontSize);
      if (children) walk(children);
    };
    walk(view.toJSON());
    return sizes;
  };
  it('Compacta takes air out and nothing else: same texts, same type sizes, 44 pt touch targets', () => {
    const comfortable = show({}), compact = show({ density: 'compact' });
    expect(style(comfortable, 'home-modules').gap).toBe(24);
    expect(style(compact, 'home-modules').gap).toBeLessThan(24);
    expect(style(compact, 'real-home-dashboard').gap!).toBeLessThan(style(comfortable, 'real-home-dashboard').gap!);
    expect(fonts(compact)).toEqual(fonts(comfortable));
    expect(exposed(compact).text).toBe(exposed(comfortable).text);
    expect(style(compact, 'home-calories').minHeight).toBe(44);
    for (const id of ['home-progress-records', 'home-progress-weight', 'home-now-start']) expect(style(compact, id).paddingVertical).toBe(0);
  });
  it('large text always uses Cómoda', () => {
    mockFontScale = 1.6;
    expect(style(show({ density: 'compact' }), 'home-modules').gap).toBe(24);
    mockFontScale = 1.3;
    expect(style(show({ density: 'compact' }), 'home-modules').gap).toBeLessThan(24);
  });
});
