import { fireEvent, render } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { StyleSheet } from 'react-native';

import { brandTokens } from '.';
import { BlockError } from './block-error';
import { OwnlevelThemeProvider } from './theme';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ fontScale: mockFontScale, height: 844, scale: 3, width: 390 }) }));
afterEach(() => { mockFontScale = 1; });

const onRetry = jest.fn();
const ui = (mode: 'light' | 'dark' = 'light') => render(<OwnlevelThemeProvider initialMode={mode}>
  <BlockError message="No pudimos cargar la semana." onRetry={onRetry} testID="block" />
</OwnlevelThemeProvider>);

describe('BlockError', () => {
  it.each(['light', 'dark'] as const)('says what failed as an alert and offers to read it again (%s)', mode => {
    onRetry.mockClear();
    const view = ui(mode);
    expect(view.getByRole('alert')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('the retry carries the failure as its hint, so two blocks do not sound the same', () => {
    expect(ui().getByRole('button', { name: 'Reintentar' }).props.accessibilityHint).toBe('No pudimos cargar la semana.');
  });

  it('the retry is a full touch target', () => {
    const style = StyleSheet.flatten(ui().getByRole('button', { name: 'Reintentar' }).props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(brandTokens.layout.minTouch);
  });

  it('sits message and retry side by side at regular text sizes', () => {
    expect(StyleSheet.flatten(ui().getByTestId('block').props.style).flexDirection).toBe('row');
  });

  it('stacks them with large Dynamic Type', () => {
    mockFontScale = 2;
    expect(StyleSheet.flatten(ui().getByTestId('block').props.style).flexDirection).toBeUndefined();
  });
});
