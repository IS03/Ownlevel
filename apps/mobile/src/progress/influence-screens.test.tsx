import { act, fireEvent, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import { parseProgressInfluence, type InfluenceDefinition, type InfluenceReading, type ProgressInfluence, type ProgressInfluenceSuggested } from '@/api/progress-influence';
import type { MobileApiClient } from '@/api/client';
import { InfluenceScreen } from './influence-screen';
import { InfluenceAnswerScreen } from './influence-answer-screen';
import { InfluenceBuildScreen } from './influence-build-screen';
import { ProgressRangeProvider, useProgressRange } from './progress-range-context';
import { initialProgressRange, progressRequest, type ProgressRangeState } from './progress-range';
import { INFLUENCE_TEMPLATES } from './influence-catalog';
import { clearConfirmedReads } from '@/api/confirmed-read-cache';

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
const mockRead = jest.fn<(...args: unknown[]) => Promise<unknown>>(), mockSuggested = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockCreate = jest.fn<(...args: unknown[]) => Promise<unknown>>();
let mockIntent = 0;
let mockMetricPresentations: unknown[] = [];
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: () => undefined, useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), triggerHaptic: jest.fn(), haptics: { selection: jest.fn() } }));
const mockClient = {};
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));
jest.mock('@/api/progress-influence', () => ({ ...jest.requireActual<object>('@/api/progress-influence'),
  fetchProgressInfluence: (...args: unknown[]) => mockRead(...args), fetchProgressInfluenceSuggested: (...args: unknown[]) => mockSuggested(...args) }));
jest.mock('@/api/progress-views', () => ({ ...jest.requireActual<object>('@/api/progress-views'),
  createProgressView: (...args: unknown[]) => mockCreate(...args), viewIntentKey: () => `influence-key-${++mockIntent}` }));
