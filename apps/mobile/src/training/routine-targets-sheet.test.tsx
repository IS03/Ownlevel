import { useState } from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Keyboard, ScrollView, StyleSheet } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import { detailFixture } from '@/api/routine-editor.fixture';
import { draftFromTargets, type TargetsDraft } from './routine-editor-model';
import { RoutineTargetsSheet } from './routine-targets-sheet';

// The library's default text size is large; these read the sheet at the normal size unless a test says otherwise.
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-glass-effect', () => ({ isGlassEffectAPIAvailable: () => false, isLiquidGlassAvailable: () => false }));
jest.mock('./routine-editor-sheet', () => ({ RoutineEditorSheet: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { __esModule: true, default: ({ children, renderRightActions }: { children: React.ReactNode; renderRightActions: () => React.ReactNode }) => <View>{children}{renderRightActions()}</View> };
});
jest.mock('./routine-reps-range-picker', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return { RoutineRepsRangePicker: ({ onChange }: { onChange: (range: { min: number; max: number }) => void }) => <Pressable accessibilityRole="button" accessibilityLabel="Ruedas del rango" onPress={() => onChange({ min: 8, max: 12 })} /> };
});
// Simulate a wheel retaining the draft it was built with before other inputs change.
jest.mock('./routine-rest-picker', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  const React = jest.requireActual<typeof import('react')>('react');
  return { RoutineRestPicker: ({ draft, onChange, disabled }: { draft: TargetsDraft; onChange: (draft: TargetsDraft) => void; disabled: boolean }) => {
    const initialDraft = React.useRef(draft);
    return <Pressable accessibilityRole="button" accessibilityLabel="Rueda de descanso" disabled={disabled}
      onPress={() => onChange({ ...initialDraft.current, restMin: '2:30', restMax: '3:00' })} />;
  } };
});
function setup(dark = false, count = 3, extra: Partial<TargetsDraft> = {}, weightMode = 'Peso total', errors: Record<string, string> = {}) {
  const item = { ...detailFixture.items[0]!, exercise: { ...detailFixture.items[0]!.exercise, weightMode } };
  const saved = jest.fn<(draft: TargetsDraft) => void>();
  function Harness() {
    const initial = draftFromTargets(detailFixture.items[0]!.targets);
    const [draft, setDraft] = useState<TargetsDraft>({ ...initial, ...extra, sets: Array.from({ length: count }, (_, index) => ({ ...initial.sets[0]!, targetReps: String(index + 1) })) });
    return <RoutineTargetsSheet item={item} draft={draft} dirty pending={false} errors={errors} open onDismissed={() => undefined}
      onChange={setDraft} onSave={() => saved(draft)} onClose={() => undefined} onHistory={() => undefined} />;
  }
  const view = render(<OwnlevelThemeProvider initialMode={dark ? 'dark' : 'light'}><Harness /></OwnlevelThemeProvider>);
  return { ...view, saved };
}
beforeEach(() => { jest.restoreAllMocks(); mockFontScale = 1; });
describe('routine targets interactions', () => {
  it('reveals Notes when the keyboard finishes opening, and leaves other fields alone', async () => {
    let keyboardShown: (() => void) | undefined;
    const remove = jest.fn();
    const addListener = Keyboard.addListener.bind(Keyboard);
    jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
      if (event === 'keyboardDidShow') keyboardShown = listener as () => void;
      const subscription = addListener(event, listener), nativeRemove = subscription.remove.bind(subscription);
      subscription.remove = () => { remove(); nativeRemove(); };
      return subscription;
    });
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
    const scrollToEnd = jest.spyOn(ScrollView.prototype, 'scrollToEnd').mockImplementation(() => undefined);
    const view = setup(); await act(async () => undefined);
    expect(view.UNSAFE_getByType(ScrollView).props.automaticallyAdjustKeyboardInsets).toBe(true);
    fireEvent(view.getByLabelText('Observaciones del ejercicio'), 'focus');
    expect(scrollToEnd).not.toHaveBeenCalled(); act(() => keyboardShown?.());
    expect(scrollToEnd).toHaveBeenLastCalledWith({ animated: true });
    fireEvent.changeText(view.getByLabelText('Observaciones del ejercicio'), 'Nota visible');
    fireEvent.press(view.getByRole('button', { name: 'Guardar objetivos' }));
    expect(view.saved).toHaveBeenLastCalledWith(expect.objectContaining({ notes: 'Nota visible' }));
    fireEvent(view.getByLabelText('Observaciones del ejercicio'), 'blur');
    act(() => keyboardShown?.()); expect(scrollToEnd).toHaveBeenCalledTimes(1);
    view.unmount(); expect(remove).toHaveBeenCalled();
  });
  it.each([false, true])('prepares the wheel once, hides it when closed, and preserves later edits when choosing rest (dark=%s)', async dark => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    const view = setup(dark);
    const wheel = view.getByLabelText('Rueda de descanso', { includeHiddenElements: true });
    expect(view.queryByRole('button', { name: 'Rueda de descanso' })).toBeNull();
    fireEvent.changeText(view.getByLabelText('Serie 2, reps'), '17');
    fireEvent.changeText(view.getByLabelText('Observaciones del ejercicio'), 'Nota nueva');
    fireEvent.press(view.getByRole('button', { name: 'Más peso' }));
    fireEvent.press(view.getByRole('button', { name: 'Cambiar descanso' }));
    expect(dismiss).toHaveBeenCalled();
    expect(view.getByRole('button', { name: 'Cambiar descanso' }).props.accessibilityState.expanded).toBe(true);
    expect(view.getByRole('button', { name: 'Rueda de descanso' })).toBe(wheel);
    fireEvent.press(wheel); fireEvent.press(view.getByRole('button', { name: 'Guardar objetivos' }));
    expect(view.saved).toHaveBeenLastCalledWith(expect.objectContaining({ notes: 'Nota nueva', nextAdjustment: 'increase_weight', restMin: '2:30', restMax: '3:00',
      sets: [expect.anything(), expect.objectContaining({ targetReps: '17' }), expect.anything()] }));
    fireEvent.press(view.getByRole('button', { name: 'Cambiar descanso' }));
    expect(view.queryByRole('button', { name: 'Rueda de descanso' })).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Cambiar descanso' }));
    expect(view.getByRole('button', { name: 'Rueda de descanso' })).toBe(wheel);
    view.unmount(); dismiss.mockRestore(); await act(async () => undefined);
  });
  it('removes a middle set without replacing the following input and adds a copy of the last set', async () => {
    const view = setup();
    const lastInput = view.getByLabelText('Serie 3, reps');
    fireEvent.press(view.getByRole('button', { name: 'Quitar serie 2' }));
    expect(view.getByLabelText('Serie 2, reps')).toBe(lastInput);
    expect(view.getByLabelText('Serie 2, reps').props.value).toBe('3');
    fireEvent.press(view.getByRole('button', { name: 'Agregar serie' }));
    expect(view.getByLabelText('Serie 3, reps').props.value).toBe('3');
    view.unmount(); await act(async () => undefined);
  });
  it('keeps the last set and disables adding a fifty-first', async () => {
    const one = setup(false, 1); fireEvent.press(one.getByRole('button', { name: 'Quitar serie 1' }));
    expect(one.getByLabelText('Serie 1, reps')).toBeTruthy(); one.unmount();
    const full = setup(false, 50); expect(full.getByRole('button', { name: 'Agregar serie' })).toBeDisabled();
    fireEvent.press(full.getByRole('button', { name: 'Agregar serie' })); expect(full.queryByLabelText('Serie 51, reps')).toBeNull(); full.unmount();
    await act(async () => undefined);
  });
});

