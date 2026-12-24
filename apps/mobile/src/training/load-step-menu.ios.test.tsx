import { expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { OwnlevelThemeProvider } from '@/design-system';
import { LoadStepMenu } from './load-step-menu.ios';
import type { LoadStepSetting } from './load-step-storage';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() } }));
jest.mock('expo', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ...jest.requireActual<object>('expo'), requireNativeView: (_module: string, name: string) =>
    function NativeView({ children, ...props }: { children?: ReactNode }) { return <View {...props} testID={`native-${name}`}>{children}</View>; } };
});
const setting = (choose: () => void): LoadStepSetting => ({ step: 2.5, label: '2,5 kg', unsaved: false, choices: [
  { key: 'factory', label: 'De fábrica · 2,5 kg', selected: true, choose }, { key: '1', label: '1 kg', selected: false, choose }] });
it('iOS opens the system menu with the current value checked', () => {
  const choose = jest.fn(), view = render(<OwnlevelThemeProvider><LoadStepMenu name="Press" setting={setting(choose)} disabled={false} /></OwnlevelThemeProvider>);
  expect(view.getByText('± 2,5 kg', { includeHiddenElements: true })).toBeTruthy();
  expect(view.getByTestId('native-MenuView').props.modifiers).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'accessibilityLabel', label: 'Paso de carga de Press: 2,5 kg' })]));
  const options = view.getAllByTestId('native-ToggleView');
  expect(options.map(option => [option.props.label, option.props.isOn])).toEqual([['De fábrica · 2,5 kg', true], ['1 kg', false]]);
  act(() => { options[0].props.onIsOnChange({ nativeEvent: { isOn: false } }); }); expect(choose).not.toHaveBeenCalled();
  act(() => { options[1].props.onIsOnChange({ nativeEvent: { isOn: true } }); }); expect(choose).toHaveBeenCalledTimes(1);
});
