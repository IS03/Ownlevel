import { fireEvent, render, within } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { Dimensions, Modal, StyleSheet } from 'react-native';
import { darkColors, lightColors, OwnlevelThemeProvider, typography } from '@/design-system';
import type { ProgressBody, ProgressBodyMetric } from '@/api/progress';
import { BodyJournal, BodyRecordComparison, BodyZones, bodyDatePair, bodyDates } from './body-atlas';
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockPush = jest.fn(), mockSetParams = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, setParams: mockSetParams }) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() }, triggerHaptic: jest.fn() }));
const obs = (date: string, value: number) => ({ date, value, imported: false, provenanceLabel: 'Registro manual' });
const metric = (key: string, label: string, observations: ProgressBodyMetric['observations']): ProgressBodyMetric => ({
  key, label, unit: key === 'body.weight' ? 'kg' : 'cm', latest: observations.at(-1) ?? null,
  first: observations[0] ?? null, last: observations.at(-1) ?? null, change: null, referenceChange: null,
  trend: 'unavailable', confidence: 'limited', observations, referenceCount: 0, comparison: { status: 'insufficient_data', reason: 'previous_period_empty' },
});
const weight = metric('body.weight', 'Peso', [obs('2026-11-01', 72), obs('2026-11-18', 71.8)]);
const waist = metric('body.waist', 'Cintura', [obs('2026-11-08', 80)]);
const data: ProgressBody = { metrics: [weight, waist], today: '2026-11-18', period: { start: '2026-10-20', end: '2026-11-18', preset: '30', days: 30, previousStart: '2026-09-20', previousEnd: '2026-10-19', bucket: 'week', includesToday: true }, excludedSuspect: 1 };
const wrap = (children: React.ReactNode, mode: 'light' | 'dark' = 'light') => render(<OwnlevelThemeProvider initialMode={mode}>{children}</OwnlevelThemeProvider>);

