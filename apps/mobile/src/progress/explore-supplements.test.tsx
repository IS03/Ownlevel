import { act, fireEvent, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import { parseProgressExplore, type ExploreRequest, type ProgressExplore } from '@/api/progress';
import { confirmedReads, invalidateConfirmedReads } from '@/api/confirmed-read-cache';
import { catalog, failure, meta, secondId, supplement, supplementId } from '@/supplements/fixture.test-helper';
import { dayKinds, historyOf } from '@/supplements/history-fixture.test-helper';
import type { HistoryDay } from '@/api/supplements-history';
import { aggregateSupplementDays, compareSupplementPeriods, supplementStatValue, unitKey, unitLabel } from '../../../../src/lib/supplements/history';
import { SUPPLEMENT_STAT_LABELS, type SupplementStat } from '../../../../src/lib/supplements/history-contract';
import { ExploreScreen } from './explore-screen';
import { MeasureSheet } from './explore-sheets';
import { supplementStatOf } from './explore-supplements';
import { ProgressRangeProvider } from './progress-range-context';
import type { MobileApiClient } from '@/api/client';

const mockExplore = jest.fn<(r: ExploreRequest) => Promise<unknown>>();
const mockRead = jest.fn<(options: { path: string }) => Promise<unknown>>();
let mockParams: Record<string, string> = {};
let mockClient: MobileApiClient;
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useFocusEffect: () => undefined, useLocalSearchParams: () => mockParams, Stack: { Screen: () => null } }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() }, triggerHaptic: jest.fn() }));
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));
jest.mock('@/api/progress', () => ({ ...jest.requireActual<object>('@/api/progress'),
  fetchProgressExplore: (_c: unknown, _q: unknown, r: ExploreRequest) => mockExplore(r) }));
jest.mock('@/training/routine-sheet-button', () => ({ RoutineSheetButton: () => null }));

