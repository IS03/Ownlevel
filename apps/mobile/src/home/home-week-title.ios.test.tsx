import { act, render } from '@testing-library/react-native';
import { expect, it, jest } from '@jest/globals';
import type { ReactNode } from 'react';
import { OwnlevelThemeProvider } from '@/design-system';
import { HomeWeekTitle } from './home-week-title.ios';
import { WEEK_CHOICES } from './home-week-title-text';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() } }));
jest.mock('expo', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ...jest.requireActual<object>('expo'), requireNativeView: (_module: string, name: string) =>
    function NativeView({ children, ...props }: { children?: ReactNode }) { return <View {...props} testID={`native-${name}`}>{children}</View>; } };
});
it('is the system menu with the two weeks, the one on screen marked, and changes only to the other one', () => {
  const onChange = jest.fn();
  const view = render(<OwnlevelThemeProvider initialMode="dark"><HomeWeekTitle previous={false} onChange={onChange}
    choices={WEEK_CHOICES} /></OwnlevelThemeProvider>);
  const toggles = view.getAllByTestId(/^native-Toggle/u);
  expect(toggles.map(toggle => toggle.props.isOn)).toEqual([true, false]);
  expect(toggles.map(toggle => toggle.props.label)).toEqual(['Esta semana', 'Semana pasada']);
  expect(JSON.stringify(view.toJSON())).toContain('Esta semana. Elegir semana');
  const press = (index: number) => act(() => { const { props } = toggles[index]!; (props.onIsOnChange ?? props.onIsOnChanged)({ nativeEvent: { isOn: true } }); });
  press(0); expect(onChange).not.toHaveBeenCalled();
  press(1); expect(onChange).toHaveBeenCalledWith(true);
});
