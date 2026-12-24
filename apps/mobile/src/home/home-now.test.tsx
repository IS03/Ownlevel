import { act, fireEvent, render, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert, StyleSheet } from 'react-native';

import type { HistoryDay } from '@/api/history';
import type { MobileHomeDayType, MobileHomeMuscleLastDates, MobileHomeResponse, MobileHomeTodaySession } from '@/api/home';
import { OwnlevelThemeProvider, type ThemeMode } from '@/design-system';

import { HomeDashboard, type HomeDashboardProps } from './home-dashboard';
import { doneDetail, homeDayPlan, homeNow, HomeNowRow, type HomeNow } from './home-now';
import { DEFAULT_HOME_PREFERENCES, HOME_MODULES, type HomePreferences } from './home-preferences';
import type { HomeTrainingWeek } from './home-data';
import type { HomeResource } from './home-resource';
import { muscleRecencyText, trainingPageHeight } from './home-week';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true,
  default: () => ({ width: 393, height: 852, scale: 3, fontScale: mockFontScale }),
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/training/start-confirm', () => jest.requireActual('../training/start-confirm.tsx'));
jest.mock('@/design-system', () => ({ ...jest.requireActual<object>('@/design-system'), useReduceMotion: () => true }));
jest.mock('expo-glass-effect', () => ({ isGlassEffectAPIAvailable: () => false, isLiquidGlassAvailable: () => false }));
jest.mock('./home-add-menu', () => ({ HomeAddMenu: () => null }));

const TODAY = '2026-10-10', WEEK = '2026-10-05', NOW = Date.parse('2026-10-10T21:23:00.000Z');
const done = (id: string, name: string, hour: string, minutes: number | null, completedSets: number): MobileHomeTodaySession => ({
  id, name, startedAt: `${TODAY}T${hour}:00:00.000Z`, endedAt: `${TODAY}T${hour}:59:00.000Z`, durationMilliseconds: minutes === null ? null : minutes * 60_000,
  exercisesCompleted: 4, completedSets, status: 'completed' });
const active = { id: 'act', name: 'Push', logDate: TODAY, startedAt: `${TODAY}T21:00:00.000Z`, exercisesCompleted: 3, totalExercises: 6, completedSets: 9, totalSets: 18, progressPercent: 50 };
type Nutrition = Extract<MobileHomeResponse['nutrition'], { status: 'ok' }>['data'];

function home({ activeSession = null as typeof active | null, date = TODAY, groups = {} as Record<string, number>, nutrition = {} as Partial<Nutrition>, sessions = [] as MobileHomeTodaySession[], muscleLastDates = undefined as MobileHomeMuscleLastDates | undefined } = {}): MobileHomeResponse {
  return {
    date, profile: { status: 'ok', data: { displayName: 'Nacho' } },
    nutrition: { status: 'ok', data: { calories: 1840, calorieTarget: 2600, proteinG: 128, proteinTargetG: 160, mealCount: 3, waterL: 2.25, waterTargetL: 3, energyBalanceKcal: null, ...nutrition } },
    training: { activeSession: { status: 'ok', data: activeSession }, workoutStartRoutines: { status: 'ok', data: [] },
      week: { status: 'ok', data: { todaySessions: sessions, ...(muscleLastDates ? { muscleLastDates } : {}), summary: { weekStart: WEEK, weekEnd: '2026-10-11', sessions: 3, sets: 54, minutes: 157, routines: {}, muscleGroups: groups, trainingDays: [WEEK] } } } },
  };
}
type Missing = Partial<Record<'calories' | 'proteinG' | 'carbsG' | 'fatG', number>>;
function day({ date = TODAY, entries = 3, missing = {} as Missing, totals = {} as Missing } = {}): HistoryDay {
  const of = (key: keyof Missing, total: number) => ({ knownTotal: totals[key] ?? total, missingCount: missing[key] ?? 0 });
  return { date, today: date, discovery: null, training: { status: 'ok', data: { sessions: [] } }, activeSession: { status: 'ok', data: null },
    nutrition: { status: 'ok', data: { dayState: 'recorded', context: {}, summary: { calories: of('calories', 1840), proteinG: of('proteinG', 128), carbsG: of('carbsG', 210), fatG: of('fatG', 52), entryCount: entries, mealCount: entries } } },
    body: { date, today: date, weight: { status: 'ok', data: null }, measurement: { status: 'ok', data: null } },
    metrics: { status: 'ok', data: { metrics: [] } } } as unknown as HistoryDay;
}
const ready = <T,>(data: T): HomeResource<T> => ({ confirmedAt: NOW, data, status: 'ready' });
const stale = <T,>(data: T): HomeResource<T> => ({ confirmedAt: NOW - 2 * 3_600_000, data, status: 'unavailable' });
const failed: HomeResource<never> = { confirmedAt: null, data: undefined, status: 'unavailable' };
const loading: HomeResource<never> = { confirmedAt: null, data: undefined, status: 'loading' };