// Five civil days of October against the same five of September. Values come from the shared pure aggregation the server uses, shaped
// like its answer (one bucket per day); the strict mobile parser checks the shape below.
type History = ReturnType<typeof historyOf>;
function supplementResults(histories: History[], stat: SupplementStat, weekday: boolean, series: boolean) {
  const metrics = histories.map(h => h.metrics);
  const union = new Map(metrics.flatMap(m => m.units.map(u => [unitKey(u), { unit: u.unit, customUnitLabel: u.customUnitLabel }] as const)));
  const single = union.size === 1 ? [...union.values()][0] : null;
  const value = (days: readonly HistoryDay[], unit = single, of = stat) => supplementStatValue(aggregateSupplementDays(days), of, unit);
  const names = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const results = histories.map((h, i) => ({
    value: value(h.days), change: null, unassigned: 0,
    coverage: { days: h.metrics.dayCoverage.withFact, eligible: h.metrics.dayCoverage.scheduled },
    series: series ? h.days.map(d => ({ start: d.date, end: d.date, value: value([d]) })) : null,
    groups: weekday ? names.map((label, w) => {
      const mine = h.days.filter(d => (new Date(`${d.date}T12:00:00Z`).getUTCDay() + 6) % 7 === w), m = aggregateSupplementDays(mine);
      return { key: String(w + 1), label, value: mine.length ? value(mine) : null, coverage: { days: m.dayCoverage.withFact, eligible: m.dayCoverage.scheduled }, series: null };
    }) : [],
    supplement: {
      supplementId, through: h.through, includesToday: h.includesToday, metrics: h.metrics,
      versions: h.versions.map(v => ({ id: v.id, effectiveFrom: v.effectiveFrom, effectiveTo: v.effectiveTo, frequency: v.frequency, unit: v.unit, customUnitLabel: v.customUnitLabel })),
      units: h.metrics.units.map(u => ({ ...u, label: unitLabel(u), series: series ? h.days.map(d => ({ start: d.date, end: d.date, value: value([d], u, 'quantity') })) : null })),
      comparison: i === 0 && histories.length > 1 ? compareSupplementPeriods({ metrics: h.metrics, versions: h.versions, through: h.through, to: h.to },
        { metrics: metrics[1], versions: histories[1].versions, through: histories[1].through, to: histories[1].to }) : null,
    },
  }));
  return { unit: stat === 'quantity' ? (single ? unitLabel(single) : null) : { days: 'días', takes: 'tomas', constancy: '%', coverage: '%' }[stat], results };
}
const TODAY = '2026-10-05';
const A = { start: '2026-10-01', end: TODAY }, B = { start: '2026-09-01', end: '2026-09-05' };
const grams = (date: string, quantity: number): HistoryDay => ({ ...dayKinds.complete(date), amounts: [{ unit: 'g', customUnitLabel: null, quantity, state: 'recorded' }] });
let current: HistoryDay[] = [];
let reference: HistoryDay[] | null = null;
function answer(r: ExploreRequest): ProgressExplore {
  const stat = supplementStatOf(r.measure) as SupplementStat;
  const histories = [historyOf({ from: A.start, to: A.end, today: TODAY, days: current }),
    ...(reference ? [historyOf({ from: B.start, to: B.end, today: TODAY, days: reference })] : [])];
  const built = supplementResults(histories, stat, r.breakdown === 'weekday', r.series);
  return { today: TODAY, breakdown: r.breakdown, days: r.days, series: r.series,
    period: { preset: 'custom', start: A.start, end: A.end, days: 5, previousStart: B.start, previousEnd: B.end, bucket: 'day', includesToday: true },
    measure: { key: r.measure, label: `Magnesio · ${SUPPLEMENT_STAT_LABELS[stat]}`, unit: built.unit, valueType: stat === 'days' || stat === 'takes' ? 'integer' : 'decimal', aggregation: stat === 'constancy' || stat === 'coverage' ? 'ratio' : 'sum', derived: false },
    current: built.results[0], reference: built.results[1] ?? null };
}
const key = (stat: SupplementStat) => `supplement.${supplementId}.${stat}`;
const flush = () => act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
const wrap = (compare = false) => render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
  <OwnlevelThemeProvider initialMode="light"><ProgressRangeProvider initialToday={TODAY}
    initialState={compare ? { unit: 'month', anchor: TODAY, custom: null, compare: { kind: 'custom', range: B } } : undefined}><ExploreScreen /></ProgressRangeProvider></OwnlevelThemeProvider></SafeAreaProvider>);
async function open(stat: SupplementStat, params: Record<string, string> = {}, compare = false) {
  mockParams = { measure: key(stat), ...params };
  const view = wrap(compare);
  await flush();
  return view;
}
const text = (node: { props: { children?: unknown } }) => [node.props.children].flat(3).join('');

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  mockClient = { read: mockRead, request: jest.fn() } as unknown as MobileApiClient;
  current = [dayKinds.complete('2026-10-01'), dayKinds.partial('2026-10-02'), dayKinds.skipped('2026-10-03')];
  reference = null;
  mockExplore.mockImplementation(async r => ({ status: 'ok', data: answer(r), meta }));
  mockRead.mockImplementation(async () => ({ status: 'ok', data: catalog, meta }));
});