describe('Body atlas data truth', () => {
  it('never carries a measure to a date without a record, and compares only exact valid pairs', () => {
    expect(bodyDatePair(waist, '2026-11-01', '2026-11-18')).toEqual({ first: null, last: null, change: null });
    expect(bodyDatePair(weight, '2026-11-01', '2026-11-18').change).toBeCloseTo(-0.2);
    expect(bodyDatePair(weight, '2026-11-18', '2026-11-18').change).toBeNull();
    expect(bodyDates([metric('body.weight', 'Peso', [obs('2026-11-01', 0), obs('2026-11-02', -2), obs('2026-11-03', NaN)])])).toEqual([]);
  });
  it.each(['light', 'dark'] as const)('keeps every zone discoverable and uses actual per-field dates in %s mode', mode => {
    const view = wrap(<BodyZones data={data} />, mode);
    expect(view.getByRole('button', { name: /Tronco. Cintura, 80 cm, 8 nov 2026/ })).toBeTruthy();
    expect(view.getByRole('button', { name: /Brazo izquierdo, sin registro válido/ })).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: /Tronco. Cintura, 80 cm,/ }));
    expect(view.getByRole('button', { name: /Cadera, sin registro válido/ })).toBeTruthy();
  });
  it('shows missing exact dates in comparison without borrowing the latest waist value', () => {
    const view = wrap(<BodyRecordComparison metrics={data.metrics} />);
    fireEvent.press(view.getByRole('button', { name: 'Comparar dos registros' }));
    expect(view.getByText('1 medida con dato en ambas fechas.')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Ver medidas sin dato para comparar (1)' }));
    expect(view.getByText('Sin registro → Sin registro')).toBeTruthy();
    expect(view.queryByText('80 cm')).toBeNull();
  });
  it('says once that measures vary, keeps the weekly pace to weight and points to a longer period for single-date measures', () => {
    const view = wrap(<BodyRecordComparison metrics={data.metrics} />);
    fireEvent.press(view.getByRole('button', { name: 'Comparar dos registros' }));
    expect(view.getByText('Tus medidas tienen una sola fecha en este período. Para compararlas, elegí un período más largo.')).toBeTruthy();
    expect(view.getByText('72 kg → 71,8 kg')).toBeTruthy();
    expect(view.queryByText(/por semana/)).toBeNull();
    view.unmount();
    const chest = metric('body.chest', 'Pecho', [obs('2026-10-01', 95), obs('2026-10-29', 96)]);
    const hip = metric('body.hip', 'Cadera', [obs('2026-10-01', 90), obs('2026-10-29', 90)]);
    const long = wrap(<BodyRecordComparison metrics={[metric('body.weight', 'Peso', [obs('2026-10-01', 70), obs('2026-10-29', 72)]), chest, hip]} />);
    fireEvent.press(long.getByRole('button', { name: 'Comparar dos registros' }));
    expect(long.getAllByText(/variar algunos milímetros/)).toHaveLength(1);
    expect(long.getByText('70 kg → 72 kg · ≈ ↗ 0,5 kg por semana')).toBeTruthy();
    expect(long.getByText('90 cm → 90 cm')).toBeTruthy();
    expect(long.getByText('28 días entre registros.')).toBeTruthy();
  });
  it.each(['light', 'dark'] as const)('groups exact dates and opens their originals in %s mode', mode => {
    const chest = metric('body.chest', 'Pecho', [obs('2026-11-08', 95), obs('2026-11-18', 96)]);
    const hip = metric('body.hip', 'Cadera', [obs('2026-11-18', 91), obs('2026-11-07', 0), obs('2026-11-19', 92)]);
    const view = wrap(<BodyJournal data={{ ...data, metrics: [waist, weight, chest, hip] }} />, mode);
    expect(view.getAllByTestId(/^body-journal-day-/).map(row => row.props.testID)).toEqual([
      'body-journal-day-2026-11-18', 'body-journal-day-2026-11-08', 'body-journal-day-2026-11-01',
    ]);
    expect(view.getByRole('button', { name: '18 nov 2026, Peso 71,8 kg, Pecho · 96 cm, Cadera · 91 cm' })).toBeTruthy();
    expect(view.getByRole('button', { name: '1 nov 2026, Peso 72 kg' })).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: '8 nov 2026, Cintura · 80 cm, Pecho · 95 cm' }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/progress/body', params: { date: '2026-11-08', bodyChartReturn: '1', bodyChartMetric: '', bodyChartSection: 'journal' } });
    expect(view.getByText(/1 medición sospechosa no cuenta/)).toBeTruthy();
    expect(view.getByRole('button', { name: 'Ver historial y registros originales' })).toBeTruthy();
  });
  it('keeps access to originals in a journal without valid records', () => {
    const view = wrap(<BodyJournal data={{ ...data, metrics: [] }} />);
    expect(view.getByText('No hay registros válidos en este período.')).toBeTruthy();
    expect(view.queryAllByTestId(/^body-journal-day-/)).toHaveLength(0);
    fireEvent.press(view.getByRole('button', { name: 'Ver historial y registros originales' }));
    expect(mockPush).toHaveBeenLastCalledWith('/(tabs)/progress/body');
  });
  it('keeps a long cuaderno bounded and reveals older days on demand', () => {
    const points = [
      ...Array.from({ length: 12 }, (_, i) => obs(`2026-10-${i + 20}`, 72)),
      ...Array.from({ length: 18 }, (_, i) => obs(`2026-11-${String(i + 1).padStart(2, '0')}`, 72)),
    ];
    const view = wrap(<BodyJournal data={{ ...data, metrics: [metric('body.weight', 'Peso', points)] }} />);
    expect(view.queryByText('20 oct 2026')).toBeNull();
    expect(view.getAllByTestId(/^body-journal-day-/)).toHaveLength(20);
    fireEvent.press(view.getByRole('button', { name: 'Ver más días del período' }));
    expect(view.getByText('20 oct 2026')).toBeTruthy();
    expect(view.getAllByTestId(/^body-journal-day-/)).toHaveLength(30);
    expect(view.queryByRole('button', { name: 'Ver más días del período' })).toBeNull();
  });
  it('stacks zone cards for Dynamic Type', () => {
    const initial = Dimensions.get('window');
    Dimensions.set({ window: { ...initial, fontScale: 2 }, screen: Dimensions.get('screen') });
    try {
      const view = wrap(<BodyZones data={data} />);
      expect(StyleSheet.flatten(view.getByTestId('body-zone-Tronco').props.style).width).toBe('100%');
    } finally { Dimensions.set({ window: initial, screen: Dimensions.get('screen') }); }
  });
});

