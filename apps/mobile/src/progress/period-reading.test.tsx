import { act, render } from '@testing-library/react-native';
import { expect, it, jest } from '@jest/globals';
import { useEffect } from 'react';
import { AppText, OwnlevelThemeProvider } from '@/design-system';
import { PeriodReading } from './period-reading';
import type { ProgressRangeState } from './progress-range';
import { ProgressRangeProvider, useProgressRange } from './progress-range-context';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
const MONTH: ProgressRangeState = { unit: 'month', anchor: '2026-10-04', custom: null, compare: { kind: 'none' } };
let change: (next: ProgressRangeState) => void;
function Outside() { const { state, setState } = useProgressRange(); useEffect(() => { change = setState; }, [setState]); return <AppText testID="chosen">{state.unit}</AppText>; }
function Inside() { return <AppText testID="read">{useProgressRange().state.unit}</AppText>; }
const tree = (active: boolean) => <OwnlevelThemeProvider initialMode="dark"><ProgressRangeProvider initialToday="2026-10-04" initialState={MONTH}>
  <Outside /><PeriodReading active={active}><Inside /></PeriodReading>
</ProgressRangeProvider></OwnlevelThemeProvider>;

it('names the period that was read while the next one loads, and the new one once it lands', () => {
  const view = render(tree(false));
  act(() => { view.rerender(tree(true)); change({ ...MONTH, unit: 'week' }); });
  expect(view.getByTestId('chosen')).toHaveTextContent('week');
  expect(view.getByTestId('read', { includeHiddenElements: true })).toHaveTextContent('month');
  view.rerender(tree(false));
  expect(view.getByTestId('read')).toHaveTextContent('week');
});