function show(overrides: Partial<HomeDashboardProps> = {}, theme: ThemeMode = 'light') {
  const on = { onConfigureNutrition: jest.fn(), onMealEntry: jest.fn(), onNavigate: jest.fn(), onOpenCalories: jest.fn(), onOpenCompletedSession: jest.fn(), onOpenDay: jest.fn(),
    onOpenHabit: jest.fn(), onOpenProgress: jest.fn(), onOpenSession: jest.fn(), onRefresh: jest.fn(), onRegister: jest.fn(), onPrepareRoutine: jest.fn(), onStartRoutine: jest.fn(), onStartWorkout: jest.fn() };
  const view = render(<OwnlevelThemeProvider initialMode={theme}><HomeDashboard {...on} avatarUrl={null} calories={loading} day={{ today: TODAY, weekStart: WEEK }} habits={loading}
    home={ready(home())} now={() => NOW} progressBody={loading} progressRecords={loading} today={ready(day())} training={loading} {...overrides} /></OwnlevelThemeProvider>);
  return { ...view, ...on };
}
const now = (view: ReturnType<typeof show>) => within(view.getByTestId('home-now'));
beforeEach(() => { mockFontScale = 1; });

describe('Ahora: one state by priority', () => {
  const plan = { kind: 'training', routineName: 'Pull' } as const, rest = { kind: 'rest' } as const, sessions = [done('a', 'Push', '12', 55, 18)];
  it('session in progress > trained today > confirmed plan > confirmed rest > a generic start', () => {
    expect(homeNow({ active, plan, sessions }).kind).toBe('active');
    expect(homeNow({ active: null, plan, sessions }).kind).toBe('done');
    expect(homeNow({ active: null, plan: rest, sessions }).kind).toBe('done');
    expect(homeNow({ active: null, plan, sessions: [] })).toEqual({ kind: 'planned', routineName: 'Pull' });
    expect(homeNow({ active: null, plan: rest, sessions: [] })).toEqual({ kind: 'rest' });
    expect(homeNow({ active: null, plan: null, sessions: [] })).toEqual({ kind: 'start' });
  });
  it('the total of the day never adds up an unknown duration', () => {
    expect(doneDetail(sessions)).toBe('Push · 55 min · 18 series');
    expect(doneDetail([...sessions, done('b', 'Movilidad', '10', 20, 6)])).toBe('2 sesiones · 75 min · 24 series');
    expect(doneDetail([...sessions, done('b', 'Movilidad', '10', null, 6)])).toBe('2 sesiones · 24 series');
  });
});

