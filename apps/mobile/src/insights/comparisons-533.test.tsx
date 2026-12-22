import { fireEvent, render, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import type { MobileApiClient } from '@/api/client';
import { clearConfirmedReads } from '@/api/confirmed-read-cache';
import type { MobileApiReadResult } from '@/api/results';
import type { DayFact, PerformanceChange, RelationFactor, SessionFact } from '@/api/performance-insights';
import { createInsightsSnapshot, insightsRoutineRelation, insightsSummary } from '../../../../src/lib/progress/insights-engine/read-model';
import type { InsightsSource } from '../../../../src/lib/progress/insights-engine/types';
import { arrivalFacts, exerciseChangeValue, factorSentence, factorValue, formatPct, joinedChange, sessionHero, shownText } from './comparison-change';
import { InsightsScreen, exerciseList } from './insights-screen';

/** #533 · Comparaciones with the measured change and Relación. Fictitious data only, built by the real engine. */
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
const mockPush = jest.fn(), mockSetParams = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, setParams: mockSetParams, back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true }),
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), haptics: { selection: jest.fn() }, triggerHaptic: jest.fn() }));
type ReadOptions = Parameters<MobileApiClient['read']>[0];
const mockRead = jest.fn<(options: ReadOptions) => Promise<MobileApiReadResult<unknown>>>();
const mockClient = { read: mockRead, request: jest.fn() } as unknown as MobileApiClient;
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));

const id = (n: number) => `53300000-0000-4000-8533-${String(n).padStart(12, '0')}`;
const ROUTINE = id(900), PRESS = id(800);
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
/** A routine with eight sessions of one exercise at 20 kg: reps 10, 11, 12, 12, 11, 12, 11, 13. */
let mockReps = [10, 11, 12, 12, 11, 12, 11, 13], mockTargets = false, mockMixed = false;
function source(): InsightsSource {
  const reps = mockReps;
  const sessions: InsightsSource['sessions'][number][] = [], exercises: InsightsSource['exercises'][number][] = [], sets: InsightsSource['sets'][number][] = [], meals: InsightsSource['meals'][number][] = [];
  reps.forEach((value, index) => {
    const date = `2026-10-${String(1 + index * 4).padStart(2, '0')}`, sessionId = id(index + 1), block = id(index + 100);
    sessions.push({ id: sessionId, date, routineId: ROUTINE, routineName: 'PULL', name: null, status: 'completed', startedAt: `${date}T21:00:00.000Z`, endedAt: `${date}T22:00:00.000Z`, performanceLevel: null, painLevel: null, legacyEnergyLevel: null, dayWeightKg: null });
    exercises.push({ id: block, sessionId, exerciseId: PRESS, name: 'Remo', implement: 'maquina', weightMode: 'Peso total', isCompleted: true, configuration: null });
    sets.push({ id: id(index + 200), sessionExerciseId: block, actualReps: value, actualLoad: 20, isCompleted: true, completedAt: `${date}T21:10:00.000Z` });
    meals.push({ id: `m${index}`, date, consumedAt: `${date}T20:00:00.000Z`, rawInput: null, entryKind: 'meal', sourceType: 'manual', consumedAtSource: 'user_declared', importRunId: null, calories: 500, proteinG: 30, carbsG: 20 + index * 10, fatG: 10 });
  });
  if (mockMixed) {
    for (const [index, date] of ['2026-10-25', '2026-10-29'].entries()) {
      const sessionId = id(500 + index), block = id(600 + index);
      sessions.push({ ...sessions[index]!, id: sessionId, date, routineId: id(901), routineName: 'PUSH', startedAt: `${date}T18:00:00.000Z`, endedAt: `${date}T19:00:00.000Z` });
      exercises.push({ ...exercises[index]!, id: block, sessionId, exerciseId: id(801), name: 'Press' });
      sets.push({ ...sets[index]!, id: id(700 + index), sessionExerciseId: block, actualReps: 5 + index, completedAt: `${date}T18:10:00.000Z` });
    }
  }
  return { sessions, exercises, sets, meals, feelings: [], metricDefinitions: [], metricValues: [],
    ...(mockTargets ? { dayTargets: sessions.map(session => ({ date: session.date!, calories: 2300, proteinG: 150 })) } : {}) };
}
const snapshot = () => createInsightsSnapshot(source(), { today: '2026-11-17', method: 2, revision: 'r1' });
function answer(options: ReadOptions): Promise<MobileApiReadResult<unknown>> {
  const query = new URLSearchParams(options.path.split('?')[1]);
  const body = query.get('view') === 'routine-relation' ? insightsRoutineRelation(snapshot(), query.get('routine')!) : insightsSummary(snapshot());
  const data = options.parse ? options.parse(JSON.parse(JSON.stringify(body))) : body;
  return Promise.resolve(data ? { status: 'ok', data, meta } as MobileApiReadResult<unknown> : { status: 'error', kind: 'contract', meta } as unknown as MobileApiReadResult<unknown>);
}
const screen = (node: React.ReactElement) => render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><OwnlevelThemeProvider>{node}</OwnlevelThemeProvider></SafeAreaProvider>);

