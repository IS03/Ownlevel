import { act, fireEvent, render, within } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import type { MobileApiClient } from '@/api/client';
import { clearConfirmedReads } from '@/api/confirmed-read-cache';
import type { MobileApiReadResult } from '@/api/results';
import { createInsightsSnapshot, insightsFeelingOutcomes } from '../../../../src/lib/progress/insights-engine/read-model';
import type { InsightsSource } from '../../../../src/lib/progress/insights-engine/types';
import { FeelingsScreen } from './feelings-screen';
import { postsText } from './feelings-model';

jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }), useFocusEffect: () => undefined, useLocalSearchParams: () => ({}) }));
type ReadOptions = Parameters<MobileApiClient['read']>[0];
const mockRead = jest.fn<(options: ReadOptions) => Promise<MobileApiReadResult<unknown>>>();
const mockClient = { read: mockRead, request: jest.fn() } as unknown as MobileApiClient;
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));

const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
const lost = { status: 'unavailable' as const, reason: 'network' as const, meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' as const } };
const id = (n: number) => `93670000-0000-4000-8002-${String(n).padStart(12, '0')}`;
const originalWindow = Dimensions.get('window');
type Day = { date: string; energy?: [number | null, number | null]; fatigue?: [number | null, number | null]; lateEnd?: boolean; legacy?: number };
function history(days: Day[]): InsightsSource {
  const sessions: InsightsSource['sessions'][number][] = [], feelings: InsightsSource['feelings'][number][] = [];
  days.forEach((day, index) => {
    sessions.push({ id: id(index), date: day.date, routineId: null, routineName: null, name: null, status: 'completed', startedAt: `${day.date}T18:00:00.000Z`, endedAt: `${day.date}T19:00:00.000Z`,
      performanceLevel: null, painLevel: null, legacyEnergyLevel: day.legacy ?? null });
    const facts: Record<string, unknown> = {};
    for (const kind of ['energy', 'fatigue'] as const) day[kind]?.forEach((value, side) => {
      if (value === null) return;
      const post = side === 1, at = post ? (day.lateEnd ? `${day.date}T23:30:00.000Z` : `${day.date}T19:01:00.000Z`) : `${day.date}T17:55:00.000Z`;
      facts[`${kind}${post ? 'Post' : 'Pre'}`] = { value, instrumentVersion: 'energy-fatigue/1', declaredMoment: post ? 'post' : 'pre', declaredAt: null, capturedAt: at, source: 'mobile' };
    });
    if (Object.keys(facts).length) feelings.push({ sessionId: id(index), revision: 1, facts });
  });
  return { sessions, exercises: [], sets: [], feelings, metricDefinitions: [], metricValues: [], meals: [] };
}
const serve = (source: InsightsSource) => async (options: ReadOptions) => {
  const body = insightsFeelingOutcomes(createInsightsSnapshot(source, { today: '2029-06-01', revision: 'r1', method: 2 }));
  const parsed = options.parse(JSON.parse(JSON.stringify(body)));
  if (parsed === undefined) throw Error(`Contract rejected ${options.path}`);
  return { status: 'ok' as const, data: parsed, meta };
};
const open = async (options: { mode?: 'light' | 'dark'; width?: number; fontScale?: number } = {}) => {
  const { mode = 'light', width = 390, fontScale = 1 } = options;
  Dimensions.set({ window: { ...originalWindow, width, fontScale } });
  const view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><OwnlevelThemeProvider initialMode={mode}><FeelingsScreen /></OwnlevelThemeProvider></SafeAreaProvider>);
  await act(async () => { for (let i = 0; i < 3; i++) await new Promise(resolve => setTimeout(resolve, 0)); });
  return view;
};
beforeEach(() => { mockRead.mockReset(); clearConfirmedReads(mockClient); });
afterEach(() => Dimensions.set({ window: originalWindow }));

