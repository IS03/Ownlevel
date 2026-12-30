import { act, fireEvent, render } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import { HomeButton } from './home-ui';

let mockGlass = true;
jest.mock('expo-glass-effect', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { GlassView: View, isGlassEffectAPIAvailable: () => mockGlass, isLiquidGlassAvailable: () => mockGlass };
});
afterEach(() => { jest.restoreAllMocks(); mockGlass = true; });

describe('Home champagne glass actions', () => {
  it.each([{ theme: 'light' as const, tint: 'rgba(201,182,138,0.28)' }, { theme: 'dark' as const, tint: 'rgba(201,182,138,0.11)' }])('uses native tinted glass in $theme without changing the action', ({ theme, tint }) => {
    const onPress = jest.fn();
    const view = render(<OwnlevelThemeProvider initialMode={theme}><HomeButton label="+ Nueva sesión" testID="new-session" tone="soft" onPress={onPress} /></OwnlevelThemeProvider>);
    expect(view.getByTestId('new-session-glass').props.tintColor).toBe(tint);
    fireEvent.press(view.getByRole('button', { name: '+ Nueva sesión' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(StyleSheet.flatten(view.getByTestId('new-session-glass').props.style).minHeight).toBe(50);
  });
  it('keeps a non-glass champagne fallback when the native API is unavailable', () => {
    mockGlass = false;
    const view = render(<OwnlevelThemeProvider initialMode="light"><HomeButton label="+ Nueva sesión" testID="new-session" tone="soft" onPress={() => {}} /></OwnlevelThemeProvider>);
    const material = view.getByTestId('new-session-glass');
    expect(material.props.tintColor).toBeUndefined();
    // Solid surface with the champagne tint over it, so what scrolls below never shows through (#1013).
    expect(StyleSheet.flatten(material.props.style)).toMatchObject({ backgroundColor: '#F6F8FB', experimental_backgroundImage: 'linear-gradient(rgba(201,182,138,0.28), rgba(201,182,138,0.28))' });
  });
  it('honors Reduce Transparency with the same fallback', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(true);
    const view = render(<OwnlevelThemeProvider initialMode="light"><HomeButton label="+ Nueva sesión" testID="new-session" tone="soft" onPress={() => {}} /></OwnlevelThemeProvider>);
    await act(async () => {});
    expect(view.getByTestId('new-session-glass').props.tintColor).toBeUndefined();
  });
  it('the primary session action ("Arrancar rutina", "Volver a la sesión") is glass tinted with the champagne action color (never the dark text accent)', () => {
    const view = render(<OwnlevelThemeProvider initialMode="light"><HomeButton label="Arrancar rutina" testID="start" tone="solid" onPress={() => {}} /></OwnlevelThemeProvider>);
    expect(view.getByTestId('start-glass').props.tintColor).toBe('#C9B68A');
    expect(view.getByText('Arrancar rutina').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ color: '#1A1710' })]));
    expect(StyleSheet.flatten(view.getByTestId('start-glass').props.style).minHeight).toBe(50);
  });
  it('without Liquid Glass the primary action keeps its plain champagne fill', () => {
    mockGlass = false;
    const view = render(<OwnlevelThemeProvider initialMode="light"><HomeButton label="Arrancar rutina" testID="start" tone="solid" onPress={() => {}} /></OwnlevelThemeProvider>);
    expect(StyleSheet.flatten(view.getByTestId('start-glass').props.style).backgroundColor).toBe('#C9B68A');
  });
});