beforeEach(() => { mockMixed = false; mockReps = [10, 11, 12, 12, 11, 12, 11, 13]; mockTargets = false; mockRead.mockReset(); mockRead.mockImplementation(answer); mockPush.mockReset(); mockSetParams.mockReset(); mockParams = {}; clearConfirmedReads(mockClient); });

describe('#533 · cifras de Comparaciones', () => {
  const measured = (pct: number): PerformanceChange => ({ state: 'measured', pct, basis: 'reps_at_load', signals: 1, load: { unit: 'kg', up: 0, same: 1, down: 0 } });
  it('formats the change once, with its sign, and never invents one', () => {
    expect(formatPct(8.3333)).toBe('+8,3 %');
    expect(formatPct(-12.5)).toBe('−13 %');
    expect(formatPct(0)).toBe('0 %');
    expect(exerciseChangeValue(measured(8.3333))).toMatchObject({ value: '↑ 8,3 %' });
    expect(exerciseChangeValue({ state: 'no_amount_signal', pct: null, basis: null, signals: 0, load: { unit: 'kg', up: 1, same: 0, down: 0 } })?.value).toBe('↑ Peso');
    // Plates are a load but never «Peso», and an ambiguous or absent change keeps the reading the row had.
    expect(exerciseChangeValue({ state: 'no_amount_signal', pct: null, basis: null, signals: 0, load: { unit: 'lingote', up: 1, same: 0, down: 0 } })).toBeNull();
    expect(exerciseChangeValue({ state: 'ambiguous', pct: null, basis: null, signals: 0, load: null })).toBeNull();
    expect(exerciseChangeValue(undefined)).toBeNull();
  });
  it('joins the two lanes of a session by the exercises that entered, and says how many', () => {
    const strict = { state: 'measured' as const, pct: 10, eligible: 1, total: 3, directions: { up: 1, same: 0, down: 0 }, load: { up: 0, same: 0, down: 0 } };
    const partial = { state: 'measured' as const, pct: -2, eligible: 2, total: 3, directions: { up: 0, same: 1, down: 1 }, load: { up: 1, same: 0, down: 0 } };
    expect(joinedChange(strict, partial)).toMatchObject({ pct: 2, eligible: 3, total: 3, load: { up: 1 } });
    expect(sessionHero(joinedChange(strict, partial))).toMatchObject({ value: '+2 %', caption: 'reps al mismo peso frente a la vez anterior · 3 de 3 ejercicios' });
    expect(sessionHero({ ...strict, state: 'no_eligible', pct: null, eligible: 0 })).toBeNull();
  });
  it('«Cómo llegaste» says «Sin registrar» for what is missing and never a zero; energy stays a word', () => {
    const day = snapshot().days.find(row => row.date === '2026-10-05')! as DayFact;
    const facts = arrivalFacts(day.sessions[0]! as SessionFact, day, []);
    expect(facts.map(fact => fact.label)).toEqual(['Carbos 3 h antes', 'Última comida', 'Proteína ayer', 'Kcal ayer', 'Sueño', 'Energía']);
    expect(facts.find(fact => fact.key === 'carbs')!.value).toBe('30 g');
    expect(facts.find(fact => fact.key === 'protein-yesterday')!.value).toBeNull();
    expect(facts.find(fact => fact.key === 'sleep')!.spoken).toBe('Sueño: sin registrar');
  });
  it('the sentence needs three in each group, and an energy median is said in words', () => {
    const factor = (up: number | null, down: number | null): RelationFactor => ({ key: 'carbs_pre_3h', unit: 'g', metricId: null, valid: 6, missing: {}, groups: { up: { valid: 3, median: up }, same: { valid: 0, median: null }, down: { valid: down === null ? 2 : 3, median: down } } });
    expect(factorSentence(factor(66, 25), 'Carbos 3 h antes')).toBe('En tus registros, la mediana de «Carbos 3 h antes» fue 66 g en las sesiones que subieron y 25 g en las que bajaron.');
    expect(factorSentence(factor(66, null), 'Carbos 3 h antes')).toBeNull();
    expect(factorValue({ key: 'energy_pre', unit: '1-5' }, 3.5)).toMatch(/^entre \S+ y \S+$/);
    expect(factorValue({ key: 'energy_pre', unit: '1-5' }, 3.5)).not.toMatch(/\d/);
  });
});

