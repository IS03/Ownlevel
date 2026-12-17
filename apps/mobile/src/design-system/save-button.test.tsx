import { fireEvent, render } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { AccessibilityInfo } from 'react-native';

import { SaveButton, type SaveButtonState } from './save-button';
import { OwnlevelThemeProvider } from './theme';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

const onPress = jest.fn();
const ui = (state: SaveButtonState, extra: { error?: string; disabled?: boolean } = {}, mode: 'light' | 'dark' = 'light') => (
  <OwnlevelThemeProvider initialMode={mode}><SaveButton label="Guardar" state={state} onPress={onPress} testID="save" {...extra} /></OwnlevelThemeProvider>
);
const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
afterEach(() => { announce.mockClear(); onPress.mockClear(); });

describe('SaveButton', () => {
  it('is a plain save button while idle', () => {
    const view = render(ui('idle'));
    fireEvent.press(view.getByRole('button', { name: 'Guardar' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('respects the caller disabling it', () => {
    const view = render(ui('idle', { disabled: true }));
    fireEvent.press(view.getByRole('button', { name: 'Guardar' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it.each(['light', 'dark'] as const)('while saving it is busy, named «Guardando» and cannot be pressed (%s)', mode => {
    const view = render(ui('saving', {}, mode));
    const button = view.getByRole('button', { name: 'Guardando' });
    expect(button.props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(view.queryByText('Guardar')).toBeNull();
  });

  it('when the write is confirmed it shows the check and VoiceOver hears «Guardado», once', () => {
    const view = render(ui('saving'));
    expect(announce).not.toHaveBeenCalled();
    view.rerender(ui('done'));
    view.rerender(ui('done'));
    expect(view.getByRole('button', { name: 'Guardado' }).props.accessibilityState).toEqual({ disabled: true, busy: false });
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Guardado');
  });

  it('when the write fails it comes back pressable and VoiceOver hears the screen’s message', () => {
    const view = render(ui('saving'));
    view.rerender(ui('error', { error: 'Revisá las repeticiones.' }));
    const button = view.getByRole('button', { name: 'Guardar' });
    expect(button.props.accessibilityHint).toBe('Revisá las repeticiones.');
    expect(announce).toHaveBeenCalledWith('Revisá las repeticiones.');
    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a failure without a message still says it did not save', () => {
    const view = render(ui('saving'));
    view.rerender(ui('error'));
    expect(announce).toHaveBeenCalledWith('No se guardó');
  });

  it('going back to idle (the person edits again) says nothing', () => {
    const view = render(ui('saving'));
    view.rerender(ui('error', { error: 'x' }));
    announce.mockClear();
    view.rerender(ui('idle'));
    expect(announce).not.toHaveBeenCalled();
  });

  describe('compact', () => {
    const small = (state: SaveButtonState, disabled = false) => (
      <OwnlevelThemeProvider initialMode="light"><SaveButton compact label="Guardar" accessibilityLabel="Guardar fijadas" state={state} disabled={disabled} onPress={onPress} /></OwnlevelThemeProvider>
    );
    it('takes the name the caller gives it while idle', () => {
      const view = render(small('idle'));
      fireEvent.press(view.getByRole('button', { name: 'Guardar fijadas' }));
      expect(onPress).toHaveBeenCalledTimes(1);
    });
    it('respects the caller disabling it', () => {
      const view = render(small('idle', true));
      fireEvent.press(view.getByRole('button', { name: 'Guardar fijadas' }));
      expect(onPress).not.toHaveBeenCalled();
    });
    it('while saving it is busy, named «Guardando» and cannot be pressed; the label stays laid out so it does not resize', () => {
      const view = render(small('saving'));
      const button = view.getByRole('button', { name: 'Guardando' });
      expect(button.props.accessibilityState).toEqual({ disabled: true, busy: true });
      fireEvent.press(button);
      expect(onPress).not.toHaveBeenCalled();
      expect(view.getByText('Guardar', { includeHiddenElements: true })).toHaveStyle({ opacity: 0 });
    });
    it('is named «Guardado» only once the caller says done', () => {
      const view = render(small('saving'));
      expect(view.queryByRole('button', { name: 'Guardado' })).toBeNull();
      view.rerender(small('done'));
      expect(view.getByRole('button', { name: 'Guardado' })).toBeTruthy();
      expect(announce).toHaveBeenCalledWith('Guardado');
    });
  });

  it('mounting already in a result state does not speak', () => {
    render(ui('done'));
    expect(announce).not.toHaveBeenCalled();
  });
});
