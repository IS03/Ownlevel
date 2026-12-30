import { fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { StyleSheet, Text, View } from 'react-native';

import { OwnlevelThemeProvider } from '@/design-system';

import { HomeAddMenu } from './home-add-menu.ios';
import { NutritionAddMenu } from '@/nutrition/add-menu.ios';

// SwiftUI views are native; here each one renders its label/children so the menu tree can be checked.
jest.mock('@expo/ui/swift-ui', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable accessibilityRole="button" onPress={onPress}><Text>{label}</Text></Pressable>,
    Host: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    HStack: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    Spacer: () => null,
    Text: ({ children }: { children: React.ReactNode }) => <Text>{children}</Text>,
    Menu: ({ children, label }: { children: React.ReactNode; label: React.ReactNode }) => <View testID="native-menu">{label}{children}</View>,
  };
});
jest.mock('@expo/ui/swift-ui/modifiers', () => ({
  accessibilityLabel: (label: string) => ({ label }), disabled: () => ({}), font: () => ({}), foregroundStyle: () => ({}), padding: () => ({}),
  buttonStyle: () => ({}), menuStyle: () => ({}), menuIndicator: () => ({}), frame: () => ({}), contentShape: () => ({}), shapes: { rectangle: () => ({}) },
}));
jest.mock('expo-glass-effect', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { GlassView: View, isGlassEffectAPIAvailable: () => true, isLiquidGlassAvailable: () => true };
});

describe('Home "+ Comida" native menu (iOS)', () => {
  it('has Buscar first and the same four methods as Nutrición, each calling its flow', () => {
    const handlers = { onSearch: jest.fn(), onFood: jest.fn(), onManual: jest.fn(), onPlate: jest.fn(), onQuick: jest.fn() };
    const view = render(<OwnlevelThemeProvider initialMode="light"><HomeAddMenu {...handlers} /></OwnlevelThemeProvider>);
    // The visible label is React Native (hidden from VoiceOver); the native menu carries the accessible name.
    expect(view.getByText('+ Comida', { includeHiddenElements: true })).toBeTruthy();
    expect(view.getByTestId('home-add-menu-glass', { includeHiddenElements: true }).props.tintColor).toBe('rgba(201,182,138,0.28)');
    expect(view.UNSAFE_getAllByType(View).some(node => {
      const style = StyleSheet.flatten(node.props.style);
      return style?.alignSelf === 'flex-start' && style.width === undefined;
    })).toBe(true);
    fireEvent.press(view.getByText('Buscar'));
    fireEvent.press(view.getByText('A mano'));
    fireEvent.press(view.getByText('Rápido'));
    fireEvent.press(view.getByText('Alimento por cantidad'));
    fireEvent.press(view.getByText('Plato'));
    expect(handlers.onManual).toHaveBeenCalledTimes(1);
    expect(handlers.onQuick).toHaveBeenCalledTimes(1);
    expect(handlers.onFood).toHaveBeenCalledTimes(1);
    expect(handlers.onPlate).toHaveBeenCalledTimes(1);
    expect(handlers.onSearch).toHaveBeenCalledTimes(1);
    const nutrition = render(<OwnlevelThemeProvider initialMode="light"><NutritionAddMenu {...handlers} /></OwnlevelThemeProvider>);
    expect(nutrition.UNSAFE_getAllByType(View).some(node => {
      const style = StyleSheet.flatten(node.props.style);
      return style?.width === '100%' && style.height === 50;
    })).toBe(true);
    const menuLabels = (view: ReturnType<typeof render>) => view.getAllByRole('button').map(button => button.findByType(Text).props.children);
    expect(menuLabels(view)).toEqual(['Buscar', 'A mano', 'Rápido', 'Alimento por cantidad', 'Plato']);
    expect(menuLabels(nutrition)).toEqual(menuLabels(view));
  });
});
