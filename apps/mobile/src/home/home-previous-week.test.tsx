import { act, fireEvent, render, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { withTiming } from 'react-native-reanimated';

import { clearConfirmedReads, invalidateConfirmedReads } from '@/api/confirmed-read-cache';
import type { TrainingHistorySession } from '@/api/training-history';
import { OwnlevelThemeProvider } from '@/design-system';
import type { TrainingWeek } from '@/training/training-week';

import { HomePullProvider, type PullReads } from './home-previous-week';
import type { HomeResource } from './home-resource';
import { HomeViewProvider } from './home-view';
import { homeLayouts } from './home-layout';
import { HomeWeek } from './home-week';

/** Requests are the real paths over a simulated client. */
type Read = { path: string; parse: (raw: unknown) => unknown };
const mockRead = jest.fn<(options: Read) => Promise<unknown>>();
const mockClient = { read: (options: Read) => mockRead(options) };
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));
let mockReduced = true;
const mockBlur = new Set<() => void>();
jest.mock('expo-router', () => ({ useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(() => {
  const leave = effect(); if (!leave) return; mockBlur.add(leave); return () => { mockBlur.delete(leave); leave(); };
}, [effect]) }));
jest.mock('./home-page-control', () => jest.requireActual('./home-page-control.tsx'));
jest.mock('./home-week-title', () => jest.requireActual('./home-week-title.tsx'));
jest.mock('expo-glass-effect', () => ({ isGlassEffectAPIAvailable: () => false, isLiquidGlassAvailable: () => false }));
jest.mock('@/design-system', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ...jest.requireActual<object>('@/design-system'), useReduceMotion: () => mockReduced, AppSheet: ({ children }: { children: React.ReactNode }) => <View>{children}</View> };
});
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() } }));
jest.mock('@/metrics/presentation-provider', () => ({ useMetricPresentations: () => [] }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
// The contract parsers have their own tests: here the client answers with what they would let through.
jest.mock('@/api/nutrition-report', () => ({ ...jest.requireActual<object>('@/api/nutrition-report'),
  fetchNutritionReport: (client: typeof mockClient, query: { from: string; to: string }) => client.read({ path: `report?from=${query.from}&to=${query.to}`, parse: raw => raw }) }));
jest.mock('@/api/training-history', () => ({ fetchTrainingHistory: (client: typeof mockClient, cursor: string | null) => client.read({ path: `history?cursor=${cursor}`, parse: raw => raw }) }));

const TODAY = '2026-10-14', WEEK = '2026-10-12', LAST = '2026-10-05';
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' };
const session = (id: string, logDate: string, sets: number, minutes: number | null): TrainingHistorySession => ({ id, logDate, routineId: null, routineName: 'Push', routineColor: null,
  startedAt: `${logDate}T12:00:00Z`, endedAt: `${logDate}T13:00:00Z`, durationMilliseconds: minutes === null ? null : minutes * 60_000, exercisesCompleted: 1, completedSets: sets, volumeKg: null });
const ROWS = [session('now', '2026-10-13', 9, 50), session('b', '2026-10-08', 20, 60), session('a', LAST, 18, 45), session('old', '2026-10-01', 99, 99)];
const training = (recent = ROWS, historyComplete = false): HomeResource<TrainingWeek> => ({ status: 'ready', confirmedAt: 1,
  data: { weekStart: WEEK, everTrained: true, sessions: recent.slice(0, 1), recent, historyComplete } });
const metric = (value: number | null, denominator: number) => ({ value, denominator, partialDays: 0 });
const report = { today: TODAY, range: { start: LAST, end: '2026-10-11' }, summary: { metrics: { calories: metric(2100, 5), protein: metric(0, 5), carbs: metric(null, 0), fat: metric(70, 5) } },
  days: [{ date: LAST, hasNutrition: true, targetCalories: 2200, nutrients: { calories: { value: 0, status: 'complete' } } }, { date: '2026-10-06', hasNutrition: false, targetCalories: 2200, nutrients: { calories: { value: null, status: 'none' } } }] };
const habits = { today: TODAY, week: 'previous', weekStart: LAST, weekEnd: '2026-10-11', previousWeekStart: '2026-09-28', previousWeekEnd: '2026-10-04', completedDays: 7,
  items: [{ id: 'm1', name: 'Agua', unit: 'L', valueType: 'decimal', average: 2.5, coverage: { registered: 4, eligible: 7, ratio: 4 / 7 }, comparison: comparison(2.5), systemKey: 'water' },
    { id: 'm2', name: 'Sueño', unit: 'h', valueType: 'decimal', average: null, coverage: { registered: 0, eligible: 7, ratio: 0 }, comparison: comparison(null), systemKey: 'sleep' }] };
function comparison(current: number | null) { return { status: 'insufficient_data', change: null, current, previous: null, difference: null, percent: null, reason: null } as never; }
const failed = new Set<string>();
const paths = () => mockRead.mock.calls.map(([{ path }]) => path.replace('/api/mobile/v1/progress/', ''));
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });

const pullReads: PullReads = new Set();
const onOpenCalories = jest.fn(), onOpenDay = jest.fn(), onRetry = jest.fn();
function element({ weekStart = WEEK, today = TODAY, read = training(), hidden = false } = {}) {
  const privacy = { body: hidden, calories: hidden };
  return <OwnlevelThemeProvider initialMode="light"><HomeViewProvider value={{ layout: homeLayouts.comfortable, privacy }}><HomePullProvider value={pullReads}><HomeWeek
    calories={{ data: undefined, status: 'loading', confirmedAt: null }} habits={{ data: undefined, status: 'loading', confirmedAt: null }} training={read}
    onMetrics={() => undefined} onOpenCalories={onOpenCalories} onOpenDay={onOpenDay} onOpenHabit={() => undefined} onProgress={() => undefined} onRetry={onRetry}
    today={today} weekStart={weekStart} week={{ status: 'ok', data: { todaySessions: [], summary: { weekStart, weekEnd: '2026-10-18', sessions: 1, sets: 9, minutes: 50, routines: {}, trainingDays: ['2026-10-13'] } } }} />
  </HomePullProvider></HomeViewProvider></OwnlevelThemeProvider>;
}
const all = { includeHiddenElements: true };
async function choose(view: ReturnType<typeof render>, label: string) {
  fireEvent.press(view.getByTestId('home-week-title')); fireEvent.press(view.getByRole('button', { name: new RegExp(`^${label}$`, 'u') })); await settle();
}
async function previous(options?: Parameters<typeof element>[0]) {
  const view = render(element(options)); await settle();
  expect(mockRead).not.toHaveBeenCalled();
  await choose(view, 'Semana pasada');
  return view;
}

beforeEach(() => {
  clearConfirmedReads(mockClient as never); failed.clear(); mockRead.mockReset(); onOpenCalories.mockReset(); onOpenDay.mockReset(); onRetry.mockReset();
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse(`${TODAY}T15:00:00Z`)); jest.spyOn(console, 'info').mockImplementation(() => undefined);
  mockRead.mockImplementation(async ({ path }) => {
    if ([...failed].some(name => path.includes(name))) return { status: 'unavailable', reason: 'network', meta };
    return { status: 'ok', meta, data: path.startsWith('report') ? report : path.startsWith('history') ? { sessions: ROWS, nextCursor: 'more' } : habits };
  });
});