describe('pérdida de autorización en Explorar', () => {
  const denials: [string, object][] = [
    ['401', { status: 'unauthorized', meta: { ...meta, httpStatus: 401, outcome: 'unauthorized' } }],
    ['403', { ...failure, reason: 'server', meta: { ...failure.meta, httpStatus: 403 } }],
  ];
  it.each(denials)('a good read followed by %s shows no figures and no supplement name', async (_code, denied) => {
    const view = await open('constancy');
    expect(view.getByTestId('explore-value').props.children).toBe('40 %');
    mockExplore.mockImplementation(async () => denied);
    const entry = confirmedReads(mockClient);
    await act(async () => { invalidateConfirmedReads(mockClient, '/api/mobile/v1/supplements'); });
    // The router mock never focuses a screen, so the re-read is asked for by hand, as a focus would.
    const retained = (entry as unknown as { entries: Map<string, Parameters<typeof entry.ensure>[0]> }).entries;
    await act(async () => { await Promise.all([...retained.values()].map(e => entry.ensure(e, 'manual'))); });
    await flush();
    expect(view.getByText('Necesitás iniciar sesión de nuevo')).toBeTruthy();
    expect(view.queryByTestId('explore-value')).toBeNull();
    expect(view.queryByText(/Magnesio/)).toBeNull();
    expect(view.queryByText('No pudimos cargar esta consulta')).toBeNull();
  });
  it('a network failure after a good read keeps the last figures, marked', async () => {
    const view = await open('constancy');
    mockExplore.mockImplementation(async () => failure);
    const cache = confirmedReads(mockClient);
    const retained = (cache as unknown as { entries: Map<string, Parameters<typeof cache.ensure>[0]> }).entries;
    await act(async () => { await Promise.all([...retained.values()].map(e => cache.ensure(e, 'manual'))); });
    await flush();
    expect(view.getByTestId('explore-value').props.children).toBe('40 %');
    expect(view.getByText('No se pudo actualizar. Mostramos la última lectura confirmada.')).toBeTruthy();
  });
  it('after a denial, a valid read shows the measure again', async () => {
    mockExplore.mockImplementationOnce(async () => denials[0][1]);
    const view = await open('constancy');
    expect(view.getByText('Necesitás iniciar sesión de nuevo')).toBeTruthy();
    fireEvent.press(view.getByText('Reintentar'));
    await flush();
    expect(view.getByTestId('explore-value').props.children).toBe('40 %');
  });
});

