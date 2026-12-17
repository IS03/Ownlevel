import { act, fireEvent, render, within } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import type { MobileApiClient } from '@/api/client';
import { clearConfirmedReads } from '@/api/confirmed-read-cache';
import type { MobileApiReadResult } from '@/api/results';
import { createInsightsSnapshot, insightsPeriodSummary } from '../../../../src/lib/progress/insights-engine/read-model';
import type { InsightsSource } from '../../../../src/lib/progress/insights-engine/types';
import { PeriodScreen } from './period-screen';
import { insightsReturnHref, periodDetailHref } from './navigation';
import { periodExploration } from '../../../../src/lib/progress/insights-engine/week-exploration';

jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
const mockPush = jest.fn(), mockNavigate = jest.fn();
const mockFocus = new Set<() => void | (() => void)>();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate, back: jest.fn() }), useLocalSearchParams: () => mockParams,
  useFocusEffect: (callback: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(() => {
    mockFocus.add(callback); const cleanup = callback(); return () => { mockFocus.delete(callback); cleanup?.(); };
  }, [callback]) }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() }, triggerHaptic: jest.fn() }));
type ReadOptions = Parameters<MobileApiClient['read']>[0];
const mockRead = jest.fn<(options: ReadOptions) => Promise<MobileApiReadResult<unknown>>>();
const mockClient = { read: mockRead, request: jest.fn() } as unknown as MobileApiClient;
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));

const originalWindow = Dimensions.get('window');
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
const lost = { status: 'unavailable' as const, reason: 'network' as const, meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' as const } };
const id = (group: number, n: number) => `93670000-0000-4000-8${String(group).padStart(3, '0')}-${String(n).padStart(12, '0')}`;
function history(sessions: { date: string; routine: string; reps: number; post?: number; fatigue?: { value: number; late?: boolean } }[], meals: string[] = []): InsightsSource {
  const source: InsightsSource = { sessions: [], exercises: [], sets: [], feelings: [], metricDefinitions: [], metricValues: [], meals: [] };
  sessions.forEach((row, n) => {
    (source.sessions as InsightsSource['sessions'][number][]).push({ id: id(2, n), date: row.date, routineId: row.routine, routineName: row.routine, name: null, status: 'completed',
      startedAt: `${row.date}T18:00:00-03:00`, endedAt: `${row.date}T19:00:00-03:00`, performanceLevel: null, painLevel: null, legacyEnergyLevel: null });
    (source.exercises as InsightsSource['exercises'][number][]).push({ id: id(3, n), sessionId: id(2, n), exerciseId: id(1, 1), name: 'Press', implement: 'barra', weightMode: 'Peso total', isCompleted: true, configuration: 'recorded:a' });
    (source.sets as InsightsSource['sets'][number][]).push({ id: id(4, n), sessionExerciseId: id(3, n), actualReps: row.reps, actualLoad: 60, isCompleted: true, completedAt: null });
    const fact = (value: number, at: string) => ({ value, instrumentVersion: 'energy-fatigue/1', declaredMoment: 'post', declaredAt: null, capturedAt: at, source: 'mobile' });
    const facts = { ...(row.post ? { energyPost: fact(row.post, `${row.date}T19:05:00-03:00`) } : {}),
      ...(row.fatigue ? { fatiguePost: fact(row.fatigue.value, row.fatigue.late ? `${row.date}T23:30:00-03:00` : `${row.date}T19:05:00-03:00`) } : {}) };
    if (Object.keys(facts).length) (source.feelings as InsightsSource['feelings'][number][]).push({ sessionId: id(2, n), revision: 1, facts });
  });
  meals.forEach((date, n) => (source.meals as InsightsSource['meals'][number][]).push({ id: id(5, n), date, consumedAt: null, consumedAtSource: null, rawInput: null, entryKind: 'meal', sourceType: 'manual', importRunId: null, calories: 2000, proteinG: 120, carbsG: 200, fatG: 60 }));
  return source;
}
const serve = (source: InsightsSource, weights: { date: string; value: number }[] = [], readToday = '2026-11-06') => async (options: ReadOptions) => {
  const body = { ...insightsPeriodSummary(createInsightsSnapshot(source, { today: '2026-11-06', revision: 'r1', method: 2 }), weights), view: 'period-at', asOf: '2026-11-06', today: readToday };
  const parsed = options.parse(JSON.parse(JSON.stringify(body)));
  if (parsed === undefined) throw Error(`Contract rejected ${options.path}`);
  return { status: 'ok' as const, data: parsed, meta };
};
const open = async (options: { width?: number; fontScale?: number } = {}) => {
  const { width = 390, fontScale = 1 } = options;
  Dimensions.set({ window: { ...originalWindow, width, fontScale } });
  const view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><OwnlevelThemeProvider initialMode="light"><PeriodScreen /></OwnlevelThemeProvider></SafeAreaProvider>);
  await act(async () => { for (let i = 0; i < 3; i++) await new Promise(resolve => setTimeout(resolve, 0)); });
  return view;
};
const weights = ['2026-08-03', '2026-08-05', '2026-08-07', '2026-08-10', '2026-08-12', '2026-08-14'].map((date, n) => ({ date, value: n < 3 ? 80 : 79.5 }));
beforeEach(() => { mockParams = {}; mockFocus.clear(); mockPush.mockClear(); mockNavigate.mockClear(); mockRead.mockReset(); clearConfirmedReads(mockClient); });
afterEach(() => Dimensions.set({ window: originalWindow }));