describe('#533 · pulido', () => {
  it('shows a change as it was recorded, in its own unit', () => {
    const base = { pct: 8.3333, signals: 1 };
    expect(shownText({ ...base, state: 'measured', basis: 'reps_at_load', load: { unit: 'kg', up: 0, same: 0, down: 0 }, shown: { anchor: 20, from: 12, to: 13 } })).toBe('20 kg · 12 → 13 reps');
    expect(shownText({ ...base, state: 'measured', basis: 'reps_at_load', load: { unit: 'lingote', up: 0, same: 0, down: 0 }, shown: { anchor: 4, from: 10, to: 11 } })).toBe('4 lingotes · 10 → 11 reps');
    expect(shownText({ ...base, state: 'measured', basis: 'time', load: null, shown: { anchor: null, from: 60, to: 45 } })).toBe('60 → 45 s');
    expect(shownText({ state: 'no_amount_signal', pct: null, basis: null, signals: 0, load: { unit: 'kg', up: 1, same: 0, down: 0 }, shown: { anchor: 10, from: 50, to: 55 } })).toBe('50 → 55 kg · 10 reps');
    expect(shownText({ state: 'ambiguous', pct: null, basis: null, signals: 0, load: null })).toBeNull();
  });
  it('lists each exercise once, filters by routine and orders without another read', () => {
    const summary = insightsSummary(snapshot());
    expect(exerciseList(summary, 'all', 'recent').map(entry => [entry.row.name, entry.lane])).toEqual([['Remo', 'partial']]);
    expect(exerciseList(summary, ROUTINE, 'name')).toHaveLength(1);
    expect(exerciseList(summary, id(999), 'recent')).toEqual([]);
  });
});

describe('#533 · pantallas', () => {
  it('Días leads with the measured change and lists each exercise with its percentage', async () => {
    const view = screen(<InsightsScreen />);
    const hero = await view.findByTestId('comparisons-change-hero');
    expect(within(hero).getByText('+18 %')).toBeTruthy();
    expect(view.getByTestId('comparisons-timeline')).toBeTruthy();
    expect(view.getByRole('button', { name: /^Remo, .*subió [\d,]+ por ciento\. Ver evidencia y series$/ })).toBeTruthy();
    // The strip of recent sessions opens one of them.
    fireEvent.press(within(view.getByTestId('comparisons-session-strip')).getByTestId(`comparisons-strip-${id(7)}`));
    expect(mockSetParams).toHaveBeenCalledWith(expect.objectContaining({ session: id(7) }));
  });
  it('Sesiones shows each exercise as recorded and links to how you arrived at its routine', async () => {
    const view = screen(<InsightsScreen />);
    await view.findByTestId('comparisons-change-hero');
    expect(view.getByText('20 kg · 11 → 13 reps')).toBeTruthy();
    expect(view.getByTestId('insights-counts-partial')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Cómo llegaste en PULL' }));
    expect(mockSetParams).toHaveBeenCalledWith(expect.objectContaining({ view: 'relation', routine: ROUTINE, session: undefined }));
  });
});

// Mixed-day regression: one routine in the chart must mean that same routine in the reading.
describe('routine selection consistency', () => {
  it('keeps daily context but excludes the other routine from the selected-session reading', async () => {
    mockMixed = true; mockParams = { routine: ROUTINE };
    const view = screen(<InsightsScreen />);
    const reading = await view.findByTestId('insights-session');
    expect(within(reading).getByRole('header', { name: 'PULL' })).toBeTruthy();
    expect(within(reading).queryByRole('header', { name: 'PUSH' })).toBeNull();
    expect(within(reading).queryByTestId('insights-day-others')).toBeNull();
    fireEvent.press(view.getByRole('radio', { name: 'PUSH' }));
    expect(mockSetParams).toHaveBeenCalledWith({ routine: id(901), session: undefined, date: undefined });
  });
  it('does not retain a selected session from a different routine', async () => {
    mockMixed = true; mockParams = { routine: ROUTINE, session: id(501), date: '2026-10-29' };
    const view = screen(<InsightsScreen />);
    const reading = await view.findByTestId('insights-session');
    expect(within(reading).getByRole('header', { name: 'PULL' })).toBeTruthy();
    expect(within(reading).queryByRole('header', { name: 'PUSH' })).toBeNull();
    expect(view.getByTestId('comparisons-history-scope')).toBeTruthy();
  });
});