describe('medidas de suplemento en Explorar', () => {
  it('the answers used here pass the strict mobile parser', () => {
    reference = [grams('2026-09-02', 5)];
    for (const stat of ['quantity', 'days', 'takes', 'constancy', 'coverage'] as const) {
      expect(parseProgressExplore(answer({ measure: key(stat), breakdown: null, days: null, series: true }))).toBeDefined();
      expect(parseProgressExplore(answer({ measure: key(stat), breakdown: 'weekday', days: null, series: false }))).toBeDefined();
    }
  });
  it('one unit: the recorded quantity, with partial and zero days said', async () => {
    const view = await open('quantity');
    expect(view.getByTestId('explore-value').props.children).toBe('3 cápsulas');
    expect(text(view.getByTestId('explore-evidence-0'))).toContain('1 día con tomas sin resolver: es lo registrado, no el total');
    expect(text(view.getByTestId('explore-evidence-0'))).toContain('1 día en cero por omisión');
    expect(text(view.getByTestId('explore-evidence-1'))).toBe('3 de 5 días programados con algún registro.');
  });
  it('constancy is a ratio of days with its numerator and denominator', async () => {
    const view = await open('constancy');
    expect(view.getByTestId('explore-value').props.children).toBe('40 %');
    expect(text(view.getByTestId('explore-evidence-0'))).toBe('2 de 5 días programados con consumo registrado.');
  });
  it('coverage is by takes, and day coverage is a separate line', async () => {
    const view = await open('coverage');
    expect(view.getByTestId('explore-value').props.children).toBe('40 %');
    expect(text(view.getByTestId('explore-evidence-0'))).toBe('Resolución: 2 de 5 tomas previstas resueltas.');
    expect(text(view.getByTestId('explore-evidence-1'))).toBe('Observación: 3 de 5 tomas previstas con algún registro (60 %).');
    expect(text(view.getByTestId('explore-evidence-2'))).toBe('3 de 5 días programados con algún registro.');
  });
  it('takes count only whole ones and name the rest', async () => {
    const view = await open('takes');
    expect(view.getByTestId('explore-value').props.children).toBe('1 toma');
    expect(text(view.getByTestId('explore-evidence-0'))).toBe('Completas de 5 previstas · 1 parcial · 1 omitida · 2 sin registrar.');
  });
  it('no records is missing, never 0', async () => {
    current = [];
    const view = await open('days');
    expect(view.getByTestId('explore-value').props.children).toBe('—');
    expect(text(view.getByTestId('explore-evidence-0'))).toBe('Sin registros.');
  });
  it('no scheduled days: no percentage', async () => {
    current = ['01', '02', '03', '04', '05'].map(d => dayKinds.outside(`2026-10-${d}`));
    const view = await open('coverage');
    expect(view.getByTestId('explore-value').props.children).toBe('—');
    expect(text(view.getByTestId('explore-evidence-0'))).toBe('Sin tomas programadas: no hay porcentaje.');
  });
  it('incompatible units are never added: no combined number, each unit apart', async () => {
    current = [dayKinds.complete('2026-10-01'), grams('2026-10-02', 5)];
    const view = await open('quantity');
    expect(view.queryByTestId('explore-value')).toBeNull();
    expect(view.getByTestId('explore-units-note')).toBeTruthy();
    expect(view.getByText(/^2 cápsulas en 1 día con dato/)).toBeTruthy();
    expect(view.getByText(/^5 g en 1 día con dato/)).toBeTruthy();
  });
  it('several units in time: one chart per unit', async () => {
    current = [dayKinds.complete('2026-10-01'), grams('2026-10-02', 5)];
    const view = await open('quantity', { series: '1' });
    expect(view.getByTestId('explore-chart-capsule')).toBeTruthy();
    expect(view.getByTestId('explore-chart-g')).toBeTruthy();
    expect(view.queryByTestId('explore-chart')).toBeNull();
  });
  it('a point can be inspected; a bucket without data says so', async () => {
    const view = await open('quantity', { series: '1' });
    fireEvent.press(view.getByTestId('explore-chart-2026-10-01-mark'));
    expect(text(view.getByTestId('explore-chart-inspected'))).toContain('2 cápsulas');
    fireEvent.press(view.getByTestId('explore-chart-2026-10-04-gap'));
    expect(text(view.getByTestId('explore-chart-inspected'))).toContain('sin dato');
  });
  it('by weekday, each day carries its own coverage', async () => {
    const view = await open('takes', { breakdown: 'weekday' });
    // 2026-10-01 is a Thursday; the Monday of this range is the 5th, without records.
    expect(view.getByTestId('explore-group-4').props.accessibilityLabel).toBe('Jueves: 1 toma, 1 de 1 día programado con registro');
    expect(view.getByTestId('explore-group-1').props.accessibilityLabel).toBe('Lunes: sin dato, 0 de 1 día programado con registro');
    expect(view.getByTestId('explore-group-2').props.accessibilityLabel).toBe('Martes: sin dato, sin días programados');
  });
  it('the detail of the period holds the full summary', async () => {
    const view = await open('days');
    fireEvent.press(view.getByTestId('explore-detail-current'));
    expect(view.getByTestId('explore-detail-current-constancy')).toBeTruthy();
    expect(view.getByTestId('explore-detail-current-day-coverage')).toBeTruthy();
  });
  it('cannot be pinned to Mis vistas and has no «Qué influye»', async () => {
    const view = await open('days');
    expect(view.getByTestId('explore-supplement-result')).toBeTruthy();
    expect(view.queryByTestId('explore-pin')).toBeNull();
    expect(view.queryByTestId('explore-pinned')).toBeNull();
    expect(view.queryByTestId('explore-influence')).toBeNull();
  });
  it('is retained with the supplement reads: a supplement write re-reads it', async () => {
    const view = await open('days');
    expect(mockExplore).toHaveBeenCalledTimes(1);
    expect(view.getByTestId('explore-value').props.children).toBe('2 días');
    current = [...current, dayKinds.complete('2026-10-04')];
    const reads = confirmedReads(mockClient);
    expect(reads).toBeTruthy();
    act(() => invalidateConfirmedReads(mockClient, '/api/mobile/v1/supplements'));
    view.unmount();
    const again = await open('days');
    expect(mockExplore).toHaveBeenCalledTimes(2);
    expect(again.getByTestId('explore-value').props.children).toBe('3 días');
  });
  it('a deleted supplement shows no reading', async () => {
    mockExplore.mockImplementation(async () => ({ ...failure, meta: { ...failure.meta, httpStatus: 404 } }));
    const view = await open('days');
    expect(view.getByText('Este suplemento ya no está')).toBeTruthy();
    expect(view.queryByTestId('explore-supplement-result')).toBeNull();
  });
  it('a failed read is unavailable, not an empty result', async () => {
    mockExplore.mockImplementation(async () => failure);
    const view = await open('days');
    expect(view.getByText('No pudimos cargar esta consulta')).toBeTruthy();
  });
});