describe('#367 fase 4: resumen de los últimos tres meses', () => {
  it('reads the pinned period once and renders editorial sections with the exact range and supplied facts', async () => {
    mockRead.mockImplementation(serve(history([{ date: '2026-08-03', routine: 'A', reps: 8, post: 4 }, { date: '2026-08-20', routine: 'A', reps: 9 }, { date: '2026-09-15', routine: 'B', reps: 9, post: 2 }], ['2026-08-03', '2026-08-04']), weights));
    const view = await open();
    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(String(mockRead.mock.calls[0]![0].path)).toContain('view=period');
    expect(view.getByTestId('period-range')).toHaveTextContent('01/08/2026 – 31/10/2026');
    expect(view.getByText('Agosto, septiembre y octubre. El mes en curso no entra.')).toBeTruthy();
    const overview = within(view.getByTestId('period-overview'));
    expect(overview.getByText('3 sesiones')).toBeTruthy();
    expect(overview.getByText('En 3 días de entrenamiento')).toBeTruthy();
    expect(overview.getByText('2 de 92 días')).toBeTruthy();
    expect(view.getByTestId('period-training')).toBeTruthy();
    expect(view.getByTestId('period-nutrition')).toBeTruthy();
    expect(view.getByTestId('period-weight')).toBeTruthy();
    expect(view.getByTestId('period-feelings')).toBeTruthy();
    const training = within(view.getByTestId('period-training'));
    expect(training.getByText('Comparación completa')).toBeTruthy();
    expect(training.getByText('Con contexto parcial')).toBeTruthy();
    expect(training.getByTestId('period-training-strict')).toBeTruthy();
    expect(training.getByTestId('period-training-partial')).toBeTruthy();
    expect(training.getByTestId('period-distribution-strict', { includeHiddenElements: true })).toBeTruthy();
    expect(training.getByText('Sin comparaciones con contexto parcial')).toBeTruthy();
    expect(training.getByText('Rutinas y fechas')).toBeTruthy();
    expect(within(view.getByTestId('period-feelings')).getByText('2 de 3 sesiones con respuesta válida')).toBeTruthy();
    expect(within(view.getByTestId('period-nutrition-medians')).getAllByText('2 de 2 días con dato en todas las comidas')).toHaveLength(4);
    expect(within(view.getByTestId('period-weight')).getByText('Semanas y pesajes')).toBeTruthy();
    expect(view.getByTestId('period-weight-chart')).toBeTruthy();
    expect(view.queryByText(/explica|porque|por eso|causa|relación entre/i)).toBeNull();
    const methods = view.getByRole('button', { name: 'Cómo se armó el informe' });
    expect(methods.props.accessibilityState).toEqual({ expanded: false });
    fireEvent.press(methods);
    expect(view.getByText(/El informe describe tres meses civiles completos/)).toBeTruthy();
    expect(view.getByRole('button', { name: 'Cómo se armó el informe' }).props.accessibilityState).toEqual({ expanded: true });
    expect(mockRead).toHaveBeenCalledTimes(1);
  });

  it('writes energy and fatigue apart, each with its real coverage, and never takes a late answer for a missing one (#416)', async () => {
    // Energy: answered at the finish twice, missing once. Fatigue: once at the finish, once 4 h 30 min after the end, once missing.
    mockRead.mockImplementation(serve(history([{ date: '2026-08-03', routine: 'A', reps: 8, post: 4, fatigue: { value: 2 } }, { date: '2026-08-10', routine: 'A', reps: 8, post: 3, fatigue: { value: 3, late: true } },
      { date: '2026-08-17', routine: 'A', reps: 8 }])));
    const view = await open();
    expect(within(view.getByTestId('period-feeling-energy')).getByText('2 de 3 sesiones con respuesta válida')).toBeTruthy();
    expect(within(view.getByTestId('period-feeling-energy')).getByText('Alta · 1')).toBeTruthy();
    expect(within(view.getByTestId('period-feeling-fatigue')).getByText('1 de 3 sesiones con respuesta válida')).toBeTruthy();
    const fatigue = within(view.getByTestId('period-feeling-fatigue'));
    const coverage = fatigue.getByRole('button', { name: 'Cobertura de Fatiga' });
    expect(coverage.props.accessibilityState).toEqual({ expanded: false });
    fireEvent.press(coverage);
    expect(fatigue.getByText('Respondidas más tarde · 1 sesión')).toBeTruthy();
    expect(view.queryByText(/Respondiste cómo terminaste/)).toBeNull();
  });

  it('opens each detail and comes back to the summary from Cuerpo', async () => {
    mockRead.mockImplementation(serve(history([{ date: '2026-08-03', routine: 'A', reps: 8 }]), weights));
    const view = await open();
    fireEvent.press(view.getByRole('button', { name: 'Ver tu peso en Cuerpo, en los mismos tres meses' }));
    const href = mockPush.mock.calls.at(-1)![0] as { pathname: string; params: Record<string, string> };
    expect(href).toMatchObject({ pathname: '/(tabs)/progress/trends/body', params: { from: '2026-08-01', to: '2026-10-31', insightsReturn: '1', insightsSummary: '1', insightsAsOf: '2026-11-06' } });
    expect(insightsReturnHref(href.params)).toEqual({ pathname: '/(tabs)/train/insights/period', params: { asOf: '2026-11-06' } });
    fireEvent.press(view.getByRole('button', { name: 'Ver energía y fatiga de los mismos tres meses' }));
    expect(mockPush).toHaveBeenLastCalledWith(periodDetailHref('feelings', '2026-11-06', 'r1'));
    fireEvent.press(view.getByRole('button', { name: 'Ver los días con alimentación registrada de los mismos tres meses' }));
    expect(mockPush).toHaveBeenLastCalledWith(periodDetailHref('nutrition', '2026-11-06', 'r1'));
    fireEvent.press(view.getByRole('button', { name: 'Ver Cómo terminaste, en todo tu historial' }));
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/train/insights/feelings');
    fireEvent.press(view.getByRole('button', { name: 'Ver los días en Comparaciones' }));
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/train/insights');
  });

  it('says alternating routines alternated, and when no week has enough weigh-ins', async () => {
    mockRead.mockImplementation(serve(history([{ date: '2026-08-03', routine: 'A', reps: 8 }, { date: '2026-08-05', routine: 'B', reps: 8 }, { date: '2026-08-07', routine: 'A', reps: 8 }]), [{ date: '2026-08-04', value: 80 }]));
    const view = await open();
    const routines = within(view.getByTestId('period-training')).getByRole('button', { name: 'Rutinas y fechas' });
    expect(routines.props.accessibilityState).toEqual({ expanded: false });
    fireEvent.press(routines);
    expect(view.getByText('Las rutinas se alternaron: no hay un orden de una a otra.')).toBeTruthy();
    expect(within(view.getByTestId('period-training')).getAllByText('A · 2 sesiones')).toHaveLength(2);
    expect(within(view.getByTestId('period-training')).getAllByText('B · 1 sesión')).toHaveLength(2);
    expect(view.getByText('03/08/2026 – 07/08/2026')).toBeTruthy();
    expect(view.getByTestId('period-weight-insufficient')).toBeTruthy();
  });

  it('keeps real weekly gaps and compares only consecutive weeks', async () => {
    mockRead.mockImplementation(serve(history([{ date: '2026-08-03', routine: 'A', reps: 8 }]), [
      { date: '2026-08-03', value: 80 }, { date: '2026-08-05', value: 80 }, { date: '2026-08-07', value: 80 },
      { date: '2026-08-24', value: 78 }, { date: '2026-08-26', value: 78 }, { date: '2026-08-28', value: 78 },
    ]));
    const view = await open();
    expect(view.getByTestId('period-weight-chart-2026-08-10-gap')).toBeTruthy();
    expect(view.queryByTestId('period-weight-chart-line-2026-08-24')).toBeNull();
    const weight = within(view.getByTestId('period-weight'));
    fireEvent.press(weight.getByRole('button', { name: 'Semanas y pesajes' }));
    expect(weight.getByText('80 kg')).toBeTruthy();
    expect(weight.getByText('78 kg')).toBeTruthy();
    expect(weight.getAllByText('Sin pesajes').length).toBeGreaterThanOrEqual(2);
    expect(weight.queryByText(/−2 kg|2 kg menos/i)).toBeNull();
  });

  it('retains all editorial labels at a narrow viewport', async () => {
    mockRead.mockImplementation(serve(history([{ date: '2026-08-03', routine: 'A', reps: 8 }]), weights));
    const view = await open({ width: 320 });
    const rows = view.getByTestId('period-overview').children.filter(row => typeof row !== 'string');
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(StyleSheet.flatten(row.props.style)?.flexDirection).not.toBe('row');
    for (const id of ['period-overview', 'period-training', 'period-nutrition', 'period-weight', 'period-feelings']) {
      expect(view.getByTestId(id)).toBeTruthy();
    }
    expect(view.getByTestId('period-range')).toHaveTextContent('01/08/2026 – 31/10/2026');
  });

  it('tells an empty period from a failed read', async () => {
    mockRead.mockImplementation(serve(history([])));
    const empty = await open();
    expect(empty.getByTestId('period-empty')).toBeTruthy();
    fireEvent.press(empty.getByRole('button', { name: 'Ver los días con alimentación registrada de los mismos tres meses' }));
    expect(mockPush).toHaveBeenLastCalledWith(periodDetailHref('nutrition', '2026-11-06', 'r1'));
    expect(empty.getByRole('button', { name: 'Ver Cómo terminaste, en todo tu historial' })).toBeTruthy();
    mockRead.mockResolvedValue(lost);
    await act(async () => { for (const callback of [...mockFocus]) callback(); });
    expect(empty.getByText('No pudimos actualizar. Mostramos la última lectura.')).toBeTruthy();
    empty.unmount(); clearConfirmedReads(mockClient);
    mockRead.mockResolvedValue(lost);
    const failed = await open();
    expect(failed.getByText('Uy, no pudimos leer tus datos')).toBeTruthy();
    expect(failed.queryByTestId('period-empty')).toBeNull();
  });

  it('pins the first response when returning across month/year and never silently replaces an invalid scope', async () => {
    const source = history([{ date: '2026-08-03', routine: 'A', reps: 8 }]);
    mockRead.mockImplementation(serve(source)); const view = await open();
    expect(mockRead.mock.calls[0]![0].path).not.toContain('asOf=');
    mockRead.mockImplementation(serve(source, [], '2027-01-02'));
    await act(async () => { for (const callback of [...mockFocus]) callback(); });
    expect(mockRead).toHaveBeenCalledTimes(2); expect(mockRead.mock.calls[1]![0].path).toContain('asOf=2026-11-06');
    expect(view.getByTestId('period-range')).toHaveTextContent('01/08/2026 – 31/10/2026');
    expect(view.getByText('Conservamos el período que abriste el 06/11/2026.')).toBeTruthy();
    view.unmount(); mockRead.mockClear(); mockParams = { asOf: '2026-02-30' };
    const invalid = await open(); expect(invalid.getByText('No pudimos identificar el período')).toBeTruthy(); expect(mockRead).not.toHaveBeenCalled();
  });
});

