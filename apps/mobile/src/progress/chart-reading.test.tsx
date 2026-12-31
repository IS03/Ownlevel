import { act, fireEvent, render } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { expect, it, jest } from '@jest/globals';
import { StyleSheet, View } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import { ChartReadout, type ChartReading } from './chart-reading';
import { ComparisonChart } from './comparison-chart';
import { ChartBar } from './chart-marks';
import { FittedChart } from './fitted-chart';
import { TrainingTimingColumns } from './training-times-chart';
import { PeriodChart } from './period-chart';
import { haptics } from '@/platform/haptics';
import type { ProgressSpark } from '@/api/progress';
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() } }));
const readings: ChartReading[] = [
  { title: 'Período completo', value: '2,07 L', detail: 'Promedio diario · 29 días con dato' },
  { title: '5–11 nov', value: '1,93 L', detail: 'Promedio semanal · 7 días con dato' },
];
it.each(['row', 'inline'] as const)('reserves the largest real reading, keeps measuring copies hidden and clears explicitly (%s)', async clearPresentation => {
  const clear = jest.fn();
  const tree = (selected: boolean) => <OwnlevelThemeProvider><ChartReadout reading={readings[selected ? 1 : 0]} candidates={readings} testID="readout" clearPresentation={clearPresentation} onClear={selected ? clear : undefined} /></OwnlevelThemeProvider>;
  const view = render(tree(false)); await act(async () => {});
  const measurements = view.UNSAFE_getAllByType(View).filter(node => node.props.onLayout && StyleSheet.flatten(node.props.style)?.position === 'absolute');
  measurements.forEach((node, i) => fireEvent(node, 'layout', { nativeEvent: { layout: { height: 100 + i * 20 } } }));
  const reserved = () => StyleSheet.flatten(view.getByTestId('readout-reserve').props.style).minHeight;
  const before = reserved();
  expect(before).toBeGreaterThanOrEqual(120);
  expect(view.queryByText('1,93 L')).toBeNull();
  view.rerender(tree(true));
  expect(reserved()).toBe(before);
  expect(view.getByText('1,93 L')).toBeTruthy();
  expect(view.queryByText('2,07 L')).toBeNull();
  fireEvent.press(view.getByRole('button', { name: 'Quitar selección del gráfico' }));
  expect(clear).toHaveBeenCalledTimes(1);
});
it('scrubs real points after a hold, ignores repeated coordinates, and does not toggle again on release', () => {
  const selected = jest.fn();
  const view = render(<OwnlevelThemeProvider><FittedChart mode="bars" selectedKey={null} onSelect={selected} testID="scrub"
    range={{ start: '2026-11-01', end: '2026-11-03' }} points={[1, 2, 3].map(n => ({ key: `${n}`, start: `2026-11-0${n}`, end: `2026-11-0${n}`, value: n, text: `${n} L` }))} /></OwnlevelThemeProvider>);
  const plot = view.getByTestId('scrub-plot');
  fireEvent(plot, 'pressIn'); fireEvent(plot, 'longPress', { nativeEvent: { locationX: 16 } });
  fireEvent(plot, 'touchMove', { nativeEvent: { locationX: 150 } }); fireEvent(plot, 'touchMove', { nativeEvent: { locationX: 150 } });
  fireEvent(plot, 'pressOut'); fireEvent.press(plot, { nativeEvent: { locationX: 150 } });
  expect(selected.mock.calls).toEqual([['1'], ['2']]);
});
it('draws signed comparison bars from the shared zero baseline', () => {
  const range = { start: '2026-11-01', end: '2026-11-01' };
  const spark = { current: [{ ...range, value: 10 }], reference: [{ ...range, value: -10 }] } as ProgressSpark;
  const view = render(<OwnlevelThemeProvider><ComparisonChart spark={spark} current={range} reference={range} mode="bars" unit="series" testID="comparison" selection={null} onSelect={jest.fn()} /></OwnlevelThemeProvider>);
  const bars = view.UNSAFE_getAllByType(ChartBar);
  expect(bars[0].props.height).toBeGreaterThan(0);
  expect(bars[0].props.height).toBe(bars[1].props.height);
  expect(bars[0].props.negative).toBe(true); expect(bars[1].props.negative).toBe(false);
});

/** A sideways drag over a plot, as the native recognizer reports it. */
const drag = (id: string, ...xs: number[]) => act(() => { fireGestureHandler(getByGestureTestId(id),
  [{ state: State.BEGAN, x: xs[0] }, ...xs.map(x => ({ state: State.ACTIVE, x })), { state: State.END, x: xs.at(-1) }]); });
const days = [1, 2, 3].map(n => ({ key: `${n}`, start: `2026-11-0${n}`, end: `2026-11-0${n}`, value: n === 2 ? null : n, text: `${n} L` }));

