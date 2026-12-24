import { fireEvent, render, screen } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Keyboard, Platform, type TextInputProps } from 'react-native';
import type { ReactElement } from 'react';

import { TextField } from './form';
import { FieldRow } from './form-rows';
import { DoneTextInput, SheetWithConfirm } from './keyboard-done';
import { OwnlevelThemeProvider } from './theme';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
const os = Platform.OS;
afterEach(() => { dismiss.mockClear(); Platform.OS = os; });

const onChangeText = jest.fn();
const wrap = (node: ReactElement, mode: 'light' | 'dark' = 'light') => render(<OwnlevelThemeProvider initialMode={mode}>{node}</OwnlevelThemeProvider>);
const done = () => screen.queryByRole('button', { name: 'Cerrar teclado' });
type Extra = Pick<TextInputProps, 'keyboardType' | 'inputAccessoryViewID'>;

describe.each([
  ['FieldRow', (extra: Extra) => <FieldRow label="Cantidad" value="2" onChangeText={onChangeText} {...extra} />],
  ['TextField', (extra: Extra) => <TextField label="Cantidad" value="2" onChangeText={onChangeText} {...extra} />],
  ['DoneTextInput', (extra: Extra) => <DoneTextInput accessibilityLabel="Cantidad" value="2" onChangeText={onChangeText} {...extra} />],
])('«Listo» over the numeric keyboard, in %s', (_name, field) => {
  it.each(['decimal-pad', 'number-pad', 'numeric', 'phone-pad'] as const)('%s gets it, tied to that input', keyboardType => {
    const view = wrap(field({ keyboardType }));
    expect(done()).toBeTruthy();
    const id = view.getByLabelText('Cantidad').props.inputAccessoryViewID;
    expect(id).toBeTruthy();
    expect(view.UNSAFE_root.findAll(node => node.props.nativeID === id).length).toBeGreaterThan(0);
  });

  it('closes the keyboard and nothing else', () => {
    onChangeText.mockClear();
    wrap(field({ keyboardType: 'decimal-pad' }), 'dark');
    fireEvent.press(done()!);
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(onChangeText).not.toHaveBeenCalled();
  });

  it.each([undefined, 'default', 'email-address'] as const)('a keyboard with its own return key (%s) gets none', keyboardType => {
    const view = wrap(field({ keyboardType }));
    expect(done()).toBeNull();
    expect(view.getByLabelText('Cantidad').props.inputAccessoryViewID).toBeUndefined();
  });

  it('a field that brings its own accessory keeps it', () => {
    const view = wrap(field({ keyboardType: 'decimal-pad', inputAccessoryViewID: 'siguiente' }));
    expect(done()).toBeNull();
    expect(view.getByLabelText('Cantidad').props.inputAccessoryViewID).toBe('siguiente');
  });

  it('inside a sheet with its own ✓ there is none (#891)', () => {
    const view = wrap(<SheetWithConfirm>{field({ keyboardType: 'decimal-pad' })}</SheetWithConfirm>);
    expect(done()).toBeNull();
    expect(view.getByLabelText('Cantidad').props.inputAccessoryViewID).toBeUndefined();
  });

  it('Android keeps its keyboard as it is', () => {
    Platform.OS = 'android';
    wrap(field({ keyboardType: 'decimal-pad' }));
    expect(done()).toBeNull();
  });
});
