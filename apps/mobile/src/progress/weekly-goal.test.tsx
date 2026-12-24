import { beforeEach, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { OwnlevelThemeProvider } from '@/design-system';
import { clearAccountLocalData } from '@/platform/account-local-data';
import { useWeeklyGoal, weeklyGoalKey, weeklyGoals, type WeeklyGoalSetting } from './weekly-goal';
import { WeeklyGoalMenu } from './weekly-goal-menu.ios';

jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
let mockUser: string | null = 'a';
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: mockUser ? { user: { id: mockUser } } : null }) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() } }));
jest.mock('expo', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ...jest.requireActual<object>('expo'), requireNativeView: (_module: string, name: string) =>
    function NativeView({ children, ...props }: { children?: ReactNode }) { return <View {...props} testID={`native-${name}`}>{children}</View>; } };
});
const flush = () => act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
const pick = async (setting: WeeklyGoalSetting | null, label: string) => { act(() => setting!.choices.find(choice => choice.label === label)!.choose()); await flush(); };
beforeEach(async () => { mockUser = 'a'; weeklyGoals.forget(); await AsyncStorage.clear(); });

it('empty from the factory; the menu is «Sin objetivo» and 1 to 14', async () => {
  const { result } = renderHook(useWeeklyGoal); await flush();
  expect(result.current).toMatchObject({ goal: null, label: 'Sin objetivo', unsaved: false });
  expect(result.current!.choices.map(choice => choice.label)).toEqual(['Sin objetivo', ...Array.from({ length: 14 }, (_, i) => String(i + 1))]);
});
it('keeps the choice on this device for this account only, and «Sin objetivo» empties it', async () => {
  const { result, rerender } = renderHook(useWeeklyGoal); await flush();
  await pick(result.current, '4');
  expect(result.current).toMatchObject({ goal: 4, label: '4' });
  expect(await AsyncStorage.getItem(weeklyGoalKey('a'))).toBe('4');
  mockUser = 'b'; rerender({}); await flush();
  expect(result.current!.goal).toBeNull();
  mockUser = 'a'; weeklyGoals.forget(); rerender({}); await flush();
  expect(result.current!.goal).toBe(4);
  await pick(result.current, 'Sin objetivo'); expect(result.current!.goal).toBeNull();
  mockUser = null; rerender({}); expect(result.current).toBeNull();
});
it('leaves with the account', async () => {
  await AsyncStorage.multiSet([[weeklyGoalKey('gone'), '4'], [weeklyGoalKey('b'), '3']]);
  await clearAccountLocalData(AsyncStorage, 'gone');
  expect(await AsyncStorage.getAllKeys()).toEqual([weeklyGoalKey('b')]);
});
it.each(['0', '15', '2.5', '"4"', 'x'])('a stored %s is not a goal', async raw => {
  await AsyncStorage.setItem(weeklyGoalKey('a'), raw);
  const { result } = renderHook(useWeeklyGoal); await flush();
  expect(result.current!.goal).toBeNull();
});
it('one that could not be read is not «Sin objetivo»: only a retry; one that could not be saved says so', async () => {
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('x'));
  const { result } = renderHook(useWeeklyGoal); await flush();
  expect([result.current!.label, result.current!.choices.map(choice => choice.key)]).toEqual(['Sin leer', ['retry']]);
  await pick(result.current, 'No pudimos leerlo. Reintentar'); expect(result.current!.label).toBe('Sin objetivo');
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('x'));
  await pick(result.current, '3'); expect(result.current).toMatchObject({ goal: 3, unsaved: true });
});
it('iOS opens the system menu with the current value checked', () => {
  const choose = jest.fn();
  const setting: WeeklyGoalSetting = { goal: 4, label: '4', unsaved: false, choices: [{ key: 'none', label: 'Sin objetivo', selected: false, choose }, { key: '4', label: '4', selected: true, choose }] };
  const view = render(<OwnlevelThemeProvider><WeeklyGoalMenu setting={setting} /></OwnlevelThemeProvider>);
  expect(view.getByTestId('native-MenuView').props.modifiers).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'accessibilityLabel', label: 'Objetivo semanal: 4 sesiones' })]));
  const options = view.getAllByTestId('native-ToggleView');
  expect(options.map(option => [option.props.label, option.props.isOn])).toEqual([['Sin objetivo', false], ['4', true]]);
  act(() => { options[1].props.onIsOnChange({ nativeEvent: { isOn: false } }); }); expect(choose).not.toHaveBeenCalled();
  act(() => { options[0].props.onIsOnChange({ nativeEvent: { isOn: true } }); }); expect(choose).toHaveBeenCalledTimes(1);
});
