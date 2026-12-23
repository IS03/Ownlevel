import { fireEvent, render } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';
import type { LoadPattern } from '@/api/active-session';
import { OwnlevelThemeProvider } from '@/design-system';
import { SessionTodayBlock } from './session-today-block';
import type { LastTime } from './session-today-model';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: () => undefined }, triggerHaptic: () => undefined }));
const done = { setNumber: 1, targetReps: 8, targetWeightKg: 60, targetRir: null, actualReps: 7, actualWeightKg: 57.5, isCompleted: true, notes: null };
const ready: LastTime = { status: 'ready', session: { sessionId: 's', logDate: '2025-12-17', completedAt: null, routineId: null, routineName: 'A', decision: 'maintain', sets: [done] } };
const pattern: LoadPattern = { key: 'k', signal: 'repeated', scheme: [{ reps: 8, weightKg: 60 }], count: 4, sessions: [] };
const show = (props: Partial<Parameters<typeof SessionTodayBlock>[0]>, theme: 'light' | 'dark' = 'light') => render(<OwnlevelThemeProvider initialMode={theme}>
  <SessionTodayBlock goal={null} last={{ status: 'none' }} mode="Peso total" suggestion={null} {...props} /></OwnlevelThemeProvider>);
const original = Dimensions.get('window');
afterEach(() => { Dimensions.set({ window: original }); });

describe('Para hoy', () => {
  const matrix = [false, true].flatMap(goal => [false, true].flatMap(last => [false, true].map(suggestion => ({ goal, last, suggestion }))));
  it.each(matrix)('shows only the sources there are: $goal $last $suggestion', ({ goal, last, suggestion }) => {
    const view = show({ goal: goal ? '60 kg × 8' : null, last: last ? ready : { status: 'none' }, suggestion: suggestion ? { kind: 'reminder', text: 'Subir peso' } : null });
    expect(!!view.queryByText('Objetivo')).toBe(goal); expect(!!view.queryByText('Última vez')).toBe(last); expect(!!view.queryByText('Sugerencia')).toBe(suggestion);
    expect(!!view.queryByText('Para hoy')).toBe(goal || last || suggestion);
    expect(view.queryByText(/^(0|—|-)$/)).toBeNull();
  });
  it('waits in silence and says a failed read, never as an empty one', () => {
    expect(show({ last: { status: 'pending', sessionId: null } }).queryByTestId('session-today')).toBeNull();
    const failed = show({ last: { status: 'unavailable' } });
    expect(failed.getByLabelText('Última vez: no disponible por ahora')).toBeTruthy();
  });
  it('gives VoiceOver the whole of each row, with its source', () => {
    const view = show({ goal: '60 kg × 8', last: ready, suggestion: { kind: 'reminder', text: 'Subir peso' } });
    expect(view.getByRole('header', { name: 'Para hoy' })).toBeTruthy();
    expect(view.getByLabelText('Objetivo: 60 kg por 8 reps')).toBeTruthy();
    expect(view.getByLabelText(/^Última vez, .*17 dic.*2025: 57,5 kg por 7 reps$/)).toBeTruthy();
    expect(view.getByLabelText('Sugerencia, tu recordatorio: Subir peso')).toBeTruthy();
  });
  it('opens the evidence of a pattern and copies the last time only when asked', () => {
    const open = jest.fn(), use = jest.fn();
    const view = show({ last: ready, suggestion: { kind: 'pattern', pattern, disabled: false, onPress: open }, use: { disabled: false, onPress: use } }, 'dark');
    fireEvent.press(view.getByRole('button', { name: 'Sugerencia. Repetiste este esquema 4 veces. 1 por 8 reps · 60 kg' }));
    expect(open).toHaveBeenCalledTimes(1); expect(use).not.toHaveBeenCalled();
    fireEvent.press(view.getByRole('button', { name: 'Usar' })); expect(use).toHaveBeenCalledTimes(1);
  });
  it('stacks label and value with large text', () => {
    const inline = (fontScale: number) => {
      Dimensions.set({ window: { ...original, fontScale } });
      const view = show({ goal: '60 kg × 8' });
      return view.getByTestId('session-today-goal').findAll(node => StyleSheet.flatten<ViewStyle>(node.props.style)?.flexDirection === 'row').length > 0;
    };
    expect(inline(1)).toBe(true); expect(inline(1.4)).toBe(false);
  });
});