describe('comparación A/B', () => {
  it('same unit: difference, samples and each side with its own evidence', async () => {
    reference = [dayKinds.complete('2026-09-02')];
    const view = await open('days', {}, true);
    expect(view.getByTestId('explore-reference')).toBeTruthy();
    expect(view.getByText(/1 día · ↗ 1 día$/)).toBeTruthy();
    expect(view.getByText(/Días con registros: 3 en este período y 1 en/)).toBeTruthy();
    expect(view.getByText('Incluye hoy, que todavía no terminó.')).toBeTruthy();
  });
  it('ratios are compared in points, from each period own numerator and denominator', async () => {
    reference = [dayKinds.complete('2026-09-02')];
    const view = await open('constancy', {}, true);
    expect(view.getByText(/20 % · ↗ 20 puntos/)).toBeTruthy();
    expect(view.getByText(/1 de 5 días programados con consumo registrado/)).toBeTruthy();
  });
  it('different units: no difference is computed', async () => {
    reference = [grams('2026-09-02', 5)];
    const view = await open('quantity', {}, true);
    expect(view.getByTestId('explore-units-note')).toBeTruthy();
    expect(view.getByText('Los dos períodos no están en las mismas unidades. Mostramos cada unidad por separado y no calculamos una diferencia.')).toBeTruthy();
    expect(view.queryByText(/↗|↘/)).toBeNull();
  });
});

