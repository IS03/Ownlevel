import { act, fireEvent, render } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Keyboard } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import { AlphabetIndex, nearestPresent } from './alphabet-index';

const LETTERS = '#ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('');

describe('Rápido · índice deslizable', () => {
  it('a letter with meals is itself; an empty one lands on the closest with meals, the next one on a tie', () => {
    const present = new Set(['B', 'C', 'N', 'P']);
    expect(nearestPresent(LETTERS, present, LETTERS.indexOf('C'))).toBe('C');
    expect(nearestPresent(LETTERS, present, LETTERS.indexOf('A'))).toBe('B');
    expect(nearestPresent(LETTERS, present, LETTERS.indexOf('Ñ'))).toBe('N');
    expect(nearestPresent(LETTERS, present, LETTERS.indexOf('O'))).toBe('P');
    expect(nearestPresent(LETTERS, present, LETTERS.indexOf('Z'))).toBe('P');
  });
  it('without meals there is nowhere to jump', () => {
    expect(nearestPresent(LETTERS, new Set(), 3)).toBeNull();
  });
});

describe('índice flotante', () => {
  afterEach(() => { jest.restoreAllMocks(); });
  const show = async (onJump = jest.fn<(letter: string) => void>()) => ({ onJump, view: await render(<OwnlevelThemeProvider><AlphabetIndex present={new Set(['A', 'Ñ'])} onJump={onJump} empty="sin comidas" testID="lista" /></OwnlevelThemeProvider>) });
  const layout = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 34, height } } });

  it('28 letters, each its own button; an empty one says so and does not jump', async () => {
    const { view, onJump } = await show();
    expect(view.getAllByTestId(/^lista-letter-/)).toHaveLength(28);
    fireEvent.press(view.getByRole('button', { name: 'Ir a la letra Ñ' }));
    fireEvent.press(view.getByLabelText('B, sin comidas'));
    expect(onJump.mock.calls).toEqual([['Ñ']]);
    expect(view.getByLabelText('números y símbolos, sin comidas').props.accessibilityState).toMatchObject({ disabled: true });
  });
  it('steps aside while the keyboard is up, lets touches through, and comes back', async () => {
    const events = new Map<string, () => void>();
    jest.spyOn(Keyboard, 'addListener').mockImplementation((name, run) => { events.set(name, run as () => void); return { remove: () => { events.delete(name); } } as ReturnType<typeof Keyboard.addListener>; });
    const { view } = await show();
    await act(async () => { events.get('keyboardWillShow')!(); });
    expect(view.queryByTestId('lista-letter-A')).toBeNull();
    expect(view.getByTestId('lista-letters').props.pointerEvents).toBe('none');
    await act(async () => { events.get('keyboardWillHide')!(); });
    expect(view.getByTestId('lista-letter-A')).toBeTruthy();
    await view.unmount();
    expect(events.size).toBe(0);
  });
  it('without room for 28 readable letters it is not drawn squeezed', async () => {
    const { view } = await show();
    await act(async () => { fireEvent(view.getByTestId('lista-letters'), 'layout', layout(200)); });
    expect(view.queryByTestId('lista-letter-A')).toBeNull();
    await act(async () => { fireEvent(view.getByTestId('lista-letters'), 'layout', layout(600)); });
    expect(view.getByTestId('lista-letter-A')).toBeTruthy();
  });
});