describe('Ahora on Inicio', () => {
  it('a session in progress wins over one finished today and goes back to it', () => {
    const view = show({ home: ready(home({ activeSession: active, sessions: [done('a', 'Pull', '11', 60, 12)] })) });
    expect(now(view).getAllByRole('button')).toHaveLength(1);
    fireEvent.press(view.getByRole('button', { name: 'Volver a la sesión. Push · 23 min · 3 de 6 ejercicios' }));
    expect(view.onOpenSession).toHaveBeenCalledWith('act');
    expect(view.queryByText(/Hasta ahora|Entrenaste hoy/)).toBeNull();
  });
  it('trained today reads «Hasta ahora», opens that session and never offers the routine as pending', () => {
    const view = show({ home: ready(home({ sessions: [done('a', 'Push', '12', 55, 18)] })) });
    expect(now(view).getByRole('header', { name: 'Hasta ahora' })).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Entrenaste hoy. Push · 55 min · 18 series' }));
    expect(view.onOpenCompletedSession).toHaveBeenCalledWith('a');
    expect(view.queryByText(/Arrancar rutina|Hoy entrenás|cerró/)).toBeNull();
    fireEvent.press(view.getByRole('button', { name: '+ Nueva sesión' }));
    expect(view.onStartWorkout).toHaveBeenCalledTimes(1);
  });
  it('several sessions open the day', () => {
    const view = show({ home: ready(home({ sessions: [done('a', 'Push', '12', 55, 18), done('b', 'Movilidad', '10', 20, 6)] })) });
    fireEvent.press(view.getByRole('button', { name: 'Entrenaste hoy. 2 sesiones · 75 min · 24 series' }));
    expect(view.onOpenDay).toHaveBeenCalledWith(TODAY);
    expect(view.onOpenCompletedSession).not.toHaveBeenCalled();
  });
  it('without a session nor a plan it opens the chooser and never claims rest', () => {
    const view = show();
    fireEvent.press(view.getByRole('button', { name: 'Arrancar rutina. Elegí qué entrenar' }));
    expect(view.onStartWorkout).toHaveBeenCalledTimes(1);
    expect(now(view).queryByText(/descans|libre|Hasta ahora/i)).toBeNull();
  });
  describe('rotation', () => {
    const rotation = { enabled: true, order: ['push', 'pull'], skipped: [] };
    const routine = (id: string, name: string) => ({ id, name, color: null, exerciseCount: 6, setCount: 18 });
    const history = (routineId: string | null = 'push') => ready({ everTrained: true, historyComplete: true, recent: [{ endedAt: '2026-10-08T12:00:00.000Z', routineId }], sessions: [], weekStart: WEEK } as unknown as HomeTrainingWeek);
    const withRoutines = (options: Parameters<typeof home>[0] = {}) => {
      const data = home(options); data.training.workoutStartRoutines = { status: 'ok', data: [routine('push', 'Push'), routine('pull', 'Pull')] }; return data;
    };
    const kind = (props: Partial<HomeDashboardProps>) => {
      const view = show({ home: ready(withRoutines()), rotation, training: history(), ...props });
      const found = String(view.getByTestId(/^home-now-/).props.testID); view.unmount(); return found;
    };
    it.each<ThemeMode>(['light', 'dark'])('says what follows as a suggestion, asks before starting and keeps the chooser at hand (%s)', theme => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
      const view = show({ home: ready(withRoutines()), rotation, training: history() }, theme);
      expect(now(view).queryByText(/Hoy entrenás|descans/i)).toBeNull();
      fireEvent.press(view.getByRole('button', { name: 'Te toca: Pull. Sigue en tu rotación' }));
      expect(view.onStartRoutine).not.toHaveBeenCalled();
      expect(alert).toHaveBeenLastCalledWith('¿Empezar Pull?', undefined, expect.anything(), expect.anything());
      act(() => alert.mock.calls.at(-1)![2]!.find(button => button.text === 'Empezar')!.onPress!());
      expect(view.onStartRoutine).toHaveBeenCalledWith('pull');
      fireEvent.press(view.getByRole('button', { name: 'Preparar Pull' }));
      expect(view.onPrepareRoutine).toHaveBeenCalledWith(expect.objectContaining({ id: 'pull', name: 'Pull' }));
      expect(view.onStartRoutine).toHaveBeenCalledTimes(1);
      fireEvent.press(view.getByRole('button', { name: 'Elegir otra' }));
      expect(view.onStartWorkout).toHaveBeenCalledTimes(1);
      alert.mockRestore();
    });
    it('gives way to a session in progress, to what was done today and to a confirmed plan or rest', () => {
      expect(kind({})).toBe('home-now-rotation');
      expect(kind({ home: ready(withRoutines({ activeSession: active })) })).toBe('home-now-active');
      expect(kind({ home: ready(withRoutines({ sessions: [done('a', 'Push', '12', 55, 18)] })) })).toBe('home-now-done');
      const next = { id: 'pull', name: 'Pull' };
      expect(homeNow({ active: null, next, plan: { kind: 'rest' }, sessions: [] }).kind).toBe('rest');
      expect(homeNow({ active: null, next, plan: { kind: 'training', routineName: null }, sessions: [] }).kind).toBe('planned');
    });
    it('off, without history, or with the history unread, failed or from another day, it is the plain start', () => {
      expect(kind({ rotation: { ...rotation, enabled: false } })).toBe('home-now-start');
      expect(kind({ rotation: undefined })).toBe('home-now-start');
      expect(kind({ training: history(null) })).toBe('home-now-start');
      expect(kind({ training: loading })).toBe('home-now-start');
      expect(kind({ training: { ...history(), status: 'unavailable' } })).toBe('home-now-start');
      expect(kind({ home: stale(withRoutines({ date: '2026-10-09' })) })).toBe('home-now-start');
    });
  });
  it("yesterday's cached reading is not «Entrenaste hoy»", () => {
    const view = show({ home: stale(home({ date: '2026-10-09', sessions: [done('a', 'Push', '12', 55, 18)] })) });
    expect(view.queryByText('Entrenaste hoy')).toBeNull();
    expect(view.getByTestId('home-now-start')).toBeTruthy();
  });
  it('an unverifiable session offers a retry, not a start; loading claims nothing', () => {
    const data = home(); data.training.activeSession = { status: 'unavailable' };
    const view = show({ home: ready(data) });
    expect(view.getByText('Estado no disponible')).toBeTruthy();
    expect(view.queryByTestId('home-now')).toBeNull(); view.unmount();
    const first = show({ home: loading });
    expect(first.getByLabelText('Cargando tu entrenamiento de hoy')).toBeTruthy();
    expect(first.queryByTestId('home-now')).toBeNull();
  });
  it('off: the previous block', () => {
    const view = show({ preferences: { ...DEFAULT_HOME_PREFERENCES, nowRow: false } });
    expect(view.queryByTestId('home-now')).toBeNull();
    expect(view.getByTestId('home-start-routine-glass')).toBeTruthy();
  });
  it.each([
    [{ kind: 'planned', routineName: 'Pull' }, 'Hoy entrenás Pull. Elegí la rutina y arrancá'],
    [{ kind: 'rest' }, 'Hoy descansás. Si igual querés entrenar, elegí una rutina'],
  ] as [HomeNow, string][])('a confirmed plan (%j) opens the chooser', (state, name) => {
    const start = jest.fn();
    const view = render(<OwnlevelThemeProvider initialMode="light"><HomeNowRow now={NOW} onOpenCompletedSession={jest.fn()} onOpenDay={jest.fn()} onOpenSession={jest.fn()} onPrepareRoutine={jest.fn()} onStartRoutine={jest.fn()} onStartWorkout={start} state={state} /></OwnlevelThemeProvider>);
    fireEvent.press(view.getByRole('button', { name }));
    expect(start).toHaveBeenCalledTimes(1);
  });
});

