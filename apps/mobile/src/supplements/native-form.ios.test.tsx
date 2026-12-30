import { fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import type { ReactNode } from 'react';
import { OwnlevelThemeProvider } from '@/design-system';
import { ChoiceMenu } from './choice-menu.ios';
import { NativeDate } from './native-date.ios';
import { TimeField } from './time-field.ios';

jest.mock('@expo/ui/swift-ui', () => {
  const { View, Text, Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Host: View, HStack: View, Spacer: View, Text, Image: View,
    Menu: ({ children, label }: { children: ReactNode; label: ReactNode }) => <View>{label}{children}</View>,
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable onPress={onPress}><Text>{label}</Text></Pressable>,
    DatePicker: (props: object) => <View {...props} testID="native-supplement-date" /> };
});
jest.mock('@expo/ui/swift-ui/modifiers', () => new Proxy({}, { get: (_target, name) => (...args: unknown[]) => ({ name, args }) }));

describe('native supplement selectors', () => {
  it('opens a system menu with the selected value and sends only the chosen option', () => {
    const change = jest.fn();
    const view = render(<OwnlevelThemeProvider initialMode="light"><ChoiceMenu label="Frecuencia" value="daily" choices={[{ value: 'daily', label: 'Todos los días' }, { value: 'rest', label: 'Días de descanso' }]} onChange={change} /></OwnlevelThemeProvider>);
    expect(change).not.toHaveBeenCalled();
    fireEvent.press(view.getByText('Días de descanso'));
    expect(change).toHaveBeenCalledWith('rest');
  });
  it('uses the native date picker with an absolute minimum date', () => {
    const change = jest.fn(), close = jest.fn();
    const view = render(<OwnlevelThemeProvider initialMode="light"><NativeDate value="2026-12-26" minimum="2026-12-25" onChange={change} onClose={close} /></OwnlevelThemeProvider>);
    const picker = view.getByTestId('native-supplement-date');
    expect(picker.props.range.start).toEqual(new Date('2026-12-25T12:00:00'));
    expect(change).not.toHaveBeenCalled();
    fireEvent(picker, 'dateChange', new Date(2026, 11, 27, 12));
    expect(change).toHaveBeenCalledWith('2026-12-27');
    expect(close).toHaveBeenCalled();
  });
  describe('Hora de la toma', () => {
    const open = (value: string | null) => {
      const change = jest.fn();
      const view = render(<OwnlevelThemeProvider initialMode="light"><TimeField value={value} onChange={change} disabled={false} /></OwnlevelThemeProvider>);
      fireEvent.press(view.getByRole('button', { name: `Hora (opcional), ${value ?? 'Sin hora'}` }));
      return { view, change, wheel: view.getByTestId('native-supplement-date') };
    };
    it('moving the wheel changes nothing until ✓', () => {
      const { view, change, wheel } = open('08:30');
      expect(view.getByText('Hora de la toma')).toBeTruthy();
      fireEvent(wheel, 'dateChange', new Date(2026, 0, 1, 21, 5));
      expect(change).not.toHaveBeenCalled();
      fireEvent.press(view.getByTestId('take-time-confirm'));
      expect(change.mock.calls).toEqual([['21:05']]);
    });
    it('✕ keeps the time that was there', () => {
      const { view, change, wheel } = open('08:30');
      fireEvent(wheel, 'dateChange', new Date(2026, 0, 1, 21, 5));
      fireEvent.press(view.getByTestId('take-time-cancel'));
      expect(change).not.toHaveBeenCalled();
    });
    it('«Dejar sin hora» is the only way to clear it, and the wheel runs on 24 hours', () => {
      const { view, change, wheel } = open('08:30');
      expect(wheel.props.modifiers).toContainEqual({ name: 'environment', args: ['locale', 'es_AR@hours=h23'] });
      fireEvent.press(view.getByTestId('take-time-clear'));
      expect(change.mock.calls).toEqual([[null]]);
    });
  });
});
