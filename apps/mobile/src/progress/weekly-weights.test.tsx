import { fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import { type ComponentProps } from 'react';
import { weeklyWeights } from '../../../../src/lib/progress/body-evolution/weekly';
import { WeeklyWeights, weeklyRows } from './weekly-weights';

jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

const w = (date: string, value: number) => ({ date, value });
// 2029-03-05 is a Monday.
const observations = [w('2029-03-05', 80), w('2029-03-07', 80.4), w('2029-03-09', 80.2), w('2029-03-12', 79.6), w('2029-03-14', 79.8), w('2029-03-16', 79.4), w('2029-03-20', 79.5), w('2029-03-26', 79)];
const period = { start: '2029-03-05', end: '2029-03-27' }, today = '2029-03-27';

function renderWeeks(props: Partial<ComponentProps<typeof WeeklyWeights>> = {}, mode: 'light' | 'dark' = 'light') {
  return render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <OwnlevelThemeProvider initialMode={mode}><WeeklyWeights observations={observations} period={period} today={today} {...props} /></OwnlevelThemeProvider>
  </SafeAreaProvider>);
}

describe('#367 fase 3: semana a semana en Cuerpo', () => {
  it('shows each closed week newest first, with its median, its dates and the change from the week right before', () => {
    const rows = weeklyRows(weeklyWeights(observations, period, today), today);
    expect(rows.map(row => [row.label, row.value])).toEqual([['Semana 19–25 mar', 'Sin mediana'], ['Semana 12–18 mar', 'Mediana 79,6 kg'], ['Semana 5–11 mar', 'Mediana 80,2 kg']]);
    expect(rows[1]!.detail).toBe('3 pesajes: lun 12, mié 14, vie 16 · ↘ 0,6 kg frente a la semana anterior');
    expect(rows[0]!.detail).toBe('1 pesaje: mar 20 · No se puede calcular el cambio: esta semana tiene menos de 3 pesajes');
    expect(rows[2]!.detail).toBe('3 pesajes: lun 5, mié 7, vie 9');
  });
  it('tells a change that could not be computed from two equal medians (#415)', () => {
    // Week of the 5th: three weigh-ins, median 80. Week of the 12th: same median. Week of the 19th: only two.
    const equal = [w('2029-03-05', 79.8), w('2029-03-07', 80), w('2029-03-09', 80.2), w('2029-03-12', 80.1), w('2029-03-14', 80), w('2029-03-16', 79.9), w('2029-03-19', 80), w('2029-03-21', 80)];
    const rows = weeklyRows(weeklyWeights(equal, { start: '2029-03-05', end: '2029-03-25' }, '2029-03-27'), '2029-03-27');
    const insufficient = rows.find(row => row.key === '2029-03-19')!, same = rows.find(row => row.key === '2029-03-12')!;
    expect(same.value).toBe('Mediana 80 kg');
    expect(same.detail).toMatch(/· = 0 kg, igual que la semana anterior$/);
    expect(insufficient.value).toBe('Sin mediana');
    expect(insufficient.detail).toMatch(/· No se puede calcular el cambio: esta semana tiene menos de 3 pesajes$/);
    // Neither borrows the other's words.
    expect(insufficient.detail).not.toMatch(/0 kg|igual|sin cambio/);
    expect(same.detail).not.toMatch(/No se puede|sin cambio/);
  });
  it('says what is left out and never judges the change', () => {
    const view = renderWeeks();
    expect(view.getByText(/1 pesaje del período queda fuera por caer en una semana incompleta o en curso/)).toBeTruthy();
    expect(view.queryByText(/mejor|peor|bien|mal|déficit|superávit/i)).toBeNull();
    expect(view.getByRole('button', { name: 'Semana 12–18 mar. Mediana 79,6 kg. 3 pesajes. 0,6 kg menos que la semana anterior' })).toBeTruthy();
    expect(view.getByText('↘ 0,6 kg')).toBeTruthy();
  });
  it('says there is no whole closed week rather than showing an empty chart', () => {
    const view = renderWeeks({ observations: [w('2029-03-26', 79)], period: { start: '2029-03-26', end: '2029-03-27' } });
    expect(view.getByTestId('body-weekly-empty')).toBeTruthy();
  });
  it.each(['light', 'dark'] as const)('reveals exact records and reports the expanded state in %s mode', mode => {
    const view = renderWeeks({ observations: [...observations, w('2029-03-22', 79.55), w('2029-03-23', 0)], compactMethod: true }, mode);
    const name = 'Semana 19–25 mar. Sin mediana. 2 pesajes';
    expect(view.queryByLabelText(/22 de marzo de 2029, 79,55 kg/)).toBeNull();
    fireEvent.press(view.getByRole('button', { name, expanded: false }));
    expect(view.getByRole('button', { name, expanded: true })).toBeTruthy();
    expect(view.getByLabelText(/20 de marzo de 2029, 79,5 kg/)).toBeTruthy();
    expect(view.getByLabelText(/22 de marzo de 2029, 79,55 kg/)).toBeTruthy();
    expect(view.queryByLabelText(/23 de marzo de 2029/)).toBeNull();
    expect(view.getAllByText(/La mediana requiere al menos 3 pesajes/)).toHaveLength(1);
    fireEvent.press(view.getByRole('button', { name, expanded: true }));
    expect(view.queryByLabelText(/22 de marzo de 2029/)).toBeNull();
    expect(view.getByRole('button', { name, expanded: false })).toBeTruthy();
  });
  it('keeps an empty week visible without comparing across it and excludes partial and ongoing weeks', () => {
    const view = renderWeeks({
      period: { start: '2029-02-27', end: '2029-04-08' }, today: '2029-04-04', compactMethod: true,
      observations: [w('2029-03-02', 85), ...observations.filter(row => row.date !== '2029-03-20'),
        w('2029-03-28', 79), w('2029-03-30', 79), w('2029-04-02', 78), w('2029-04-03', 78), w('2029-04-04', 78)],
    });
    expect(view.getByLabelText('Semana 19–25 mar. Sin mediana. Sin pesajes')).toBeTruthy();
    expect(view.queryByRole('button', { name: /Semana 19–25 mar/ })).toBeNull();
    expect(view.getByRole('button', { name: 'Semana 26 mar – 1 abr. Mediana 79 kg. 3 pesajes' })).toBeTruthy();
    expect(view.getAllByText(/^[↗↘=]/).map(node => node.props.children)).toEqual(['↘ 0,6 kg']);
    expect(view.queryByText('Semana 2–8 abr')).toBeNull();
    expect(view.getByText(/4 pesajes del período quedan fuera/)).toBeTruthy();
  });
  it('shows 0 kg for an actual equality between consecutive medians', () => {
    const view = renderWeeks({ observations: observations.map(row => ({ ...row, value: 80 })) });
    expect(view.getByText('= 0 kg')).toBeTruthy();
    expect(view.getByRole('button', { name: /Semana 12–18 mar.*Igual que la semana anterior, 0 kg de diferencia/ })).toBeTruthy();
    expect(view.getByRole('button', { name: 'Semana 19–25 mar. Sin mediana. 1 pesaje' })).toBeTruthy();
  });
});