describe('Ahora with the type of day of /home', () => {
  type State = MobileHomeDayType['training']['state'];
  const states: (State | 'old server')[] = ['planned', 'rest', 'done', 'unknown', 'old server'];
  const typed = (state: State | 'old server', options: Parameters<typeof home>[0] = {}): MobileHomeResponse => ({ ...home(options),
    ...(state === 'old server' ? {} : { dayType: { training: { state, source: state === 'unknown' ? null : 'override' }, work: { state: 'off', source: 'schedule' } } as MobileHomeDayType }) });
  const push = done('a', 'Push', '12', 55, 18);

  it.each(states.flatMap(state => [
    [state, 'in progress, one done', { activeSession: active, sessions: [push] }, 'active'],
    [state, 'in progress', { activeSession: active }, 'active'],
    [state, 'done', { sessions: [push] }, 'done'],
    [state, 'nothing yet', {}, state === 'planned' ? 'planned' : state === 'rest' ? 'rest' : 'start'],
  ] as [State | 'old server', string, Parameters<typeof home>[0], string][]))('%s · %s', (state, _name, options, kind) => {
    const view = show({ home: ready(typed(state, options)) });
    expect(view.getByTestId(`home-now-${kind}`)).toBeTruthy();
    expect(now(view).getAllByRole('button')).toHaveLength(kind === 'done' ? 2 : 1); // done adds the quiet «+ Nueva sesión»
    expect(now(view).getByRole('header', { name: kind === 'done' ? 'Hasta ahora' : 'Ahora' })).toBeTruthy();
    if (kind !== 'planned') expect(now(view).queryByText(/Hoy entrenás/)).toBeNull();
    if (kind !== 'rest') expect(now(view).queryByText(/descans/i)).toBeNull();
  });
  it('off work is not rest', () => {
    expect(homeDayPlan(typed('unknown'), TODAY)).toBeNull();
    expect(show({ home: ready(typed('unknown')) }).getByText('Arrancar rutina')).toBeTruthy();
  });
  it('a plan without a routine opens the chooser, naming none', () => {
    const view = show({ home: ready(typed('planned')) });
    fireEvent.press(view.getByRole('button', { name: 'Hoy entrenás. Elegí la rutina y arrancá' }));
    expect(view.onStartWorkout).toHaveBeenCalledTimes(1);
  });
  it('rest is neutral, with one optional action', () => {
    const view = show({ home: ready(typed('rest')) });
    fireEvent.press(view.getByRole('button', { name: 'Hoy descansás. Si igual querés entrenar, elegí una rutina' }));
    expect(view.onStartWorkout).toHaveBeenCalledTimes(1);
  });
  it("yesterday's plan, or one whose sessions could not be read, claims nothing", () => {
    for (const state of ['planned', 'rest'] as const) {
      const unread = typed(state); unread.training.week = { status: 'unavailable' };
      for (const reading of [stale(typed(state, { date: '2026-10-09' })), ready(unread)]) {
        const view = show({ home: reading });
        expect(view.getByTestId('home-now-start')).toBeTruthy(); view.unmount();
      }
    }
  });
  it('a session in progress stays at hand with Entrenamiento hidden; a plan alone does not come back', () => {
    const preferences: HomePreferences = { ...DEFAULT_HOME_PREFERENCES, hidden: ['training'] };
    const resumed = show({ home: ready(typed('rest', { activeSession: active })), preferences });
    fireEvent.press(resumed.getByRole('button', { name: /^Volver a la sesión/ }));
    expect(resumed.onOpenSession).toHaveBeenCalledWith('act'); resumed.unmount();
    expect(show({ home: ready(typed('planned')), preferences }).queryByTestId('home-now')).toBeNull();
  });
  it.each(['light', 'dark'] as const)('%s: private mode and Compacta keep the row readable, and «Ahora» off keeps the previous block', theme => {
    const compact: HomePreferences = { ...DEFAULT_HOME_PREFERENCES, density: 'compact', privateMode: true, privateCalories: true };
    const view = show({ home: ready(typed('rest')), preferences: compact }, theme);
    expect(view.getByText('Hoy descansás')).toBeTruthy(); view.unmount();
    const off = show({ home: ready(typed('rest')), preferences: { ...compact, nowRow: false } }, theme);
    expect(off.queryByTestId('home-now')).toBeNull();
    expect(off.getByText('Arrancar rutina')).toBeTruthy();
  });
});

