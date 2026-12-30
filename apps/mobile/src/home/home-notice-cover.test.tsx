import { act, render } from '@testing-library/react-native';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { useContext } from 'react';
import { Text } from 'react-native';

import { HomeNoticeCover } from './home-notice-cover';
import { homePreferencesStore, resetHomePreferencesForTests } from './home-preferences-storage';
import { SaveTicketCover } from '@/design-system';
import { mealDoneTicket, metricDoneTicket } from '@/nutrition/save-tickets';

let mockPath = '/home';
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: 'u1' } } }) }));
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const on = { disabled: false, onUndo: () => undefined, onClose: () => undefined };
function Notices() {
  const cover = useContext(SaveTicketCover), date = '2026-10-10';
  return <Text>{`${cover(metricDoneTicket({ id: 1, date, message: 'Peso: 78,4 kg', undo: null }, on)).detail} | ${cover(mealDoneTicket({ id: 2, date, message: 'Milanesa · 640 kcal' }, on)).detail}`}</Text>;
}
const tree = () => <HomeNoticeCover><Notices /></HomeNoticeCover>;
const PLAIN = 'Peso: 78,4 kg | Milanesa · 640 kcal';
beforeEach(() => { mockPath = '/home'; });

it('covers only over Inicio, and only what private mode covers', async () => {
  await resetHomePreferencesForTests('u1');
  const view = render(tree());
  expect(view.getByText(PLAIN)).toBeTruthy();
  await act(async () => { await homePreferencesStore('u1').update(current => ({ ...current, privateMode: true })); });
  expect(view.getByText('Peso: guardado | Milanesa · 640 kcal')).toBeTruthy();
  await act(async () => { await homePreferencesStore('u1').update(current => ({ ...current, privateCalories: true })); });
  expect(view.getByText('Peso: guardado | Milanesa')).toBeTruthy();
  // In Nutrición the same notice says what was saved; back on Inicio it is covered again.
  mockPath = '/nutrition'; view.rerender(tree());
  expect(view.getByText(PLAIN)).toBeTruthy();
  mockPath = '/home'; view.rerender(tree());
  expect(view.queryByText(PLAIN)).toBeNull();
});
it('covers when the device cannot say whether private mode was on', async () => {
  await resetHomePreferencesForTests();
  await homePreferencesStore('u1', { getItem: () => Promise.reject(new Error('locked')), setItem: async () => undefined }).load();
  expect(render(tree()).getByText('Peso: guardado | Milanesa')).toBeTruthy();
});