it('keeps Progreso as origin through summary, domain details and weeks without changing the pinned read', async () => {
  mockParams = {asOf: '2026-11-06', fromProgress: '1'};
  mockRead.mockImplementation(serve(history([{date: '2026-08-03', routine: 'A', reps: 8}]), weights));
  const view = await open();
  expect(mockRead).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getByRole('button', {name: 'Ver tu peso en Cuerpo, en los mismos tres meses'}));
  const body = mockPush.mock.calls.at(-1)![0] as {params: Record<string, string>};
  expect(insightsReturnHref(body.params)).toEqual({pathname: '/(tabs)/train/insights/period', params: {asOf: '2026-11-06', fromProgress: '1'}});
  fireEvent.press(view.getByRole('button', {name: 'Recorrer semanas y días de estos mismos tres meses'}));
  expect(mockPush).toHaveBeenLastCalledWith({pathname: '/(tabs)/train/insights/weeks', params: {asOf: '2026-11-06', revision: 'r1', fromProgress: '1'}});
  fireEvent.press(view.getByRole('button', {name: 'Volver a Progreso'}));
  expect(mockNavigate).toHaveBeenLastCalledWith('/(tabs)/progress');
  expect(mockRead).toHaveBeenCalledTimes(1);
});

describe('#714 T2: comparative reports load independently on demand', () => {
  const source = history([
    { date: '2026-05-04', routine: 'A', reps: 8 },
    { date: '2026-06-04', routine: 'A', reps: 9 },
    { date: '2026-07-04', routine: 'B', reps: 10 },
    { date: '2026-08-04', routine: 'A', reps: 8 },
    { date: '2026-09-04', routine: 'A', reps: 9 },
    { date: '2026-10-04', routine: 'B', reps: 10 },
  ], ['2026-05-04', '2026-06-04', '2026-07-04', '2026-08-04', '2026-09-04', '2026-10-04']);
  const pinned = (asOf: string, revision = 'r1') => ({
    ...insightsPeriodSummary(createInsightsSnapshot(source, { today: asOf, revision, method: 2 }), weights),
    view: 'period-at', asOf, today: '2026-11-06',
  });
  const exploration = (asOf: string, revision = 'r1') => periodExploration(source, weights, '2026-11-06', asOf, revision, 2);
  const query = (options: ReadOptions) => new URL(`http://fixture${options.path}`).searchParams;
  const reply = (options: ReadOptions, raw: unknown) => {
    const data = options.parse(JSON.parse(JSON.stringify(raw)));
    if (data === undefined) throw Error(`Contract rejected ${options.path}`);
    return { status: 'ok' as const, data, meta };
  };

  it('reads the monthly and previous-quarter reports only when opened, then reuses each cached result', async () => {
    mockRead.mockImplementation(async options => {
      const params = query(options), view = params.get('view'), asOf = params.get('asOf');
      if (view === 'period-explore' && asOf) return reply(options, exploration(asOf));
      if (view === 'period-at' && asOf) return reply(options, pinned(asOf));
      return reply(options, pinned('2026-11-06'));
    });
    const view = await open();
    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(query(mockRead.mock.calls[0]![0]).get('view')).toBe('period-at');

    const monthly = view.getByRole('button', { name: 'Mes a mes' });
    fireEvent.press(monthly);
    await view.findByTestId('period-monthly-comparison');
    expect(mockRead).toHaveBeenCalledTimes(2);
    expect(query(mockRead.mock.calls[1]![0]).get('view')).toBe('period-explore');
    expect(query(mockRead.mock.calls[1]![0]).get('asOf')).toBe('2026-11-06');
    fireEvent.press(monthly);
    fireEvent.press(monthly);
    await view.findByTestId('period-monthly-comparison');
    expect(mockRead).toHaveBeenCalledTimes(2);
    expect(within(view.getByTestId('period-monthly-comparison')).getByText('agosto')).toBeTruthy();
    expect(within(view.getByTestId('period-monthly-comparison')).getByText('septiembre')).toBeTruthy();
    expect(within(view.getByTestId('period-monthly-comparison')).getByText('octubre')).toBeTruthy();

    fireEvent.press(view.getByRole('button', { name: 'Trimestre anterior' }));
    await view.findByTestId('period-previous-comparison');
    expect(mockRead).toHaveBeenCalledTimes(3);
    expect(query(mockRead.mock.calls[2]![0]).get('view')).toBe('period-at');
    expect(query(mockRead.mock.calls[2]![0]).get('asOf')).toBe('2026-08-01');
  });

  it('keeps comparison failures independent and retries only the failed period', async () => {
    let failMonthly = true;
    mockRead.mockImplementation(async options => {
      const params = query(options), view = params.get('view'), asOf = params.get('asOf');
      if (view === 'period-explore' && failMonthly) return lost;
      if (view === 'period-explore' && asOf) return reply(options, exploration(asOf));
      if (view === 'period-at' && asOf) return reply(options, pinned(asOf));
      return reply(options, pinned('2026-11-06'));
    });
    const view = await open();
    fireEvent.press(view.getByRole('button', { name: 'Mes a mes' }));
    await view.findByText('No pudimos cargar mes a mes.');
    fireEvent.press(view.getByRole('button', { name: 'Trimestre anterior' }));
    await view.findByTestId('period-previous-comparison');
    expect(mockRead).toHaveBeenCalledTimes(3);
    expect(query(mockRead.mock.calls[2]![0]).get('asOf')).toBe('2026-08-01');

    failMonthly = false;
    fireEvent.press(within(view.getByTestId('period-monthly-error')).getByRole('button', { name: 'Reintentar' }));
    await view.findByTestId('period-monthly-comparison');
    expect(mockRead).toHaveBeenCalledTimes(4);
    expect(query(mockRead.mock.calls[3]![0]).get('view')).toBe('period-explore');
    expect(query(mockRead.mock.calls[3]![0]).get('asOf')).toBe('2026-11-06');
    expect(view.getByTestId('period-previous-comparison')).toBeTruthy();
  });

  it('retries the previous quarter independently after the monthly report is already available', async () => {
    let failPrevious = true;
    mockRead.mockImplementation(async options => {
      const params = query(options), view = params.get('view'), asOf = params.get('asOf');
      if (view === 'period-at' && asOf === '2026-08-01' && failPrevious) return lost;
      if (view === 'period-explore' && asOf) return reply(options, exploration(asOf));
      if (view === 'period-at' && asOf) return reply(options, pinned(asOf));
      return reply(options, pinned('2026-11-06'));
    });
    const view = await open();
    fireEvent.press(view.getByRole('button', { name: 'Mes a mes' }));
    await view.findByTestId('period-monthly-comparison');
    fireEvent.press(view.getByRole('button', { name: 'Trimestre anterior' }));
    await view.findByText('No pudimos cargar el trimestre anterior.');
    expect(view.getByTestId('period-monthly-comparison')).toBeTruthy();
    expect(mockRead).toHaveBeenCalledTimes(3);

    failPrevious = false;
    fireEvent.press(within(view.getByTestId('period-previous-error')).getByRole('button', { name: 'Reintentar' }));
    await view.findByTestId('period-previous-comparison');
    expect(mockRead).toHaveBeenCalledTimes(4);
    expect(query(mockRead.mock.calls[3]![0]).get('view')).toBe('period-at');
    expect(query(mockRead.mock.calls[3]![0]).get('asOf')).toBe('2026-08-01');
    expect(view.getByTestId('period-monthly-comparison')).toBeTruthy();
  });

  it('blocks side-by-side results when an extra read has a different source revision', async () => {
    mockRead.mockImplementation(async options => {
      const params = query(options), view = params.get('view'), asOf = params.get('asOf');
      if (view === 'period-explore' && asOf) return reply(options, exploration(asOf, 'r2'));
      if (view === 'period-at' && asOf) return reply(options, pinned(asOf));
      return reply(options, pinned('2026-11-06'));
    });
    const view = await open();
    fireEvent.press(view.getByRole('button', { name: 'Mes a mes' }));
    await view.findByText('Los registros cambiaron. Actualizá el informe para comparar la misma revisión.');
    expect(view.queryByTestId('period-monthly-comparison')).toBeNull();
    expect(mockRead).toHaveBeenCalledTimes(2);
  });
});
