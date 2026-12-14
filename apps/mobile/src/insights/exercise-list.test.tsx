import { act, fireEvent, render, within } from '@testing-library/react-native';
import { expect, it, jest } from '@jest/globals';
import { Modal, StyleSheet } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import { OrderMenu, SingleGroup, type ListEntry } from './exercise-list';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<typeof import('react-native-safe-area-context')>('react-native-safe-area-context'),
  initialWindowMetrics: { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, bottom: 34, left: 0, right: 0 } },
}));

it('muestra las tres opciones en su orden, mantiene visible la selección y ofrece cierre accesible', async () => {
  const onChange = jest.fn();
  const view = render(<SafeAreaInsetsContext.Provider value={{ top: 47, bottom: 83, left: 0, right: 0 }}>
    <OwnlevelThemeProvider initialMode="light">
      <OrderMenu value="recent" options={[{ value: 'recent', label: 'Recientes' }, { value: 'name', label: 'Nombre' }, { value: 'records', label: 'Más registros' }]} onChange={onChange} />
    </OwnlevelThemeProvider>
  </SafeAreaInsetsContext.Provider>);
  await act(async () => { await Promise.resolve(); });

  fireEvent.press(view.getByTestId('exercise-order'));

  const sheet = view.getByTestId('exercise-order-sheet');
  const options = within(sheet).getAllByRole('radio');
  expect(options.map(option => option.props.accessibilityLabel)).toEqual(['Recientes', 'Nombre', 'Más registros']);
  expect(options.map(option => option.props.accessibilityState?.selected)).toEqual([true, false, false]);
  expect(within(sheet).getByRole('header', { name: 'Ordenar ejercicios' })).toBeTruthy();
  expect(StyleSheet.flatten(within(sheet).getByTestId('exercise-order-options-scroll').props.contentContainerStyle).paddingBottom).toBe(50);
  expect(within(sheet).getByRole('button', { name: 'Cerrar orden de ejercicios' })).toBeTruthy();

  fireEvent.press(options[1]!);
  expect(onChange).not.toHaveBeenCalled();
  fireEvent(view.UNSAFE_getByType(Modal), 'dismiss');
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith('name');

  fireEvent.press(view.getByTestId('exercise-order'));
  const current = within(view.getByTestId('exercise-order-sheet')).getByRole('radio', { name: 'Recientes' });
  fireEvent.press(current);
  expect(onChange).toHaveBeenCalledTimes(1);
  fireEvent(view.UNSAFE_getByType(Modal), 'dismiss');
});

it('limita también la lista de ejercicios únicos y deja libre el safe area real inferior', async () => {
  const onOpen = jest.fn();
  const entries = [{ lane: 'strict', row: { exerciseId: 'e1', name: 'Remo', exposures: 1, times: 'n' } },
    { lane: 'strict', row: { exerciseId: 'e2', name: 'Press', exposures: 1, times: 'n' } }] as unknown as ListEntry[];
  const view = render(<SafeAreaInsetsContext.Provider value={{ top: 47, bottom: 83, left: 0, right: 0 }}>
    <OwnlevelThemeProvider initialMode="light"><SingleGroup entries={entries} onOpen={onOpen} /></OwnlevelThemeProvider>
  </SafeAreaInsetsContext.Provider>);
  await act(async () => { await Promise.resolve(); });
  fireEvent.press(view.getByTestId('exercise-single-group'));

  const sheet = view.getByTestId('exercise-single-sheet');
  expect(StyleSheet.flatten(within(sheet).getByTestId('exercise-single-options-scroll').props.contentContainerStyle).paddingBottom).toBe(50);
  fireEvent.press(within(sheet).getByRole('button', { name: 'Press' }));
  expect(onOpen).not.toHaveBeenCalled();
  fireEvent(view.UNSAFE_getByType(Modal), 'dismiss');
  expect(onOpen).toHaveBeenCalledWith('e2');
});