it('#891: the targets sheet has its own ✓, so no «Listo» bar', () => {
  const view = setup();
  expect(view.getByLabelText('Serie 1, peso').props.inputAccessoryViewID).toBeUndefined();
  expect(view.queryByLabelText('Cerrar teclado')).toBeNull();
});

describe('#994 · rango de repeticiones', () => {
  const name = 'Cambiar rango de repeticiones';
  it.each([false, true])('is a row, empty at first; choosing it leaves the reps of each set alone (dark=%s)', dark => {
    const view = setup(dark, 3, { repsRange: null });
    expect(view.getByRole('button', { name }).props.accessibilityValue).toEqual({ text: 'Sin rango' });
    fireEvent.press(view.getByRole('button', { name })); fireEvent.press(view.getByRole('button', { name: 'Ruedas del rango' }));
    expect(view.getByText('8–12')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Guardar objetivos' }));
    const draft = view.saved.mock.calls.at(-1)![0];
    expect(draft.repsRange).toEqual({ min: 8, max: 12 }); expect(draft.sets.map(set => set.targetReps)).toEqual(['1', '2', '3']); expect(draft.nextAdjustment).toBe('custom');
  });
  it('is not offered by a server without ranges nor in exercises by time', () => {
    const old = setup(); expect(old.queryByRole('button', { name })).toBeNull(); old.unmount();
    expect(setup(false, 1, { repsRange: { min: 8, max: 12 } }, 'Tiempo (segundos)').queryByRole('button', { name })).toBeNull();
  });
});

describe('#814 · D2: numeric targets', () => {
  it.each([['Peso total', 'KG', 'peso'], ['Peso corporal', 'KG', 'peso'], ['Lingotes (no kg)', 'PLACAS', 'placas'], ['Tiempo (segundos)', 'SEG', 'segundos']])('%s: the load column says what is typed there', (mode, title, spoken) => {
    const view = setup(false, 1, {}, mode);
    expect(view.getByText(title, { includeHiddenElements: true })).toBeTruthy();
    fireEvent.changeText(view.getByLabelText(`Serie 1, ${spoken}`), '42,5');
    fireEvent.press(view.getByRole('button', { name: 'Guardar objetivos' }));
    expect(view.saved.mock.calls.at(-1)![0].sets[0]!.targetWeightKg).toBe('42,5'); view.unmount();
  });
  it('reads the range next to the reps, only where the exercise is counted in reps', () => {
    const view = setup(false, 1, { repsRange: { min: 8, max: 12 } });
    expect(view.getByText('REPS · 8–12', { includeHiddenElements: true })).toBeTruthy(); view.unmount();
    const timed = setup(false, 1, { repsRange: { min: 8, max: 12 } }, 'Tiempo (segundos)');
    expect(timed.getByText('REPS', { includeHiddenElements: true })).toBeTruthy(); timed.unmount();
  });
  it('outlines the field that is wrong, and only that one', () => {
    const view = setup(false, 1, {}, 'Peso total', { 'sets.0.targetReps': 'Repeticiones no es válido.' });
    const width = (name: string) => StyleSheet.flatten(view.getByLabelText(name).props.style).borderWidth;
    expect(width('Serie 1, reps')).toBe(1); expect(width('Serie 1, peso')).toBe(0);
    expect(view.getByRole('alert')).toBeTruthy(); view.unmount();
  });
  it.each([[1, false], [1.6, true]])('at text size %s the two values keep a title of their own when they stack', (fontScale, stacked) => {
    mockFontScale = fontScale;
    const view = setup(false, 2);
    expect(view.queryByText('#', { includeHiddenElements: true }) === null).toBe(stacked);
    expect(view.getAllByText('KG', { includeHiddenElements: true })).toHaveLength(stacked ? 2 : 1);
    expect(view.getByLabelText('Serie 2, peso')).toBeTruthy(); view.unmount();
  });
});
