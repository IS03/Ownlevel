import { fireEvent, render } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { StyleSheet, Text } from 'react-native';
import type { ReactNode } from 'react';

import { FieldRow, FormGroup } from './form-rows';
import { OwnlevelThemeProvider } from './theme';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ fontScale: mockFontScale, height: 844, scale: 3, width: 390 }) }));
afterEach(() => { mockFontScale = 1; });

const ui = (node: ReactNode, mode: 'light' | 'dark' = 'light') => render(<OwnlevelThemeProvider initialMode={mode}>{node}</OwnlevelThemeProvider>);
const onChangeText = jest.fn();
const field = (extra: { error?: string; hint?: string; disabled?: boolean; wide?: boolean } = {}) => <FieldRow label="Cantidad" unit="cápsulas" numeric value="2" onChangeText={onChangeText} {...extra} />;
const input = (view: ReturnType<typeof ui>) => view.getByLabelText('Cantidad');

describe('FieldRow', () => {
  it.each(['light', 'dark'] as const)('shows label and unit, and the input answers to the label (%s)', mode => {
    onChangeText.mockClear();
    const view = ui(field(), mode);
    expect(view.getByText('Cantidad')).toBeTruthy();
    expect(view.getByText('cápsulas')).toBeTruthy();
    fireEvent.changeText(input(view), '1,5');
    expect(onChangeText).toHaveBeenCalledWith('1,5');
  });

  it('is a row: no border or fill of its own around the input', () => {
    const style = StyleSheet.flatten(input(ui(field())).props.style);
    expect(style.borderWidth).toBeUndefined();
    expect(style.backgroundColor).toBeUndefined();
    expect(style.textAlign).toBe('right');
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
  });

  it('puts the input under its label with large Dynamic Type', () => {
    mockFontScale = 2;
    expect(StyleSheet.flatten(input(ui(field())).props.style).textAlign).toBeUndefined();
  });

  it('puts the input under its label when the text needs the width', () => {
    expect(StyleSheet.flatten(input(ui(field({ wide: true }))).props.style).textAlign).toBeUndefined();
  });

  it('a multiline field goes under its label, with room for a few lines, at the default text size', () => {
    const node = input(ui(<FieldRow label="Cantidad" multiline value="" onChangeText={onChangeText} />));
    expect(node.props.multiline).toBe(true);
    const style = StyleSheet.flatten(node.props.style);
    expect(style.textAlign).toBeUndefined();
    expect(style.textAlignVertical).toBe('top');
    expect(style.minHeight).toBeGreaterThanOrEqual(88);
  });

  it('a field is single line unless it asks for more', () => {
    expect(input(ui(field())).props.multiline).toBe(false);
  });

  it('shows the hint, and the error in its place as an alert', () => {
    const view = ui(field({ hint: 'Sin hora se guarda la del registro.' }));
    expect(view.getByText('Sin hora se guarda la del registro.')).toBeTruthy();
    view.rerender(<OwnlevelThemeProvider initialMode="light">{field({ hint: 'Sin hora se guarda la del registro.', error: 'Escribila como 08:30.' })}</OwnlevelThemeProvider>);
    expect(view.queryByText('Sin hora se guarda la del registro.')).toBeNull();
    expect(view.getByRole('alert')).toBeTruthy();
    expect(view.getByText('Escribila como 08:30.')).toBeTruthy();
  });

  it('a disabled field cannot be edited and says so', () => {
    const node = input(ui(field({ disabled: true })));
    expect(node.props.editable).toBe(false);
    expect(node.props.accessibilityState).toEqual({ disabled: true });
  });
});

describe('FormGroup', () => {
  it('draws nothing without rows: no lonely hairlines', () => {
    expect(ui(<FormGroup testID="group">{[]}{null}</FormGroup>).queryByTestId('group')).toBeNull();
  });

  it('puts a hairline around and between its rows, and no card', () => {
    const view = ui(<FormGroup testID="group"><Text>Uno</Text><Text>Dos</Text>{null}<Text>Tres</Text></FormGroup>);
    const group = view.getByTestId('group');
    const lines = group.children.filter(child => typeof child !== 'string' && StyleSheet.flatten(child.props.style)?.height === StyleSheet.hairlineWidth);
    expect(lines.length).toBeGreaterThanOrEqual(4);
    expect(StyleSheet.flatten(group.props.style)?.backgroundColor).toBeUndefined();
  });
});