it('#814 · D5: dragging reads the nearest point once each, keeps the last one and never clears the one already selected', () => {
  const selected = jest.fn();
  render(<OwnlevelThemeProvider><FittedChart mode="bars" selectedKey="1" onSelect={selected} testID="drag" range={{ start: '2026-11-01', end: '2026-11-03' }} points={days} /></OwnlevelThemeProvider>);
  jest.mocked(haptics.selection).mockClear();
  drag('drag-scrub', 16, 16, 150, 150, 290);
  expect(selected.mock.calls).toEqual([['2'], ['3']]);
  // Both points in the same instant: one tap under the finger, not a buzz (#1047).
  expect(haptics.selection).toHaveBeenCalledTimes(1);
});
it('#1047: points read apart in time are felt one by one', () => {
  const now = jest.spyOn(Date, 'now');
  render(<OwnlevelThemeProvider><FittedChart mode="bars" selectedKey="1" onSelect={jest.fn()} testID="slow" range={{ start: '2026-11-01', end: '2026-11-03' }} points={days} /></OwnlevelThemeProvider>);
  jest.mocked(haptics.selection).mockClear();
  let time = 10_000; now.mockImplementation(() => (time += 200));
  drag('slow-scrub', 16, 150, 290);
  now.mockRestore();
  expect(haptics.selection).toHaveBeenCalledTimes(2);
});
it('#1047: the point being read is marked by its date, with a ring only where there is a value', () => {
  const tree = (selectedKey: string | null) => <OwnlevelThemeProvider><FittedChart mode="dots" selectedKey={selectedKey} onSelect={jest.fn()} testID="mark" range={{ start: '2026-11-01', end: '2026-11-03' }} points={days} /></OwnlevelThemeProvider>;
  const view = render(tree(null)), part = (id: string) => view.queryByTestId(id, { includeHiddenElements: true });
  expect(part('mark-cursor')).toBeNull();
  view.rerender(tree('3')); expect(part('mark-cursor')).toBeTruthy(); expect(part('mark-cursor-ring')).toBeTruthy();
  view.rerender(tree('2')); expect(part('mark-cursor')).toBeTruthy(); expect(part('mark-cursor-ring')).toBeNull();
});
it('#1047: the dates under a plot end where the plot ends, not under the room kept for its values', () => {
  const dims = jest.spyOn(jest.requireActual<typeof import('react-native')>('react-native'), 'useWindowDimensions').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
  const tree = (showExtrema: boolean) => <OwnlevelThemeProvider><FittedChart mode="dots" showExtrema={showExtrema} selectedKey="3" onSelect={jest.fn()} testID="axis" range={{ start: '2026-11-01', end: '2026-11-03' }} points={days} /></OwnlevelThemeProvider>;
  const view = render(tree(false)), margin = () => StyleSheet.flatten(view.getByTestId('axis-axis').props.style).marginRight;
  const last = () => StyleSheet.flatten(view.getByTestId('axis-cursor', { includeHiddenElements: true }).props.style).left as number;
  expect(margin()).toBe(0); const free = last();
  view.rerender(tree(true));
  expect(margin()).toBeGreaterThan(0); expect(margin()).toBe(free - last());
  dims.mockRestore();
});
it('#1047: dragging over the hours previews them here and chooses once, on release', () => {
  const choose = jest.fn();
  const view = render(<OwnlevelThemeProvider><TrainingTimingColumns testID="hours" prefix="hour" label="Horas" caption="Hora de inicio" selected={null} onSelect={choose}
    items={[1, 2, 3].map(n => ({ label: `${n}`, value: n, spoken: `Franja ${n}` }))} /></OwnlevelThemeProvider>);
  // Three columns across the 750 pt of the test window.
  drag('hours-scrub', 10, 375, 740);
  expect(choose.mock.calls).toEqual([[2]]);
  expect(view.getByText('Hora de inicio')).toBeTruthy();
});
it('#814 · D5: period buckets are read by dragging only where they can be inspected', () => {
  const selected = jest.fn();
  const points = days.map(p => ({ key: p.key, label: p.key, value: p.value, text: p.text }));
  const view = render(<OwnlevelThemeProvider><PeriodChart testID="period" mode="bars" points={points} inspection={{ selectedKey: null, onSelect: selected }} /></OwnlevelThemeProvider>);
  drag('period-scrub', 10, 150, 299, 900);
  expect(selected.mock.calls).toEqual([['1'], ['2'], ['3']]);
  view.unmount(); selected.mockClear();
  render(<OwnlevelThemeProvider><PeriodChart testID="plain" mode="bars" points={points} /></OwnlevelThemeProvider>);
  drag('plain-scrub', 10, 150);
  expect(selected).not.toHaveBeenCalled();
});
it('#814 · D5: a comparison lane is read by dragging, each on its own dates', () => {
  const range = { start: '2026-11-01', end: '2026-11-02' }, selected = jest.fn();
  const day = (date: string, value: number) => ({ start: date, end: date, value });
  const spark = { current: [day(range.start, 10), day(range.end, 20)], reference: [day(range.start, 5)] } as ProgressSpark;
  render(<OwnlevelThemeProvider><ComparisonChart spark={spark} current={range} reference={range} mode="bars" unit="series" testID="lanes" selection={null} onSelect={selected} /></OwnlevelThemeProvider>);
  drag('lanes-current-scrub', 0, 280);
  expect(selected.mock.calls).toEqual([['current:2026-11-01:2026-11-01'], ['current:2026-11-02:2026-11-02']]);
});