describe('Agua under protein', () => {
  const water = (waterL: number | null, waterTargetL: number | null) => show({ home: ready(home({ nutrition: { waterL, waterTargetL } })) });
  it.each([
    [2.25, 3, 'Agua: 2,25 L, objetivo 3 L', '2,25 / 3 L', '75%'],
    [3.5, 3, 'Agua: 3,5 L, objetivo 3 L, 0,5 L por encima del objetivo', '3,5 / 3 L', '100%'],
    [0, 3, 'Agua: 0 L, objetivo 3 L', '0 / 3 L', null],
    [null, 3, 'Agua: sin registro, objetivo 3 L', '— / 3 L', null],
    [2, null, 'Agua: 2 L', '2 L', undefined],
  ])('%s of %s', (value, target, label, text, width) => {
    const view = water(value, target);
    expect(view.getByLabelText(label)).toBeTruthy();
    expect(view.getByText(text, { includeHiddenElements: true })).toBeTruthy();
    expect(view.getByTestId('home-water').props.accessibilityRole).toBeUndefined(); // it reads; Métricas loads
    if (width === undefined) expect(view.queryByTestId('home-water-bar')).toBeNull();
    else if (width === null) expect(view.queryByTestId('home-water-bar-fill')).toBeNull();
    else expect(StyleSheet.flatten(view.getByTestId('home-water-bar-fill').props.style).width).toBe(width);
  });
  it('without a record nor a goal it says nothing', () => { expect(water(null, null).queryByTestId('home-water')).toBeNull(); });
});