jest.mock('@/api/progress', () => ({ ...jest.requireActual<object>('@/api/progress'),
  fetchProgressMetrics: async () => ({ status: 'ok', meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' }, data: { definitions: [] } }) }));
jest.mock('@/metrics/presentation-provider', () => ({ useMetricPresentations: () => mockMetricPresentations }));

const TODAY = '2026-10-15';
const period = { preset: 'custom' as const, start: '2026-10-01', end: TODAY, days: 15, previousStart: '2026-09-01', previousEnd: '2026-09-15', bucket: 'day' as const, includesToday: true };
const definition: InfluenceDefinition = { split: 'nutrition.carbs', cut: 'median', lag: 0, outcome: 'training.sets' };
const ds = (month: string, start: number) => Array.from({ length: 7 }, (_, i) => `2026-${month}-${String(start + i).padStart(2, '0')}`);
const reading = (): InfluenceReading => ({ definition, measure: { split: { key: definition.split, label: 'Carbohidratos', unit: 'g', valueType: 'decimal' }, outcome: { key: definition.outcome, label: 'Series', unit: 'series', valueType: 'integer' } },
  current: { status: 'ok', pairs: 14, cut: 300, high: { days: ds('10', 8), average: 26 }, low: { days: ds('10', 1), average: 21 }, difference: 5, differencePercent: 5 / 21 * 100, evidence: 'moderate' }, reference: null });
const trainingKcalReading = (): ProgressInfluenceSuggested['questions'][number] => ({
  ...reading(),
  key: 'training_kcal',
  definition: { split: 'day.training', cut: 'yes', lag: 0, outcome: 'nutrition.kcal' },
  measure: {
    split: { key: 'day.training', label: 'Día de entrenamiento', unit: null, valueType: 'boolean' },
    outcome: { key: 'nutrition.kcal', label: 'Calorías', unit: 'kcal', valueType: 'integer' },
  },
  current: { status: 'ok', pairs: 14, cut: null, high: { days: ds('10', 8), average: 0 }, low: { days: ds('10', 1), average: 0 }, difference: 0, differencePercent: 0, evidence: 'low' },
});
const insufficient = (): InfluenceReading => ({ ...reading(), current: { status: 'insufficient', pairs: 6, needed: 14, perGroupNeeded: 5, missing: 'outcome', cut: 300, low: { days: ds('10', 1).slice(0, 3) }, high: { days: ds('10', 8).slice(0, 3) } } });
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const }, ok = (data: unknown) => ({ status: 'ok', data, meta });
const flush = () => act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
const wrap = (Screen: typeof InfluenceScreen, state?: ProgressRangeState) => render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
  <OwnlevelThemeProvider initialMode="light"><ProgressRangeProvider initialToday={TODAY} initialState={state}><Screen /></ProgressRangeProvider></OwnlevelThemeProvider></SafeAreaProvider>);
beforeEach(() => { clearConfirmedReads(mockClient as never);
  jest.clearAllMocks(); mockIntent = 0; mockMetricPresentations = []; mockParams = { ...definition, lag: '0' };
  mockRead.mockResolvedValue(ok({ today: TODAY, period, ...reading() }));
  mockSuggested.mockResolvedValue(ok({ today: TODAY, period, questions: [{ key: 'carbs_sets', ...reading() }, { key: 'steps_sleep', ...insufficient() }] }));
});

describe('Qué influye', () => {
  it.each(['ok', 'insufficient'])('pins from T2 (%s) with the compact definition, a suggested name and one idempotency key per intent', async status => {
    mockRead.mockResolvedValue(ok({ today: TODAY, period, ...(status === 'ok' ? reading() : insufficient()) }));
    mockCreate.mockResolvedValueOnce({ status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } }).mockResolvedValueOnce(ok({}));
    const view = wrap(InfluenceAnswerScreen); await flush();
    fireEvent.press(view.getByTestId('influence-pin')); await flush();
    const name = view.getByTestId('pin-view-name').props.value as string;
    expect(name.length).toBeLessThanOrEqual(60); expect(name).toContain('¿Los días');
    fireEvent.press(view.getByTestId('pin-view-confirm')); await flush();
    const input = mockCreate.mock.calls[0][1];
    expect(input).toEqual({ name, definition: { kind: 'influence', measure: 'training.sets', split: 'nutrition.carbs', cut: 'median', lag: 0 }, idempotencyKey: 'influence-key-1' });
    expect(view.getByText('No pudimos fijarla. Probá de nuevo.')).toBeTruthy();
    fireEvent.press(view.getByTestId('pin-view-confirm')); await flush();
    expect(mockCreate.mock.calls[1][1]).toEqual(input);
    expect(view.getByTestId('influence-pinned')).toBeTruthy(); expect(view.queryByTestId('influence-pin')).toBeNull();
  });
  it('groups available, insufficient and unevaluated questions and keeps navigation', async () => {
    const view = wrap(InfluenceScreen); await flush();
    expect(view.getByText(INFLUENCE_TEMPLATES.find(item => item.id === 'carbs_sets')!.title)).toBeTruthy();
    expect(view.getByTestId('influence-period')).toHaveTextContent(/01\/10\/2026 – 15\/10\/2026/);
    expect(view.getByText('Comparación disponible')).toBeTruthy();
    expect(view.getByText('Datos insuficientes')).toBeTruthy();
    expect(view.getByTestId('influence-question-sleep_sets')).toBeTruthy();
    expect(view.getByTestId('influence-question-training_water')).toBeTruthy();
    expect(view.getByText('Alimentación')).toBeTruthy(); expect(view.getByText('Descanso')).toBeTruthy();
    expect(view.getByText('Entrenamiento')).toBeTruthy(); expect(view.getByText('Cuerpo')).toBeTruthy();
    expect(view.getByText('Hábitos y métricas')).toBeTruthy();
    expect(mockSuggested).toHaveBeenCalledTimes(1); expect(mockRead).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId('influence-question-carbs_sets'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/progress/influence/answer', params: { ...definition, lag: '0', key: 'carbs_sets' } });
    fireEvent.press(view.getByTestId('influence-build')); expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/progress/influence/build');
  });
  it('shows a confirmed zero-result highlight from the shared suggested batch and opens its original answer without an eager detail read', async () => {
    const suggested = trainingKcalReading();
    mockSuggested.mockResolvedValue(ok({ today: TODAY, period, questions: [suggested] }));
    const view = wrap(InfluenceScreen); await flush();

    expect(mockSuggested).toHaveBeenCalledTimes(1);
    expect(mockRead).not.toHaveBeenCalled();
    expect(view.getByTestId('influence-highlights')).toBeTruthy();
    expect(view.getByText('Lo que muestran tus registros')).toBeTruthy();
    expect(view.getByTestId('influence-highlight-training_kcal')).toBeTruthy();
    expect(view.getByText('Con entrenamiento')).toBeTruthy();
    expect(view.getByText('Sin entrenamiento')).toBeTruthy();
    expect(view.getAllByText('Media 0 kcal')).toHaveLength(2);
    expect(view.getByText('Diferencia del primer grupo · 0 kcal de diferencia')).toBeTruthy();
    expect(view.getByText('14 de 14 fechas con ambos datos')).toBeTruthy();
    expect(view.getByText(/Fechas con seguimiento cerrado · 01\/10\/2026 – 14\/10\/2026/)).toBeTruthy();

    fireEvent.press(view.getByTestId('influence-highlight-training_kcal'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/progress/influence/answer', params: {
      split: 'day.training', cut: 'yes', lag: '0', outcome: 'nutrition.kcal', key: 'training_kcal',
    } });
    expect(mockRead).not.toHaveBeenCalled();
    mockParams = (mockPush.mock.calls.at(-1)![0] as { params: Record<string, string> }).params;
    mockRead.mockResolvedValueOnce(ok({ today: TODAY, period, ...suggested }));
    const answer = wrap(InfluenceAnswerScreen); await flush();
    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(mockRead.mock.calls[0]?.[2]).toEqual(suggested.definition);
    expect(answer.getByText('Los días que entrenaste comiste en promedio 0 kcal. Los días sin entrenar, 0 kcal.')).toBeTruthy();
  });
  it('preserves the five suggested keys and opens a prepared question through the existing manual answer read', async () => {
    expect(INFLUENCE_TEMPLATES.filter(row => row.suggested).map(row => row.suggested)).toEqual([
      'sleep_sets', 'carbs_sets', 'training_kcal', 'steps_sleep', 'training_water',
    ]);
    const view = wrap(InfluenceScreen); await flush();
    expect(view.queryByTestId('influence-template-training-protein')).toBeNull();
    fireEvent.press(view.getAllByLabelText('Preguntas preparadas')[1]!); await flush();
    fireEvent.press(view.getByTestId('influence-template-training-protein'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/progress/influence/answer', params: {
      split: 'day.training', cut: 'yes', lag: '0', outcome: 'nutrition.protein', template: 'training-protein',
    } });
    expect(mockSuggested).toHaveBeenCalledTimes(1);
    expect(mockRead).not.toHaveBeenCalled();
    mockParams = (mockPush.mock.calls.at(-1)![0] as { params: Record<string, string> }).params;
    const prepared = reading();
    prepared.definition = { split: 'day.training', cut: 'yes', lag: 0, outcome: 'nutrition.protein' };
    prepared.measure = {
      split: { key: 'day.training', label: 'Día de entrenamiento', unit: null, valueType: 'boolean' },
      outcome: { key: 'nutrition.protein', label: 'Proteína', unit: 'g', valueType: 'decimal' },
    };
    if (prepared.current.status === 'ok') prepared.current.cut = null;
    mockRead.mockResolvedValueOnce(ok({ today: TODAY, period, ...prepared }));
    const answer = wrap(InfluenceAnswerScreen); await flush();
    expect(answer.getByText('Comparación descriptiva')).toBeTruthy();
    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(mockRead.mock.calls[0]?.[2]).toEqual(prepared.definition);
  });
  it('opens metric settings for a confirmed inactive system metric without opening the answer', async () => {
    mockMetricPresentations = [{ id: '00000000-0000-4000-8000-000000000003', systemKey: 'water', isActive: false }];
    const view = wrap(InfluenceScreen); await flush();
    expect(view.getByTestId('influence-question-training_water')).toHaveTextContent(/Requiere activar Agua/);
    fireEvent.press(view.getByTestId('influence-question-training_water'));
    expect(mockPush).toHaveBeenLastCalledWith('/settings/metrics');
    expect(mockRead).not.toHaveBeenCalled();
    expect(mockSuggested).toHaveBeenCalledTimes(1);
  });
  it('sends performance against «lo tuyo» to Cómo llegaste instead of calculating it again', async () => {
    const view = wrap(InfluenceScreen); await flush();
    fireEvent.press(view.getByTestId('influence-performance'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/progress/insights', params: { fromProgress: '1', view: 'relation' } });
    expect(view.queryByText(/cambia|cambian/)).toBeNull();
  });
  it('a read error is unavailable, not the empty state', async () => {
    mockSuggested.mockResolvedValue({ status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } });
    const view = wrap(InfluenceScreen); await flush();
    expect(view.getByText('No pudimos cargar las sugerencias.')).toBeTruthy(); expect(view.getByText('Reintentar')).toBeTruthy();
    expect(view.queryByTestId('influence-highlights')).toBeNull();
    expect(view.queryByTestId('influence-highlight-training_kcal')).toBeNull();
    expect(view.getByTestId('influence-question-training_kcal')).toBeTruthy();
    expect(view.getByTestId('influence-build')).toBeTruthy();
    expect(view.queryByText('Todavía no hay preguntas para tus datos. Podés armar la tuya.')).toBeNull();
  });
  it.each([
    ['401', { status: 'unauthorized', meta: { ...meta, httpStatus: 401, outcome: 'unauthorized' } }, 'Necesitás iniciar sesión de nuevo'],
    ['403', { status: 'unavailable', reason: 'auth', meta: { ...meta, httpStatus: 403, outcome: 'unavailable' } }, 'Necesitás iniciar sesión de nuevo'],
    ['corte de red', { status: 'unavailable', reason: 'network', meta: { ...meta, httpStatus: null, outcome: 'unavailable' } }, 'No pudimos cargar la respuesta'],
  ])('la respuesta ante %s muestra «%s» sin datos, y Reintentar la trae', async (_case, result, title) => {
    mockRead.mockResolvedValueOnce(result);
    const view = wrap(InfluenceAnswerScreen); await flush();
    expect(view.getByText(title as string)).toBeTruthy();
    expect(view.queryByTestId('influence-answer-text')).toBeNull();
    fireEvent.press(view.getByText('Reintentar')); await flush();
    expect(view.getByTestId('influence-answer-text')).toBeTruthy();
    expect(view.queryByText(title as string)).toBeNull();
  });
  it('ok shows group means, counts, descriptive difference, coverage and the closed-period caveat', async () => {
    const view = wrap(InfluenceAnswerScreen); await flush();
    expect(view.getByTestId('influence-answer-period')).toHaveTextContent(/01\/10\/2026 – 15\/10\/2026/);
    expect(view.getByTestId('influence-answer-text').props.children).toContain('hiciste en promedio 26 series. Los demás días, 21 series.');
    expect(view.getByText('El resultado se suma por día y solo incluye días con entrenamiento.')).toBeTruthy();
    expect(view.getByText('Comparación descriptiva')).toBeTruthy();
    expect(view.getByLabelText('300 g o más. 7 días. Media 26 series')).toBeTruthy();
    expect(view.getByLabelText('Menos de 300 g. 7 días. Media 21 series')).toBeTruthy();
    expect(view.getByTestId('influence-bar-0').props.style.width).toBe('100%');
    expect(view.getByTestId('influence-bar-1').props.style.width).toBe(`${21 / 26 * 100}%`);
    expect(view.getByTestId('influence-description')).toBeTruthy();
    expect(view.getByTestId('influence-evidence').props.children).toBe('5 series más');
    expect(view.getByTestId('influence-coverage')).toHaveTextContent(/14 de 14 fechas con ambos datos/);
    expect(view.getByTestId('influence-caution')).toBeTruthy();
    expect(view.queryByTestId('influence-comparison')).toBeNull();
    expect(view.getByText('Es una relación, no una causa: otras cosas pudieron cambiar esos días.')).toBeTruthy();
  });
  it('yes/no uses training language and ignores the shared reference without misleading controls', async () => {
    const data = reading(); data.definition = { split: 'day.training', cut: 'yes', lag: 0, outcome: 'nutrition.kcal' };
    data.measure = { split: { key: 'day.training', label: 'Día de entrenamiento', unit: null, valueType: 'boolean' }, outcome: { key: 'nutrition.kcal', label: 'Calorías', unit: 'kcal', valueType: 'integer' } };
    if (data.current.status === 'ok') { data.current = { ...data.current, cut: null, high: { ...data.current.high, average: 2690 }, low: { ...data.current.low, average: 2410 }, difference: 280, differencePercent: 280 / 2410 * 100 }; }
    data.reference = { ...insufficient().current };
    mockParams = { ...data.definition, lag: '0', key: 'training_kcal' }; mockRead.mockResolvedValue(ok({ today: TODAY, period, ...data }));
    const view = wrap(InfluenceAnswerScreen, { unit: 'month', anchor: TODAY, custom: null, compare: { kind: 'previous' } }); await flush();
    expect(view.getByText('Los días que entrenaste comiste en promedio 2.690 kcal. Los días sin entrenar, 2.410 kcal.')).toBeTruthy();
    expect(view.getByText('Con entrenamiento')).toBeTruthy(); expect(view.getByText('Sin entrenamiento')).toBeTruthy();
    expect(view.queryByTestId('influence-comparison')).toBeNull();
    expect(view.queryByTestId('progress-compare-button')).toBeNull();
    expect(view.queryByTestId('progress-compare-chip')).toBeNull();
    expect(mockRead.mock.calls.at(-1)).toHaveLength(4);
    expect(view.queryByText('sobre días que entrenaste')).toBeNull();
  });
  it('insufficient keeps coverage and missing-data requirements without showing means, and widening changes the shared query', async () => {
    mockRead.mockResolvedValue(ok({ today: TODAY, period, ...insufficient() }));
    const view = wrap(InfluenceAnswerScreen); await flush();
    expect(view.getByText('Datos insuficientes')).toBeTruthy(); expect(view.queryByTestId('influence-bars')).toBeNull(); expect(view.queryByTestId('influence-answer-text')).toBeNull();
    expect(view.getByText('Hacen falta al menos 14 días con ambos datos y 5 en cada grupo.')).toBeTruthy();
    expect(view.getByTestId('influence-coverage')).toHaveTextContent(/6 de 14 fechas con ambos datos/);
    fireEvent.press(view.getByTestId('influence-longer')); await flush();
    expect(mockRead.mock.calls.at(-1)![1]).toEqual({ period: 'custom', from: '2026-08-01', to: TODAY });
  });
  it('builder starts disabled, filters measures, fixes yes/no, and navigates with correct params', async () => {
    mockParams = {}; const view = wrap(InfluenceBuildScreen); await flush();
    expect(view.getByTestId('influence-see-answer').props.accessibilityState.disabled).toBe(true);
    fireEvent.press(view.getByTestId('influence-split')); await flush();
    expect(view.queryByText('CUERPO')).toBeNull(); expect(view.queryByText('EJERCICIOS DEL PERÍODO')).toBeNull();
    fireEvent.press(view.getByTestId('explore-choice-day.training')); await flush();
    expect(view.getByText('Sí / no')).toBeTruthy(); expect(view.getByTestId('influence-cut').props.accessibilityRole).not.toBe('button');
    fireEvent.press(view.getByTestId('influence-outcome')); await flush();
    expect(view.queryByTestId('explore-choice-day.training')).toBeNull();
    fireEvent.press(view.getByTestId('explore-choice-nutrition.kcal')); await flush();
    fireEvent.press(view.getByTestId('influence-see-answer'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/progress/influence/answer', params: { split: 'day.training', cut: 'yes', lag: '0', outcome: 'nutrition.kcal' } });
  });
  it('builder custom cut uses the stepper and lag, preserving a preselected outcome from Explorar', async () => {
    mockParams = { outcome: 'training.sets' }; const view = wrap(InfluenceBuildScreen); await flush();
    fireEvent.press(view.getByTestId('influence-split')); await flush(); fireEvent.press(view.getByTestId('explore-choice-nutrition.carbs')); await flush();
    fireEvent.press(view.getByTestId('influence-cut')); await flush(); fireEvent.press(view.getByTestId('explore-choice-custom')); await flush();
    fireEvent.press(view.getByLabelText('Subir corte')); await flush(); expect(view.getAllByText('310 g o más').length).toBeGreaterThan(0);
    fireEvent.press(view.getAllByLabelText('Cerrar').at(-1)!); await flush(); fireEvent.press(view.getByText('Al otro día')); await flush();
    fireEvent.press(view.getByTestId('influence-see-answer'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/progress/influence/answer', params: { split: 'nutrition.carbs', cut: 'gte:310', lag: '1', outcome: 'training.sets' } });
  });
  it('API clients reject another period end, definition, or comparison instead of showing it', async () => {
    const actual = jest.requireActual<typeof import('@/api/progress-influence')>('@/api/progress-influence');
    const body: ProgressInfluence = { today: TODAY, period, ...reading() };
    expect(parseProgressInfluence(body)).toBeDefined();
    let raw: unknown = body;
    const client = { read: ({ parse }: { parse: (value: unknown) => unknown }) => parse(raw) } as unknown as MobileApiClient;
    const query = { period: 'custom' as const, from: period.start, to: period.end };
    expect(await actual.fetchProgressInfluence(client, query, definition)).toBeDefined();
    expect(await actual.fetchProgressInfluence(client, { ...query, to: '2026-10-14' }, definition)).toBeUndefined();
    expect(await actual.fetchProgressInfluence(client, query, { ...definition, cut: 'gte:300' })).toBeUndefined();
    expect(await actual.fetchProgressInfluence(client, query, definition, undefined, { start: '2026-09-01', end: '2026-09-15' })).toBeUndefined();
    const suggested: ProgressInfluenceSuggested = { today: TODAY, period, questions: [{ key: 'carbs_sets', ...reading() }] }; raw = suggested;
    expect(await actual.fetchProgressInfluenceSuggested(client, query)).toBeDefined();
    expect(await actual.fetchProgressInfluenceSuggested(client, { ...query, to: '2026-10-14' })).toBeUndefined();
    expect(await actual.fetchProgressInfluenceSuggested(client, query, undefined, { start: '2026-09-01', end: '2026-09-15' })).toBeUndefined();
  });
  it('P1-C1: opened from «Notamos algo» (window=3m) it reads its own 3-month window and leaves the shared period as it was', async () => {
    let shared = '';
    function Shared() { shared = useProgressRange().state.unit; return null; }
    mockParams = { ...definition, lag: '0', key: 'carbs_sets', window: '3m' };
    render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <OwnlevelThemeProvider initialMode="light"><ProgressRangeProvider initialToday={TODAY}><InfluenceAnswerScreen /><Shared /></ProgressRangeProvider></OwnlevelThemeProvider></SafeAreaProvider>);
    await flush();
    // The same query «3 meses» produces from today: the window the insight was computed on.
    const threeMonths = progressRequest({ ...initialProgressRange(TODAY), unit: '3m', anchor: TODAY, custom: null }, TODAY).query;
    expect(mockRead.mock.calls.at(-1)![1]).toEqual(threeMonths); expect(threeMonths).not.toEqual(progressRequest(initialProgressRange(TODAY), TODAY).query);
    expect(shared).toBe('month'); expect(mockRead).toHaveBeenCalledTimes(1);
    mockParams = { ...definition, lag: '0' };
  });
});