describe('Inicio › la semana pasada', () => {
  it('offers the two weeks by name, without their dates (#1010)', async () => {
    const view = render(element()); await settle();
    fireEvent.press(view.getByTestId('home-week-title'));
    expect(view.getAllByRole('button', { name: /^Esta semana$/u })).toHaveLength(2); /* the title and its choice */ expect(view.getByRole('button', { name: /^Semana pasada$/u })).toBeTruthy();
    expect(view.queryByText(/\d+–\d+|oct/u)).toBeNull();
  });
  it('keeps the room, the page and the title box when the other week arrives shorter (#1010)', async () => {
    const view = render(element()); await settle();
    const lay = (heights: number[]) => heights.forEach((height, index) => fireEvent(view.getByTestId(`home-week-content-${index}`, all), 'layout', { nativeEvent: { layout: { height } } }));
    const room = () => StyleSheet.flatten(view.getByTestId('home-week-viewport').props.style).height;
    const box = () => within(view.getByTestId('home-week-title-sizer', all)).getByText('Semana pasada', all);
    lay([156, 190, 230]); fireEvent.press(view.getByTestId('home-week-page-2')); expect(room()).toBe(230); expect(box()).toBeTruthy();
    await choose(view, 'Semana pasada');
    expect(room()).toBe(230); lay([150, 190, 60]); expect(room()).toBe(230); expect(box()).toBeTruthy();
    expect(view.getByTestId('home-week-page-2').props.accessibilityState).toEqual({ selected: true });
    await choose(view, 'Esta semana'); expect(room()).toBe(230);
    // Measured one page at a time, never through a shorter room; and again, back and forth.
    lay([156]); expect(room()).toBe(230); lay([156, 190, 200]); expect(room()).toBe(230);
    await choose(view, 'Semana pasada'); lay([150, 190, 260]); expect(room()).toBe(260);
    await choose(view, 'Esta semana'); lay([156, 190, 200]); expect(room()).toBe(260);
    // Another width or text size starts over from what the pages measure, even if none of them changes its height.
    fireEvent(view.getByTestId('home-week-carousel'), 'layout', { nativeEvent: { layout: { width: 600 } } }); expect(room()).toBe(200);
  });
  it('gives the extra room back when Inicio loses focus, and opens a taller week softly (#1010)', async () => {
    mockReduced = false;
    const view = render(element()); await settle();
    const lay = (heights: number[]) => heights.forEach((height, index) => fireEvent(view.getByTestId(`home-week-content-${index}`, all), 'layout', { nativeEvent: { layout: { height } } }));
    const room = () => StyleSheet.flatten(view.getByTestId('home-week-viewport').props.style).height;
    const timing = jest.mocked(withTiming);
    timing.mockClear(); lay([156, 190, 200]); expect(room()).toBe(200); expect(timing.mock.calls.filter(([to]) => to === 200)).toHaveLength(0);
    await choose(view, 'Semana pasada'); lay([150, 190, 260]); expect(room()).toBe(260); expect(timing.mock.calls.some(([to]) => to === 260)).toBe(true);
    await choose(view, 'Esta semana'); lay([156, 190, 200]); expect(room()).toBe(260);
    act(() => { mockBlur.forEach(leave => leave()); }); expect(room()).toBe(200); mockReduced = true;
  });
  it('asks for nothing until it is chosen; then only for the two readings Inicio does not have, over its exact range', async () => {
    const view = await previous();
    expect(paths().sort()).toEqual(['habits?week=previous', 'report?from=2026-10-05&to=2026-10-11']);
    expect(view.getByText('Semana pasada')).toBeTruthy();
    // Entrenos comes out of the history already read: only that week's sessions, and its days.
    expect(view.getByLabelText('2 entrenos la semana pasada, 38 series · 1 h 45 min')).toBeTruthy();
    expect(view.getByLabelText('Lunes, entrenaste')).toBeTruthy(); expect(view.getByLabelText('Martes, sin entreno')).toBeTruthy();
    fireEvent.press(view.getByTestId('home-week-day-2026-10-08')); expect(onOpenDay).toHaveBeenCalledWith('2026-10-08');
  });
  it('keeps zero, missing and coverage apart, and opens the report of that week', async () => {
    const view = await previous();
    expect(view.getByTestId('home-week-calorie-2026-10-05-zero', all)).toBeTruthy();
    expect(view.queryByTestId('home-week-calorie-2026-10-06-zero', all)).toBeNull();
    expect(view.getByText('5 de 7 días', all)).toBeTruthy();
    expect(view.getByLabelText(/^Proteína: 0 g/u, all)).toBeTruthy(); expect(view.getByLabelText(/^Carbos: —/u, all)).toBeTruthy();
    expect(view.getByText('Promedio · 4 de 7 días', all)).toBeTruthy(); expect(view.getByText('Promedio · 0 de 7 días', all)).toBeTruthy();
    fireEvent.press(view.getByTestId('home-week-calories', all));
    expect(onOpenCalories).toHaveBeenCalledWith({ from: '2026-10-05', to: '2026-10-11' });
  });
  it('reads the history itself only when what Inicio has does not reach past that week', async () => {
    const view = await previous({ read: training(ROWS.slice(0, 2)) });
    expect(paths().filter(path => path.startsWith('history'))).toEqual(['history?cursor=null']);
    expect(view.getByLabelText('2 entrenos la semana pasada, 38 series · 1 h 45 min')).toBeTruthy();
  });
  it('waits for the history on its way instead of asking twice', async () => {
    const view = await previous({ read: { data: undefined, status: 'loading', confirmedAt: null } });
    expect(paths().some(path => path.startsWith('history'))).toBe(false);
    expect(view.getByLabelText('Cargando tu semana')).toBeTruthy();
    view.rerender(element()); await settle();
    expect(view.getByTestId('home-week-summary')).toBeTruthy(); expect(paths().some(path => path.startsWith('history'))).toBe(false);
  });
  it('a week without sessions is a real zero, and a missing duration is said', async () => {
    const view = await previous({ read: training([ROWS[0]!, ROWS[3]!]) });
    expect(view.getByLabelText('0 entrenos la semana pasada, 0 series · 0 min')).toBeTruthy();
    view.rerender(element({ read: training([session('a', LAST, 18, null), ROWS[3]!]) })); await settle();
    expect(view.getByLabelText('1 entreno la semana pasada, 18 series · Duración incompleta')).toBeTruthy();
  });
  it('each page fails on its own, says which week and retries only itself', async () => {
    failed.add('report'); failed.add('history'); failed.add('habits');
    const view = await previous({ read: training(ROWS.slice(0, 1)) });
    for (const text of ['No pudimos cargar la semana pasada.', 'No pudimos cargar Nutrición de la semana pasada.', 'No pudimos cargar Hábitos de la semana pasada.']) expect(view.getByText(text, all)).toBeTruthy();
    failed.clear(); mockRead.mockClear();
    fireEvent.press(within(view.getByTestId('home-week-nutrition-error', all)).getByText('Reintentar', all)); await settle();
    expect(paths()).toEqual(['report?from=2026-10-05&to=2026-10-11']); expect(view.getByTestId('home-week-calories', all)).toBeTruthy(); expect(onRetry).not.toHaveBeenCalled();
  });
  it('never shows another week as this one', async () => {
    mockRead.mockImplementation(async ({ path }) => ({ status: 'ok', meta, data: path.startsWith('report') ? { ...report, range: { start: WEEK, end: TODAY } } : { ...habits, weekStart: WEEK } }));
    const view = await previous();
    expect(view.getByTestId('home-week-nutrition-error', all)).toBeTruthy(); expect(view.getByTestId('home-habits-error', all)).toBeTruthy();
  });
  it('keeps the page, and coming back within 30 s asks for nothing; a write that moves a reading asks for that one', async () => {
    const view = render(element()); await settle();
    fireEvent.press(view.getByTestId('home-week-page-1'));
    await choose(view, 'Semana pasada');
    expect(view.getByTestId('home-week-calories')).toBeTruthy(); // visible: still on Nutrición
    mockRead.mockClear();
    await choose(view, 'Esta semana'); expect(view.getByTestId('home-week-nutrition-loading')).toBeTruthy();
    await choose(view, 'Semana pasada'); expect(paths()).toEqual([]);
    act(() => invalidateConfirmedReads(mockClient as never, '/api/mobile/v1/body/weights/2026-10-06')); await settle();
    expect(paths()).toEqual(['report?from=2026-10-05&to=2026-10-11']);
  });
  it('pull-to-refresh asks again for what is on screen, and for nothing once back on the current week', async () => {
    const view = await previous(); mockRead.mockClear();
    await act(async () => { await Promise.all([...pullReads].map(read => read())); });
    expect(paths().sort()).toEqual(['habits?week=previous', 'report?from=2026-10-05&to=2026-10-11']);
    await choose(view, 'Esta semana'); expect(pullReads.size).toBe(0);
  });
  it('goes back to the current week when the week turns', async () => {
    const view = await previous();
    view.rerender(element({ weekStart: '2026-10-19', today: '2026-10-19' })); await settle();
    expect(view.getByText('Esta semana')).toBeTruthy(); expect(view.queryByText('Semana pasada')).toBeNull();
  });
  it('private mode covers it too', async () => {
    const view = await previous({ hidden: true });
    expect(view.getByLabelText('Calorías y macros de la semana pasada, ocultas', all)).toBeTruthy();
    expect(view.queryByText(/2\.100/u, all)).toBeNull();
  });
});