describe('Nutrition: no record, real zero, partial, failed and cached differ', () => {
  const nutrition = (values: Partial<Nutrition>, today: HomeResource<HistoryDay>) => show({ home: ready(home({ nutrition: values })), today });
  it('a meal of 0 kcal is a zero with the whole goal left', () => {
    const view = nutrition({ calories: 0, proteinG: 0, mealCount: 1 }, ready(day({ entries: 1, totals: { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 } })));
    expect(view.getByLabelText('Calorías consumidas: 0 de 2.600 kcal, 2.600 restantes')).toBeTruthy();
    expect(view.queryByTestId('home-nutrition-partial')).toBeNull();
  });
  it('meals without any known value are not a zero', () => {
    const view = nutrition({ calories: 0, proteinG: 0, mealCount: 2 }, ready(day({ entries: 2, missing: { calories: 2, proteinG: 2 }, totals: { calories: 0, proteinG: 0 } })));
    expect(view.getByText('Comidas sin calorías cargadas')).toBeTruthy();
    expect(view.getByLabelText('Proteína: sin registro, objetivo 160 g')).toBeTruthy();
    expect(view.getByText('Parcial · Faltan datos: calorías (2 de 2 comidas), proteína (2 de 2)')).toBeTruthy();
  });
  it('/home alone tells an unknown or partial total from a zero, with the day reading failed', () => {
    const unknown = nutrition({ calories: 0, proteinG: 0, mealCount: 2, missingMeals: { calories: 2, proteinG: 0 } }, failed);
    expect(unknown.getByText('Comidas sin calorías cargadas')).toBeTruthy();
    expect(unknown.getByLabelText('Proteína: 0 de 160 g')).toBeTruthy();
    expect(unknown.getByText('Parcial · Faltan datos: calorías (2 de 2 comidas)')).toBeTruthy(); unknown.unmount();
    const zero = nutrition({ calories: 0, proteinG: 0, mealCount: 2, missingMeals: { calories: 0, proteinG: 0 } }, failed);
    expect(zero.getByLabelText('Calorías consumidas: 0 de 2.600 kcal, 2.600 restantes')).toBeTruthy();
    expect(zero.queryByTestId('home-nutrition-partial')).toBeNull(); zero.unmount();
    // Its count wins over a day reading taken a moment earlier.
    expect(nutrition({ missingMeals: { calories: 1, proteinG: 0 } }, ready(day())).getByText('Parcial · Faltan datos: calorías (1 de 3 comidas)')).toBeTruthy();
  });
  it('a partial day keeps its known total, says what is missing and gives no macro share', () => {
    const view = nutrition({}, ready(day({ missing: { proteinG: 1, carbsG: 2 } })));
    expect(view.getByLabelText('Calorías consumidas: 1.840 de 2.600 kcal, 760 restantes')).toBeTruthy();
    expect(view.getByText('Parcial · Faltan datos: proteína (1 de 3 comidas), carbos (2 de 3)')).toBeTruthy();
    expect(within(view.getByTestId('home-calorie-split')).queryByText(/%/)).toBeNull();
  });
  it("a reading of another day, or of another number of meals, never explains today's total", () => {
    const other = nutrition({}, stale(day({ date: '2026-10-09', missing: { calories: 1 } })));
    expect(other.queryByTestId('home-nutrition-partial')).toBeNull();
    expect(within(other.getByTestId('home-calorie-split')).getAllByText('—')).toHaveLength(2); other.unmount();
    const count = nutrition({}, ready(day({ entries: 2, missing: { calories: 1 } })));
    expect(count.queryByTestId('home-nutrition-partial')).toBeNull();
    expect(within(count.getByTestId('home-calorie-split')).queryByText(/%/)).toBeNull(); // no share across two different days so far
  });
  it("yesterday's cached total says its macros are missing; kept readings are never dimmed", () => {
    const view = show({ home: stale(home({ date: '2026-10-09' })) });
    expect(view.getByTestId('home-macros-error')).toBeTruthy();
    expect(view.root.findAll(node => StyleSheet.flatten(node.props.style)?.opacity === 0.6)).toHaveLength(0);
  });
  it('cached macros say how old they are', () => {
    expect(nutrition({}, stale(day())).getByText('Carbos y grasas: sin actualizar · última lectura hace 2 h')).toBeTruthy();
  });
});

describe('Métricas and the week', () => {
  it('failed metrics offer a retry instead of looking empty; cached ones say their age; an empty list stays quiet', () => {
    const error = show({ today: failed });
    fireEvent.press(within(error.getByTestId('home-register-error')).getByRole('button', { name: 'Reintentar' }));
    expect(error.onRefresh).toHaveBeenCalledTimes(1); error.unmount();
    const cached = show({ today: stale(day()) });
    expect(cached.getByText('Sin actualizar · última lectura hace 2 h')).toBeTruthy(); cached.unmount();
    const empty = show();
    expect(empty.queryByTestId('home-register-error')).toBeNull();
    expect(empty.queryByText(/Sin actualizar/)).toBeNull();
  });
  it('every muscle group with its sets, most first; nothing without groups', () => {
    const view = show({ home: ready(home({ groups: { Espalda: 6, Pecho: 8, 'Sin grupo': 1, Bíceps: 0 } })) });
    expect(view.getByLabelText('Series por grupo muscular esta semana: Pecho 8, Espalda 6, Sin grupo 1')).toBeTruthy(); view.unmount();
    expect(show().queryByTestId('home-week-muscles')).toBeNull();
  });

  const LAST: MobileHomeMuscleLastDates = { since: '2026-08-17', groups: [{ group: 'espalda', lastDate: '2026-10-09' }, { group: 'pecho', lastDate: TODAY }, { group: 'tríceps', lastDate: TODAY }, { group: 'piernas', lastDate: '2026-10-06' }] };
  const recency = (view: ReturnType<typeof show>) => view.queryByTestId('home-week-recency');
  it('when each group was last trained: today, N days ago and no recent record are three different things', () => {
    const view = show({ home: ready(home({ muscleLastDates: LAST })) });
    expect(recency(view)?.props.children).toBe('Última vez · Hoy: Pecho, Tríceps · Ayer: Espalda · Hace 4 días: Piernas · Sin registro reciente: Hombros, Bíceps, Abdomen');
    expect(recency(view)?.props.accessibilityLabel).toMatch(/^Última vez de cada grupo muscular\. Hoy: Pecho, Tríceps\. Ayer: Espalda\./);
  });
  it('no date in the weeks read is said as such; cardio is only named with a date', () => {
    expect(muscleRecencyText({ since: '2026-08-17', groups: [] }, TODAY)).toBe('Última vez por grupo: sin registro reciente');
    expect(muscleRecencyText({ since: '2026-08-17', groups: [{ group: 'cardio', lastDate: TODAY }] }, TODAY)).toMatch(/Hoy: Cardio · Sin registro reciente: Pecho, /);
  });
  it('an older server, a failed week and the hidden module show nothing of it', () => {
    expect(recency(show())).toBeNull();
    const failedWeek = home({ muscleLastDates: LAST });
    failedWeek.training.week = { status: 'unavailable' };
    expect(recency(show({ home: ready(failedWeek) }))).toBeNull();
    expect(recency(show({ home: ready(home({ muscleLastDates: LAST })), preferences: { ...DEFAULT_HOME_PREFERENCES, hidden: ['week'] } }))).toBeNull();
  });
  it.each(['light', 'dark'] as const)('uses the muted text color, never an alarm, in %s; the same in Compacta and private mode', theme => {
    const view = show({ home: ready(home({ groups: { Pecho: 8 }, muscleLastDates: LAST })), preferences: { ...DEFAULT_HOME_PREFERENCES, density: 'compact', privateMode: true, privateCalories: true } }, theme);
    expect(StyleSheet.flatten(recency(view)?.props.style).color).toBe(StyleSheet.flatten(view.getByTestId('home-week-muscles').props.style).color);
    expect(recency(view)?.props.children).toMatch(/^Última vez · Hoy: Pecho/);
  });
});

