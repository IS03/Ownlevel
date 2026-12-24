import { act, fireEvent, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_MEAL_MOMENT_BANDS } from '@/api/nutrition-moment-bands';
import { OwnlevelThemeProvider } from '@/design-system';
import { homePreferencesKey, resetHomePreferencesForTests } from '@/home/home-preferences-storage';
import { NutritionSettingsScreen } from './nutrition-settings-screen';

const mockPush = jest.fn();
let mockMoments: unknown = null;
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: 'owner' } } }) }));
jest.mock('@/nutrition/moment-bands-provider', () => ({ useMealMomentBands: () => mockMoments }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

const settle = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
async function show() { const view = render(<OwnlevelThemeProvider initialMode="dark"><NutritionSettingsScreen /></OwnlevelThemeProvider>); await settle(); return view; }

beforeEach(async () => { await AsyncStorage.clear(); await resetHomePreferencesForTests(); jest.clearAllMocks(); mockMoments = null; });

describe('Ajustes › Nutrición', () => {
  it('the balance chosen before is still on here, and changing it touches nothing else', async () => {
    await AsyncStorage.setItem(homePreferencesKey('owner'), JSON.stringify({ balance: true, hidden: ['week'], density: 'compact' }));
    const view = await show();
    const balance = view.getByRole('switch', { name: 'Balance estimado' });
    expect(balance.props.value).toBe(true);
    fireEvent(balance, 'valueChange', false);
    await settle();
    expect(JSON.parse((await AsyncStorage.getItem(homePreferencesKey('owner')))!)).toMatchObject({ balance: false, hidden: ['week'], density: 'compact' });
  });
  it('leads to the meal times', async () => {
    mockMoments = { bands: DEFAULT_MEAL_MOMENT_BANDS, state: { availability: 'ok' } };
    const view = await show();
    fireEvent.press(view.getByRole('button', { name: 'Horarios de comidas' }));
    expect(mockPush).toHaveBeenCalledWith('/settings/meal-moments');
  });
  it('preferences that cannot be read are not shown as off', async () => {
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('locked'));
    const view = await show();
    expect(view.queryByRole('switch')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Reintentar' }));
    await settle();
    expect(view.getByRole('switch', { name: 'Balance estimado' })).toBeTruthy();
  });
});
