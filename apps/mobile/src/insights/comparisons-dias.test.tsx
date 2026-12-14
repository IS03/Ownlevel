import { fireEvent, render, within } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { Rect } from 'react-native-svg';
import { OwnlevelThemeProvider } from '@/design-system';
import { DivergingRow, SessionChart } from './comparison-parts';
import { foodFacts } from './comparison-change';

/** Días más claros: the chart of sessions and the bar against each day's target. Fictitious values only. */
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() }, triggerHaptic: jest.fn() }));
const sessions = [
  { sessionId: 'c', date: '2026-11-17', label: 'PULL', routine: 'PULL', pct: -2 },
  { sessionId: 'b', date: '2026-11-14', label: 'PULL', routine: 'PULL', pct: null },
  { sessionId: 'a', date: '2026-11-10', label: 'PULL', routine: 'PULL', pct: 3 },
];
const wrap = (node: React.ReactElement) => render(<OwnlevelThemeProvider initialMode="light">{node}</OwnlevelThemeProvider>);

describe('cambio por ejercicio', () => {
  it.each<[number, string, number, number]>([[50, '+50 %', 44, 48], [-12.5, '−12,5 %', 22, 26], [0.01, '+<0,1 %', 4, 48]])(
    'prints %s with a readable unit and keeps the diverging mark within the scale',
    (pct, label, width, x) => {
      const onPress = jest.fn();
      const view = wrap(<DivergingRow name="Sentadilla" change={{ kind: 'pct', pct }} spoken="Sentadilla, cambio medido" onPress={onPress} />);
      expect(view.getByText(label)).toBeTruthy();
      expect(view.UNSAFE_getByType(Rect).props).toMatchObject({ x, width });
      const row = view.getByRole('button', { name: /^Sentadilla, cambio medido/ });
      expect(row.props.accessibilityLabel.includes('tope')).toBe(Math.abs(pct) > 25);
      expect(Boolean(view.queryByText('Barra al tope: 25 %'))).toBe(Math.abs(pct) > 25);
      fireEvent.press(row);
      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );
  it('distinguishes measured zero, a load step, and unavailable comparisons', () => {
    const view = wrap(<>
      <DivergingRow name="Remo" change={{ kind: 'pct', pct: 0 }} spoken="Remo, 0 por ciento" onPress={jest.fn()} />
      <DivergingRow name="Press" change={{ kind: 'load', up: false }} spoken="Press, bajó el peso" onPress={jest.fn()} />
      <DivergingRow name="Sentadilla" change={{ kind: 'none', text: 'Sin comparar' }} spoken="Sentadilla, sin comparar" onPress={jest.fn()} />
    </>);
    expect(view.getByText('0 %')).toBeTruthy();
    expect(view.getByText('↓ Peso')).toBeTruthy();
    expect(view.getByText('Sin comparar')).toBeTruthy();
    expect(view.UNSAFE_queryByType(Rect)).toBeNull();
  });
  it('stacks and keeps the full name and percentage with large text in dark mode', () => {
    const dimensions = jest.spyOn(jest.requireActual<typeof import('react-native')>('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 320, height: 700, scale: 3, fontScale: 2 });
    try {
      const view = render(<OwnlevelThemeProvider initialMode="dark">
        <DivergingRow name="Sentadilla con barra y pausa en el fondo" change={{ kind: 'pct', pct: 1200 }}
          spoken="Sentadilla, subió 1200 por ciento" onPress={jest.fn()} />
      </OwnlevelThemeProvider>);
      const row = view.getByRole('button');
      expect(StyleSheet.flatten(row.props.style)).toMatchObject({ flexDirection: 'column' });
      expect(view.getByText('Sentadilla con barra y pausa en el fondo').props.numberOfLines).toBeUndefined();
      expect(view.getByText(/^\+1[.\s]?200 %$/).props.numberOfLines).toBeUndefined();
    } finally { dimensions.mockRestore(); }
  });
});

describe('gráfico de sesiones', () => {
  it('draws the oldest first, says a session without a change as such, and chooses with a tap', () => {
    const onSelect = jest.fn(), onEarlier = jest.fn();
    const view = wrap(<SessionChart sessions={sessions} selected="c" onSelect={onSelect} onEarlier={onEarlier} />);
    const bars = within(view.getByTestId('comparisons-session-strip')).getAllByTestId(/^comparisons-strip-/);
    expect(bars.map(bar => bar.props.testID)).toEqual(['comparisons-strip-a', 'comparisons-strip-b', 'comparisons-strip-c']);
    expect(view.getByLabelText(/14 nov: sin cambio medido$/)).toBeTruthy();
    expect(view.getByRole('button', { selected: true }).props.accessibilityLabel).toMatch(/17 nov: −2 %$/);
    fireEvent.press(view.getByTestId('comparisons-strip-a'));
    expect(onSelect).toHaveBeenCalledWith(sessions[2]);
    // Earlier sessions are read only on a tap.
    fireEvent.press(view.getByTestId('comparisons-earlier'));
    expect(onEarlier).toHaveBeenCalledTimes(1);
  });
  it('shows no «Anteriores» when there is nothing before, and nothing at all without sessions', () => {
    expect(wrap(<SessionChart sessions={sessions} selected={null} onSelect={jest.fn()} />).queryByTestId('comparisons-earlier')).toBeNull();
    expect(wrap(<SessionChart sessions={[]} selected={null} onSelect={jest.fn()} />).queryByTestId('comparisons-session-strip')).toBeNull();
  });
});

describe('barra contra el objetivo', () => {
  const nutrition = (calories: number) => ({ activeMeals: 2, calories: { recorded: calories, missing: 0 }, proteinG: { recorded: 0, missing: 0 }, carbsG: { recorded: 0, missing: 0 }, fatG: { recorded: 0, missing: 0 } });
  const session = { context: { carbsPre3h: { value: null, state: 'no_registered_meal_in_window' } } } as never;
  it('fills to its share of that day\'s target and stops a little past it; without a target there is no bar', () => {
    const day = (calories: number, target: number | null) => ({ context: { metrics: [], nutrition: nutrition(calories), target: { calories: target, proteinG: null } } }) as never;
    expect(foodFacts(session, day(1150, 2300))[2]!.share).toBe(0.5);
    expect(foodFacts(session, day(4000, 2000))[2]!.share).toBe(1.2);
    expect(foodFacts(session, day(1150, null))[2]!.share).toBeUndefined();
  });
});