describe('large text and both themes', () => {
  it('the week reserves the lines the groups need, and the note of a failed reading', () => {
    const many = Object.fromEntries(['Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps', 'Cuádriceps', 'Isquiotibiales', 'Glúteos', 'Gemelos', 'Abdominales'].map((name, index) => [name, 20 - index]));
    const height = (groups: Record<string, number>, fontScale = 1, failed = false) => trainingPageHeight({ failed, fontScale, groups, width: 353 });
    expect(height({})).toBe(192);
    expect(height(many)).toBeGreaterThanOrEqual(192);
    expect(height(many, 3)).toBeGreaterThan(height(many));
    expect(height({}, 1, true)).toBe(192 + 12 + 18);
    expect(trainingPageHeight({ failed: false, fontScale: 1, groups: {}, recency: 'x'.repeat(80), width: 353 })).toBe(192 + 12 + 2 * 18);
  });
  it.each(['light', 'dark'] as const)('nothing new is cut to a line in %s', theme => {
    mockFontScale = 3;
    const view = show({ home: ready(home({ activeSession: active, groups: { Pecho: 8, Espalda: 6 } })), today: ready(day({ missing: { calories: 1 } })) }, theme);
    for (const id of ['home-now', 'home-water', 'home-week-muscles', 'home-nutrition-partial']) {
      const block = view.getByTestId(id);
      expect(block.findAll(node => typeof node.props.numberOfLines === 'number' || node.props.allowFontScaling === false)).toHaveLength(0);
    }
    expect(StyleSheet.flatten(view.getByText('Volver a la sesión').props.style).color).toBe(theme === 'dark' ? '#F4F4F5' : '#18181B');
  });
});