describe('comparación A/B en el tiempo', () => {
  const series = (stat: SupplementStat) => open(stat, { series: '1' }, true);
  it('same unit: both periods on one chart, each in its own lane with its own dates', async () => {
    reference = [dayKinds.complete('2026-09-02')];
    const view = await series('quantity');
    expect(view.getByTestId('explore-comparison-chart-current-2026-10-01-mark')).toBeTruthy();
    expect(view.getByTestId('explore-comparison-chart-reference-2026-09-02-mark')).toBeTruthy();
    expect(view.getByText('Período elegido')).toBeTruthy();
    expect(view.getByText('Referencia')).toBeTruthy();
    expect(view.getByText('1–5 sep')).toBeTruthy();
    expect(view.queryByTestId('explore-chart')).toBeNull();
  });
  it('a gap stays a gap and a known zero stays a zero, in both lanes', async () => {
    reference = [dayKinds.complete('2026-09-02'), dayKinds.skipped('2026-09-03')];
    const view = await series('quantity');
    expect(view.getByTestId('explore-comparison-chart-current-2026-10-03-zero')).toBeTruthy();
    expect(view.getByTestId('explore-comparison-chart-current-2026-10-04-missing')).toBeTruthy();
    expect(view.getByTestId('explore-comparison-chart-reference-2026-09-03-zero')).toBeTruthy();
    expect(view.getByTestId('explore-comparison-chart-reference-2026-09-04-missing')).toBeTruthy();
  });
  it('a point of the reference can be inspected, in the unit it was recorded in', async () => {
    reference = [dayKinds.complete('2026-09-02')];
    const view = await series('quantity');
    fireEvent.press(view.getByTestId('explore-comparison-chart-reference-2026-09-02-mark'));
    expect(view.getByTestId('explore-comparison-chart-reference-2026-09-02-mark').props.accessibilityLabel).toBe('Referencia, 2 sep: 2 cápsulas');
    expect(view.getByTestId('explore-comparison-chart-reference-2026-09-02-mark').props.accessibilityState).toMatchObject({ selected: true });
  });
  it('a unit that exists only in the reference keeps its evidence over time', async () => {
    reference = [grams('2026-09-02', 5)];
    const view = await series('quantity');
    expect(view.getByTestId('explore-chart-g-reference-2026-09-02-mark')).toBeTruthy();
    expect(view.getByText('Sin cantidades en esta unidad en este período.')).toBeTruthy();
    expect(view.queryByTestId('explore-chart-g-current-2026-10-01-mark')).toBeNull();
  });
  it('a unit that exists only in this period says the reference has none of it', async () => {
    reference = [grams('2026-09-02', 5)];
    const view = await series('quantity');
    expect(view.getByTestId('explore-chart-capsule-current-2026-10-01-mark')).toBeTruthy();
    expect(view.getByText('Sin cantidades en esta unidad en el período de referencia.')).toBeTruthy();
    expect(view.queryByTestId('explore-chart-capsule-reference-2026-09-02-mark')).toBeNull();
    expect(view.queryByText(/↗|↘/)).toBeNull();
  });
  it('two units present in both periods: one chart per unit, each with both lanes', async () => {
    current = [dayKinds.complete('2026-10-01'), grams('2026-10-02', 5)];
    reference = [dayKinds.complete('2026-09-02'), grams('2026-09-03', 7)];
    const view = await series('quantity');
    for (const id of ['capsule-current-2026-10-01', 'capsule-reference-2026-09-02', 'g-current-2026-10-02', 'g-reference-2026-09-03']) expect(view.getByTestId(`explore-chart-${id}-mark`)).toBeTruthy();
    expect(view.getByTestId('explore-chart-g-current-2026-10-01-missing')).toBeTruthy();
    expect(view.queryByTestId('explore-comparison-chart')).toBeNull();
    expect(view.getByTestId('explore-units-note')).toBeTruthy();
  });
  it('quantities only in the reference, same unit: this period is empty, not zero', async () => {
    current = [];
    reference = [dayKinds.complete('2026-09-02')];
    const view = await series('quantity');
    expect(view.getByTestId('explore-value').props.children).toBe('—');
    expect(view.getByTestId('explore-comparison-chart-reference-2026-09-02-mark')).toBeTruthy();
    expect(view.getByText('Sin cantidades en esta unidad en este período.')).toBeTruthy();
    expect(view.queryByText(/↗|↘/)).toBeNull();
  });
  it('no quantities in either period: it says so and draws nothing', async () => {
    current = [];
    reference = [];
    const view = await series('quantity');
    expect(view.getByText('Sin cantidades registradas en ninguno de los dos períodos.')).toBeTruthy();
    expect(view.queryByTestId('explore-comparison-chart')).toBeNull();
  });
  it('a series that is null on both sides draws nothing', async () => {
    current = ['01', '02', '03', '04', '05'].map(d => dayKinds.outside(`2026-10-${d}`));
    reference = ['01', '02', '03', '04', '05'].map(d => dayKinds.outside(`2026-09-${d}`));
    const view = await series('constancy');
    expect(view.getByTestId('explore-comparison-chart-empty')).toBeTruthy();
  });
  it('a ratio that exists only in the reference is drawn only there, with no difference', async () => {
    current = ['01', '02', '03', '04', '05'].map(d => dayKinds.outside(`2026-10-${d}`));
    reference = [dayKinds.complete('2026-09-02')];
    const view = await series('constancy');
    expect(view.getByTestId('explore-comparison-chart-reference-2026-09-02-mark').props.accessibilityLabel).toBe('Referencia, 2 sep: 100 %');
    expect(view.getByText('Sin dato en este período.')).toBeTruthy();
    expect(view.queryByText(/↗|↘/)).toBeNull();
  });
  it('without a comparison, a period without quantities says so', async () => {
    current = [];
    const view = await open('quantity', { series: '1' });
    expect(view.getByText('Sin cantidades registradas en este período.')).toBeTruthy();
  });
  it('by weekday, each group carries the reference value with its own coverage and dates', async () => {
    reference = [dayKinds.complete('2026-09-03')];
    const view = await open('takes', { breakdown: 'weekday' }, true);
    // Both 2026-10-01 and 2026-09-03 are Thursdays.
    expect(view.getByTestId('explore-group-4').props.accessibilityLabel).toBe('Jueves: 1 toma, 1 de 1 día programado con registro. 1–5 sep: 1 toma, 1 de 1 día programado con registro');
    expect(view.getByTestId('explore-group-1').props.accessibilityLabel).toContain('1–5 sep: sin dato');
    expect(view.queryByTestId('explore-comparison-chart')).toBeNull();
  });
  it('by weekday, quantities only in the reference: this period is without data in every group', async () => {
    current = [];
    reference = [dayKinds.complete('2026-09-03')];
    const view = await open('quantity', { breakdown: 'weekday' }, true);
    expect(view.getByTestId('explore-group-4').props.accessibilityLabel).toContain('Jueves: sin dato');
    expect(view.getByTestId('explore-group-4').props.accessibilityLabel).toContain('1–5 sep: 2 cápsulas');
  });
  it('by weekday with different units there is no quantity per weekday', async () => {
    reference = [grams('2026-09-02', 5)];
    const view = await open('quantity', { breakdown: 'weekday' }, true);
    expect(view.queryByTestId('explore-bars')).toBeNull();
    expect(view.getByText(/Con más de una unidad no hay una cantidad por día de la semana/)).toBeTruthy();
  });
  it('a reference that is not complete is named by its dates', async () => {
    const { comparisonNotes } = jest.requireActual<typeof import('./explore-supplements')>('./explore-supplements');
    const notes = comparisonNotes('days', { unitsCompatible: true, commonUnits: [], onlyCurrent: [], onlyReference: [], scheduleChanged: false, currentPartial: false, referencePartial: true, samples: { current: 2, reference: 1 } }, '1–5 sep');
    expect(notes).toContain('El período de referencia (1–5 sep) no está completo.');
    expect(notes.join(' ')).not.toContain('tampoco');
  });
});