describe('Weight comparison summary', () => {
  it.each([
    { mode: 'light', end: 72.45, direction: 'Subió', delta: '↗ 2,2 kg', amount: '2,2 kg', pace: '↗ 0,55 kg', color: lightColors.text },
    { mode: 'dark', end: 68.25, direction: 'Bajó', delta: '↘ 2 kg', amount: '2 kg', pace: '↘ 0,5 kg', color: darkColors.text },
    { mode: 'dark', end: 70.25, direction: 'Sin cambio', delta: '= 0 kg', amount: '0 kg', pace: null, color: darkColors.text },
  ] as const)('uses a neutral $direction reading in $mode', ({ mode, end, direction, delta, amount, pace, color }) => {
    const weights = metric('body.weight', 'Peso', [obs('2026-10-01', 70.25), obs('2026-10-09', 71.25), obs('2026-10-29', end)]);
    const view = wrap(<BodyRecordComparison metrics={[weights]} />, mode);
    expect(view.queryByTestId('body-weight-comparison-summary')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Comparar dos pesajes' }));
    const summary = within(view.getByTestId('body-weight-comparison-summary'));
    expect(summary.getByLabelText(`${direction}. ${amount}`)).toBeTruthy();
    expect(summary.getByText(direction)).toBeTruthy();
    expect(summary.getByText(delta)).toHaveStyle({ color, fontSize: typography.title1.fontSize, fontVariant: ['tabular-nums'] });
    expect(summary.getByLabelText('Desde, 1 oct 2026, 70,25 kg')).toBeTruthy();
    const last = summary.getByLabelText(/^Hasta, 29 oct 2026,/);
    expect(within(last).getByText('29 oct 2026')).toBeTruthy();
    expect(within(last).getByText(`${String(end).replace('.', ',')} kg`)).toBeTruthy();
    expect(summary.queryByText('71,25 kg')).toBeNull();
    expect(summary.getByText('28 días entre pesajes')).toBeTruthy();
    if (pace) {
      expect(summary.getByText(`Ritmo equivalente · ≈ ${pace} por semana`)).toHaveStyle({ fontSize: typography.footnote.fontSize });
    } else {
      expect(summary.queryByText(/por semana/)).toBeNull();
    }
  });

  it('keeps interval-short copy and weekly reference separate from the exact daily weights', () => {
    const weights = metric('body.weight', 'Peso', [obs('2026-10-01', 70.25), obs('2026-10-02', 69.75)]);
    const view = wrap(<BodyRecordComparison metrics={[weights]} today="2026-10-03" />);
    fireEvent.press(view.getByRole('button', { name: 'Comparar dos pesajes' }));
    expect(view.getByText('1 día entre pesajes · intervalo corto')).toBeTruthy();
    expect(view.queryByText(/por semana/)).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Peso semanal de referencia' }));
    expect(view.getByText(/dos semanas distintas, completas y cerradas/)).toBeTruthy();
    expect(view.getByLabelText('Desde, 1 oct 2026, 70,25 kg')).toBeTruthy();
    expect(view.getByLabelText('Hasta, 2 oct 2026, 69,75 kg')).toBeTruthy();
  });

  it('stacks both endpoints with Dynamic Type and keeps their dates and weights readable', () => {
    const initial = Dimensions.get('window');
    Dimensions.set({ window: { ...initial, fontScale: 2 }, screen: Dimensions.get('screen') });
    try {
      const view = wrap(<BodyRecordComparison metrics={[weight]} />);
      fireEvent.press(view.getByRole('button', { name: 'Comparar dos pesajes' }));
      const endpoints = view.getByTestId('body-weight-comparison-endpoints');
      expect(endpoints).toHaveStyle({ flexDirection: 'column' });
      expect(within(endpoints).getByLabelText('Desde, 1 nov 2026, 72 kg')).toBeTruthy();
      expect(within(endpoints).getByLabelText('Hasta, 18 nov 2026, 71,8 kg')).toBeTruthy();
      expect(within(endpoints).getByText('71,8 kg').props.numberOfLines).toBeUndefined();
    } finally {
      Dimensions.set({ window: initial, screen: Dimensions.get('screen') });
    }
  });
});

describe('Body record dates', () => {
  it.each([{ observations: [] }, { observations: [obs('2026-01-10', 71)] }])('requires two distinct valid dates to offer a comparison ($observations.length)', ({ observations }) => {
    const view = wrap(<BodyRecordComparison metrics={[metric('body.weight', 'Peso', observations)]} />);
    expect(view.getByText('Necesitás registros en dos fechas distintas para comparar.')).toBeTruthy();
    expect(view.queryByRole('button', { name: 'Comparar dos pesajes' })).toBeNull();
  });

  const acrossYears = [
    obs('2025-12-29', 70), obs('2026-01-10', 71), obs('2026-03-04', 72), obs('2026-03-08', 0), obs('2026-03-19', 73),
  ];
  const comparison = (observations = acrossYears) => <OwnlevelThemeProvider initialMode="dark">
    <BodyRecordComparison metrics={[metric('body.weight', 'Peso', observations)]} />
  </OwnlevelThemeProvider>;
  const button = (view: ReturnType<typeof render>, name: string | RegExp) => view.getByRole('button', { name });

  it('skips months without records, distinguishes disabled dates and applies an exact endpoint after dismissal', () => {
    const view = render(comparison());
    fireEvent.press(button(view, 'Comparar dos pesajes'));
    fireEvent.press(button(view, /^Desde,/));
    expect(view.getByText('Diciembre 2025')).toBeTruthy();
    expect(view.getByText('29 dic 2025 · 70 kg')).toBeTruthy();
    expect(button(view, '29 de diciembre de 2025, con registro').props.accessibilityState.selected).toBe(true);
    expect(button(view, 'Mes anterior')).toBeDisabled();
    fireEvent.press(button(view, 'Mes siguiente'));
    expect(view.getByText('Enero 2026')).toBeTruthy();
    fireEvent.press(button(view, 'Mes siguiente'));
    expect(view.getByText('Marzo 2026')).toBeTruthy();
    expect(button(view, 'Mes siguiente')).toBeDisabled();
    expect(button(view, '8 de marzo de 2026, sin registro')).toBeDisabled();
    expect(button(view, '19 de marzo de 2026, registro no elegible')).toBeDisabled();
    fireEvent.press(button(view, '4 de marzo de 2026, con registro'));
    expect(view.getByText('4 mar 2026 · 72 kg')).toBeTruthy();
    fireEvent.press(button(view, 'Confirmar fecha desde'));
    expect(button(view, 'Desde, 29 dic 2025')).toBeTruthy();
    expect(view.getByLabelText('Desde, 29 dic 2025, 70 kg', { includeHiddenElements: true })).toBeTruthy();
    fireEvent(view.UNSAFE_getByType(Modal), 'dismiss');
    expect(button(view, 'Desde, 4 mar 2026')).toBeTruthy();
    expect(button(view, 'Hasta, 19 mar 2026')).toBeTruthy();
    expect(view.getByLabelText('Desde, 4 mar 2026, 72 kg')).toBeTruthy();
    expect(view.getByText('↗ 1 kg')).toBeTruthy();
    expect(view.queryByTestId('progress-range-calendar')).toBeNull();
    fireEvent.press(button(view, /^Hasta,/));
    expect(button(view, '4 de marzo de 2026, registro no elegible')).toBeDisabled();
  });

  it('keeps the prior endpoint on cancel and rejects a draft removed by a new reading', () => {
    const view = render(comparison());
    fireEvent.press(button(view, 'Comparar dos pesajes'));
    fireEvent.press(button(view, /^Hasta,/));
    fireEvent.press(button(view, '4 de marzo de 2026, con registro'));
    fireEvent.press(button(view, 'Cerrar Hasta sin cambiar'));
    fireEvent(view.UNSAFE_getByType(Modal), 'dismiss');
    expect(button(view, 'Hasta, 19 mar 2026')).toBeTruthy();

    fireEvent.press(button(view, /^Hasta,/));
    fireEvent.press(button(view, '4 de marzo de 2026, con registro'));
    view.rerender(comparison(acrossYears.filter(point => point.date !== '2026-03-04')));
    expect(button(view, 'Confirmar fecha hasta')).toBeDisabled();
    expect(button(view, '4 de marzo de 2026, sin registro')).toBeDisabled();
    fireEvent.press(view.getByLabelText('Descartar fecha hasta', { includeHiddenElements: true }));
    fireEvent(view.UNSAFE_getByType(Modal), 'dismiss');
    expect(button(view, 'Hasta, 19 mar 2026')).toBeTruthy();
  });

  it('keeps the heading and close controls outside the scrollable calendar at large text sizes', () => {
    const initial = Dimensions.get('window');
    Dimensions.set({ window: { ...initial, fontScale: 2 }, screen: Dimensions.get('screen') });
    try {
      const view = render(comparison());
      fireEvent.press(button(view, 'Comparar dos pesajes'));
      fireEvent.press(button(view, /^Desde,/));
      const calendar = within(view.getByTestId('body-date-scroll'));
      expect(calendar.queryByLabelText('Cerrar Desde sin cambiar')).toBeNull();
      expect(button(view, 'Cerrar Desde sin cambiar')).toBeTruthy();
      expect(StyleSheet.flatten(calendar.getByRole('button', { name: '29 de diciembre de 2025, con registro' }).props.style).height).toBeGreaterThanOrEqual(88);
    } finally {
      Dimensions.set({ window: initial, screen: Dimensions.get('screen') });
    }
  });

  it('can preview an existing weight without making weight-only dates eligible for a measure', () => {
    const dates = metric('body.waist', 'Cintura', [obs('2026-03-04', 81), obs('2026-03-19', 80)]);
    const weighIns = metric('body.weight', 'Peso', [...acrossYears, obs('2026-03-06', 72.2)]);
    const view = wrap(<BodyRecordComparison metrics={[dates]} weightMetric={weighIns} />);
    fireEvent.press(button(view, 'Comparar dos registros'));
    fireEvent.press(button(view, /^Desde,/));
    expect(view.getByText('4 mar 2026 · 72 kg')).toBeTruthy();
    expect(button(view, '6 de marzo de 2026, sin registro')).toBeDisabled();
  });
});