describe('Inicio as the account chose it', () => {
  const choose = (preferences: Partial<HomePreferences>, overrides: Partial<HomeDashboardProps> = {}, theme?: ThemeMode) =>
    show({ ...overrides, preferences: { ...DEFAULT_HOME_PREFERENCES, ...preferences } }, theme);
  const BLOCKS = ['home-now', 'home-nutrition', 'home-week', 'home-register', 'home-progress'];
  const drawn = (view: ReturnType<typeof show>) => {
    const found: string[] = [];
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) { node.forEach(walk); return; }
      const { children, props } = (node ?? {}) as { children?: unknown; props?: { testID?: string } };
      if (props?.testID && BLOCKS.includes(props.testID)) found.push(props.testID);
      if (children) walk(children);
    };
    walk(view.toJSON());
    return found;
  };
  it('without a choice it is Inicio as it was; the chosen order and what is hidden are followed', () => {
    expect(drawn(show())).toEqual(BLOCKS);
    expect(drawn(choose({ order: ['progress', 'metrics', 'training', 'week', 'nutrition', 'supplements'], hidden: ['week'] }))).toEqual(['home-progress', 'home-register', 'home-now', 'home-nutrition']);
  });
  it('hiding Entrenamiento keeps a session in progress at the top, with or without «Ahora»', () => {
    const data = ready(home({ activeSession: active }));
    const view = choose({ hidden: ['training'] }, { home: data });
    expect(drawn(view)[0]).toBe('home-now');
    fireEvent.press(within(view.getByTestId('home-resume')).getByRole('button', { name: /^Volver a la sesión/u }));
    expect(view.onOpenSession).toHaveBeenCalledWith('act'); view.unmount();
    fireEvent.press(choose({ hidden: ['training'], nowRow: false }, { home: data }).getByTestId('home-active-resume'));
  });
  it('hidden and without a session it offers nothing; a session that could not be checked is said', () => {
    const view = choose({ hidden: ['training'] }, { home: ready(home({ sessions: [done('a', 'Push', '12', 55, 18)] })) });
    expect(view.queryByTestId('home-resume')).toBeNull();
    expect(view.queryByText(/Arrancar rutina|Entrenaste hoy/)).toBeNull(); view.unmount();
    const data = home(); data.training.activeSession = { status: 'unavailable' };
    const unknown = choose({ hidden: ['training'] }, { home: ready(data) });
    expect(within(unknown.getByTestId('home-resume')).getByText('Estado no disponible')).toBeTruthy(); unknown.unmount();
    expect(choose({ hidden: ['training'] }, { home: loading }).queryByTestId('home-resume')).toBeNull();
  });
  it('with everything hidden it says so and leads to its settings', () => {
    const view = choose({ hidden: HOME_MODULES });
    expect(drawn(view)).toEqual([]);
    fireEvent.press(within(view.getByTestId('home-empty')).getByRole('button', { name: 'Elegir módulos' }));
    expect(view.onNavigate).toHaveBeenCalledWith('home-settings'); view.unmount();
    // Suplementos alone, without any: nothing would be drawn, so it is said too.
    expect(choose({ hidden: HOME_MODULES.filter(module => module !== 'supplements') }).getByTestId('home-empty')).toBeTruthy();
  });
  it('its own metrics: order and hidden, never an archived one', () => {
    const today = day();
    (today.metrics as { data: { metrics: unknown[] } }).data.metrics = ['a', 'b', 'c', 'old'].map(id => ({ id, systemKey: null, label: id, unit: 'u', valueType: 'number', target: null, value: null, isActive: id !== 'old', updatedAt: null }));
    const view = choose({ metrics: { order: ['old', 'c', 'a', 'b'], hidden: ['a'] } }, { today: ready(today) });
    expect(view.getAllByTestId(/^home-register-metric-[a-z]+$/u).map(circle => circle.props.testID)).toEqual(['home-register-metric-c', 'home-register-metric-b']);
    expect(view.getByTestId('home-register-more')).toBeTruthy();
  });
  it('the estimated balance is off until chosen', () => {
    expect(show({ home: ready(home({ nutrition: { energyBalanceKcal: -300 } })) }).queryByTestId('home-balance')).toBeNull();
  });
  it.each([
    [{ energyBalanceKcal: -300 }, '↘ 300 kcal', 'Balance estimado: 300 kcal menos que tu gasto estimado del día'],
    [{ energyBalanceKcal: 250, missingMeals: { calories: 1, proteinG: 0 } }, '↗ 250 kcal · parcial', 'Balance estimado: 250 kcal más que tu gasto estimado del día, parcial'],
    [{ energyBalanceKcal: 0 }, '0 kcal', 'Balance estimado: 0 kcal, igual a tu gasto estimado del día'],
    [{ energyBalanceKcal: null }, '—', 'Balance estimado: sin datos suficientes'],
    [{ energyBalanceKcal: -2300, calories: 0, proteinG: 0, mealCount: 0, missingMeals: { calories: 0, proteinG: 0 } }, '—', 'Balance estimado: sin datos suficientes'],
    [{ energyBalanceKcal: -2300, calories: 0, mealCount: 2, missingMeals: { calories: 2, proteinG: 0 } }, '—', 'Balance estimado: sin datos suficientes'],
  ] as [Partial<Nutrition>, string, string][])('balance %j', (nutrition, text, label) => {
    const view = choose({ balance: true }, { home: ready(home({ nutrition })) }, 'dark');
    expect(view.getByLabelText(label)).toBeTruthy();
    expect(view.getByTestId('home-balance-value', { includeHiddenElements: true })).toHaveTextContent(text);
  });
});
