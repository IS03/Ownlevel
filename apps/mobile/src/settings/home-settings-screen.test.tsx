import { act, fireEvent, render, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AccessibilityInfo, Alert, StyleSheet } from 'react-native';

import type { MetricDefinition } from '@/api/metric-definitions';
import { OwnlevelThemeProvider, type ThemeMode } from '@/design-system';
import { homePreferencesKey, resetHomePreferencesForTests } from '@/home/home-preferences-storage';
import { rememberMetricPresentation } from '@/metrics/presentation-resource';
import { HomeSettingsScreen } from './home-settings-screen';

let mockUser = 'owner', mockFontScale = 1;
const mockPush = jest.fn();
let mockDefinitions: MetricDefinition[] = [];
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 393, height: 852, scale: 3, fontScale: mockFontScale }) }));
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockClient = {};
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: mockUser } } }) }));
jest.mock('@/metrics/presentation-provider', () => ({ useMetricPresentations: () => mockDefinitions }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('./native-segmented', () => jest.requireActual('./native-segmented.tsx'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

const definition = (id: string, name: string, sortOrder: number, isActive = true) => ({ id, name, sortOrder, isActive } as unknown as MetricDefinition);
const screen = (theme: ThemeMode = 'light') => <OwnlevelThemeProvider initialMode={theme}><HomeSettingsScreen /></OwnlevelThemeProvider>;
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
async function show(theme?: ThemeMode) { const view = render(screen(theme)); await settle(); return view; }
const stored = async (user = 'owner') => JSON.parse((await AsyncStorage.getItem(homePreferencesKey(user))) ?? 'null') as Record<string, unknown> | null;
type View = Awaited<ReturnType<typeof show>>;
const order = (view: View, box: string, prefix: string) => within(view.getByTestId(box)).getAllByTestId(new RegExp(`^${prefix}`)).map(line => line.props.testID.slice(prefix.length));

beforeEach(async () => {
  await AsyncStorage.clear();
  await resetHomePreferencesForTests();
  jest.clearAllMocks();
  mockUser = 'owner'; mockFontScale = 1;
  mockDefinitions = [definition('sleep', 'Sueño', 0), definition('steps', 'Pasos', 1), definition('old', 'Vieja', 2, false)];
});

describe('Ajustes → Inicio', () => {
  it('lists only the modules Inicio has, all on, and stores nothing by opening', async () => {
    const view = await show();
    expect(order(view, 'home-settings-modules', 'home-module-')).toEqual(['training', 'nutrition', 'supplements', 'week', 'metrics', 'progress']);
    expect(view.getByRole('switch', { name: 'Mostrar Progreso en Inicio' }).props.value).toBe(true);
    expect(view.getByRole('switch', { name: 'Ahora' }).props.value).toBe(true);
    expect(view.getByRole('switch', { name: 'Balance estimado' }).props.value).toBe(false);
    expect(await stored()).toBeNull();
  });
  it('orders with buttons a screen reader can use, says the new place, and stops at the ends', async () => {
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const view = await show();
    expect(view.getByRole('button', { name: 'Subir Entrenamiento' }).props.accessibilityState).toMatchObject({ disabled: true });
    expect(view.getByRole('button', { name: 'Bajar Progreso' }).props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(view.getByRole('button', { name: 'Subir Progreso' }));
    await settle();
    expect(order(view, 'home-settings-modules', 'home-module-').slice(-2)).toEqual(['progress', 'metrics']);
    expect(say).toHaveBeenLastCalledWith('Progreso, 5 de 6');
    expect((await stored())!.order).toEqual(['training', 'nutrition', 'supplements', 'week', 'progress', 'metrics']);
    say.mockRestore();
  });
  it('hiding Entrenamiento also explains why «Ahora» cannot change, and keeps its choice', async () => {
    const view = await show();
    fireEvent(view.getByRole('switch', { name: 'Mostrar Entrenamiento en Inicio' }), 'valueChange', false);
    await settle();
    expect(view.getByRole('switch', { name: 'Ahora' }).props).toMatchObject({ disabled: true, value: true });
    expect(view.getByText('Es parte de Entrenamiento, que está oculto.')).toBeTruthy();
    expect(view.getByText(/siempre vas a poder volver a ella/u)).toBeTruthy();
    expect(await stored()).toMatchObject({ hidden: ['training'], nowRow: true });
  });
  it('has its own metrics: active ones only, from the order of Nutrición', async () => {
    const view = await show();
    expect(view.getByText('2 de 2')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Métricas de Inicio' }));
    expect(order(view, 'home-settings-metrics', 'home-metric-')).toEqual(['sleep', 'steps']);
    expect(view.queryByText('Vieja')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Bajar Sueño' }));
    fireEvent(view.getByRole('switch', { name: 'Mostrar Sueño en Inicio' }), 'valueChange', false);
    await settle();
    expect(view.getByText('1 de 2')).toBeTruthy();
    expect((await stored())!.metrics).toEqual({ order: ['steps', 'sleep'], hidden: ['sleep'] });
    fireEvent.press(view.getByRole('button', { name: 'Crear o archivar métricas' }));
    expect(mockPush).toHaveBeenCalledWith('/settings/metrics');
  });
  it('an empty list is «no metrics» only once a reading said so', async () => {
    mockDefinitions = [];
    const view = await show();
    fireEvent.press(view.getByRole('button', { name: 'Métricas de Inicio' }));
    expect(view.getByText('Todavía no pudimos cargar tus métricas.')).toBeTruthy(); view.unmount();
    rememberMetricPresentation(mockClient as never, 'owner', []);
    const read = await show();
    fireEvent.press(read.getByRole('button', { name: 'Métricas de Inicio' }));
    expect(read.getByText('No hay métricas activas para mostrar.')).toBeTruthy();
  });
  it('density is one of two, and large text says it uses Cómoda', async () => {
    const view = await show();
    expect(view.getByRole('radio', { name: 'Cómoda' }).props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.press(view.getByRole('radio', { name: 'Compacta' }));
    await settle();
    expect(await stored()).toMatchObject({ density: 'compact' });
    expect(view.queryByText(/usa siempre Cómoda/u)).toBeNull(); view.unmount();
    mockFontScale = 2;
    expect((await show()).getByText(/usa siempre Cómoda/u)).toBeTruthy();
  });
  it('private mode is off at first; calories wait for it, and it promises no lock', async () => {
    const view = await show();
    const calories = () => view.getByRole('switch', { name: 'Ocultar también calorías' });
    expect(view.getByRole('switch', { name: 'Ocultar peso y medidas' }).props.value).toBe(false);
    expect(calories().props).toMatchObject({ disabled: true, value: false });
    fireEvent(view.getByRole('switch', { name: 'Ocultar peso y medidas' }), 'valueChange', true);
    await settle();
    fireEvent(calories(), 'valueChange', true);
    await settle();
    expect(await stored()).toMatchObject({ privateMode: true, privateCalories: true });
    expect(view.getByText(/no reemplaza el bloqueo del teléfono/u)).toBeTruthy();
  });
  it('resets only after confirming', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const view = await show();
    fireEvent(view.getByRole('switch', { name: 'Balance estimado' }), 'valueChange', true);
    fireEvent.press(view.getByRole('button', { name: 'Bajar Entrenamiento' }));
    fireEvent.press(view.getByRole('button', { name: 'Restablecer Inicio' }));
    await settle();
    expect(await stored()).toMatchObject({ balance: true });
    act(() => { alert.mock.calls[0]![2]!.find(button => button.text === 'Restablecer')!.onPress!(); });
    await settle();
    expect(await stored()).toMatchObject({ balance: false, hidden: [], metrics: null });
    expect(order(view, 'home-settings-modules', 'home-module-')[0]).toBe('training');
    alert.mockRestore();
  });
  it('another account sees its own Inicio, never the previous one', async () => {
    const view = await show();
    fireEvent(view.getByRole('switch', { name: 'Mostrar Progreso en Inicio' }), 'valueChange', false);
    await settle();
    mockUser = 'other';
    view.rerender(screen());
    await settle();
    expect(view.getByRole('switch', { name: 'Mostrar Progreso en Inicio' }).props.value).toBe(true);
    expect(await stored('other')).toBeNull();
    mockUser = 'owner';
    view.rerender(screen());
    expect(view.getByRole('switch', { name: 'Mostrar Progreso en Inicio' }).props.value).toBe(false);
  });
  it('says when the device cannot read them, and the retry does', async () => {
    const read = jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('locked'));
    const view = await show();
    expect(view.getByTestId('home-settings-unreadable')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Reintentar' }));
    await settle();
    expect(view.getByTestId('home-settings-modules')).toBeTruthy();
    read.mockRestore();
  });
  it.each(['light', 'dark'] as const)('with large text the controls go below the name, 44 pt each (%s)', async theme => {
    mockFontScale = 2;
    const view = await show(theme);
    expect(StyleSheet.flatten(view.getByTestId('home-module-week').props.style)).toMatchObject({ flexDirection: 'column' });
    expect(StyleSheet.flatten(view.getByRole('button', { name: 'Subir Esta semana' }).props.style)).toMatchObject({ width: 44, minHeight: 44 });
  });
});