describe('#367 cómo terminaste', () => {
  it('reads once when it opens and shows each feeling on its own, by how it started, in words and counts', async () => {
    mockRead.mockImplementation(serve(history([
      { date: '2029-03-01', energy: [2, 4], fatigue: [1, 3] }, { date: '2029-03-02', energy: [4, 4], fatigue: [2, 4] },
      { date: '2029-03-03', energy: [4, 5] }, { date: '2029-03-04', energy: [null, 3], fatigue: [null, 2] },
      { date: '2029-03-05', energy: [3, 2], fatigue: [3, 3], lateEnd: true }, { date: '2029-03-06', legacy: 4 },
    ])));
    const view = await open();
    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(String(mockRead.mock.calls[0]![0].path)).toContain('view=feelings');
    const energyOverview = within(view.getByTestId('feelings-energy-overview'));
    const fatigueOverview = within(view.getByTestId('feelings-fatigue-overview'));
    expect(energyOverview.getByText('4 de 6 sesiones con respuesta al terminar')).toBeTruthy();
    expect(fatigueOverview.getByText('3 de 6 sesiones con respuesta al terminar')).toBeTruthy();
    expect(energyOverview.getByText('3 parejas válidas')).toBeTruthy();
    expect(fatigueOverview.getByText('2 parejas válidas')).toBeTruthy();
    expect(view.UNSAFE_getByProps({ testID: 'feelings-energy-overview-coverage-finished' }).props.style.width).toBe('66.66666666666666%');
    expect(view.UNSAFE_getByProps({ testID: 'feelings-fatigue-overview-coverage-finished' }).props.style.width).toBe('50%');

    const energy = within(view.getByTestId('feelings-energy'));
    expect(energy.getByLabelText('Subió: 2')).toBeTruthy();
    expect(energy.getByLabelText('Igual: 1')).toBeTruthy();
    expect(energy.getByLabelText('Bajó: 0')).toBeTruthy();
    expect(energy.getByLabelText('Media: 1 de 4 respuestas válidas al terminar')).toBeTruthy();
    expect(energy.getByText(/sin inicio comparable/)).toBeTruthy();
    expect(energy.queryByText('Fuera de estas cuentas')).toBeNull();
    const highThen = view.UNSAFE_getByProps({ testID: 'feelings-energy-prior-4-4' });
    const lowThen = view.UNSAFE_getByProps({ testID: 'feelings-energy-prior-2-4' });
    expect(highThen.props.style.backgroundColor).toBe(lowThen.props.style.backgroundColor);
    expect(view.UNSAFE_getByProps({ testID: 'feelings-energy-prior-4-4' }).props.style.width).toBe('50%');
    expect(view.UNSAFE_getByProps({ testID: 'feelings-energy-prior-2-4' }).props.style.width).toBe('100%');
    fireEvent.press(view.getByRole('button', { name: 'Cobertura y calidad de datos' }));
    expect(energy.getByText('Respondidas más tarde')).toBeTruthy();
    expect(energy.getByText('Solo con el registro anterior de energía')).toBeTruthy();
    expect(energy.getByText(/incluidas en las sesiones sin respuesta al terminar/)).toBeTruthy();
    expect(energy.getByText(/Sin respuesta al terminar/)).toBeTruthy();
    expect(energy.getByText(/Fechas con respuestas válidas al terminar/)).toBeTruthy();
    fireEvent.press(view.getByRole('radio', { name: 'Fatiga' }));
    const fatigue = within(view.getByTestId('feelings-fatigue'));
    expect(fatigue.getByLabelText('Subió: 2')).toBeTruthy();
    expect(fatigue.getByLabelText('Igual: 0')).toBeTruthy();
    expect(fatigue.getByLabelText('Bajó: 0')).toBeTruthy();
    expect(fatigue.getByText('Sin respuesta al terminar')).toBeTruthy();
    expect(fatigue.queryByText('Solo con el registro anterior de energía')).toBeNull();
    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(view.getByTestId('feelings-not-published')).toBeTruthy();
    expect(view.queryByText(/promedio|puntaje|%/i)).toBeNull();
    expect(view.queryByText(/%|promedio|puntaje|\b[1-5] de 5\b/)).toBeNull();
  });
  it('lists every answer that occurred, highest first, and nothing for one that did not', () => {
    expect(postsText('energy', [0, 1, 0, 2, 1])).toBe('muy alta 1 · alta 2 · baja 1');
    expect(postsText('fatigue', [3, 0, 0, 0, 0])).toBe('ninguna 3');
  });
  it('is a failed read, not an empty one, when the answer does not arrive', async () => {
    mockRead.mockResolvedValue(lost);
    const view = await open();
    expect(view.getByText('Uy, no pudimos leer tus datos')).toBeTruthy();
    expect(view.queryByTestId('feelings-energy')).toBeNull();
  });
  it('says there is nothing yet, without example numbers, when no session has an end answer', async () => {
    mockRead.mockImplementation(serve(history([{ date: '2029-03-01' }])));
    const view = await open();
    expect(within(view.getByTestId('feelings-energy')).getByText('Todavía no hay respuestas al terminar para mostrar.')).toBeTruthy();
  });
  it.each([{ mode: 'dark' as const, width: 320, fontScale: 1 }, { mode: 'light' as const, width: 390, fontScale: 1.5 }])(
    'stacks the overview and keeps the selector readable in $mode mode at width $width and scale $fontScale',
    async ({ mode, width, fontScale }) => {
      mockRead.mockImplementation(serve(history([{ date: '2029-03-01', energy: [2, 3], fatigue: [1, 2] }])));
      const view = await open({ mode, width, fontScale });
      expect(StyleSheet.flatten(view.getByTestId('feelings-overview').props.style).flexDirection).toBe('column');
      expect(view.UNSAFE_getByProps({ accessibilityLabel: 'Escala de sensaciones' })).toBeTruthy();
      expect(view.getByRole('radio', { name: 'Energía' })).toBeTruthy();
      expect(view.getByRole('radio', { name: 'Fatiga' })).toBeTruthy();
    },
  );
});