describe('selector de medidas', () => {
  const onPick = jest.fn();
  const sheet = (role?: 'split' | 'outcome') => render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <OwnlevelThemeProvider initialMode="light"><ProgressRangeProvider initialToday={TODAY}><MeasureSheet selected={null} onPick={onPick} onClose={jest.fn()} influenceRole={role} /></ProgressRangeProvider></OwnlevelThemeProvider></SafeAreaProvider>);
  const paths = () => mockRead.mock.calls.map(call => call[0].path);
  beforeEach(() => {
    mockRead.mockImplementation(async options => options.path === '/api/mobile/v1/supplements'
      ? { status: 'ok', data: { ...catalog, supplements: [supplement, { ...supplement, id: secondId, name: 'Zinc', sortOrder: 1, archivedAt: '2026-10-01T00:00:00Z' }] }, meta } : failure);
  });
  it('lists supplements, archived ones marked, and picks a measure with a key built on the id', async () => {
    const view = sheet(); await flush();
    expect(view.getByText('Magnesio')).toBeTruthy();
    expect(view.getByText('archivado')).toBeTruthy();
    expect(view.queryByTestId(`explore-choice-${key('constancy')}`)).toBeNull();
    fireEvent.press(view.getByTestId(`explore-supplement-${supplementId}`));
    fireEvent.press(view.getByTestId(`explore-choice-${key('constancy')}`));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ key: key('constancy'), label: 'Magnesio · Constancia registrada' }));
  });
  it('search finds a supplement measure without opening its row', async () => {
    const view = sheet(); await flush();
    fireEvent.changeText(view.getByLabelText('Buscar medida'), 'zinc');
    expect(view.getByTestId(`explore-choice-supplement.${secondId}.days`)).toBeTruthy();
    expect(view.queryByText('Magnesio')).toBeNull();
  });
  it('an account without supplements sees no group; a failed list is not an empty one', async () => {
    mockRead.mockImplementation(async options => options.path === '/api/mobile/v1/supplements' ? { status: 'ok', data: { ...catalog, supplements: [] }, meta } : failure);
    const empty = sheet(); await flush();
    expect(empty.queryByTestId('explore-supplements')).toBeNull();
    empty.unmount();
    mockClient = { read: mockRead, request: jest.fn() } as unknown as MobileApiClient;
    mockRead.mockImplementation(async () => failure);
    const failed = sheet(); await flush();
    expect(failed.getByTestId('explore-supplements')).toBeTruthy();
  });
  it('«Qué influye» never reads nor offers supplement measures', async () => {
    const view = sheet('outcome'); await flush();
    expect(view.queryByTestId('explore-supplements')).toBeNull();
    expect(paths()).not.toContain('/api/mobile/v1/supplements');
  });
});
