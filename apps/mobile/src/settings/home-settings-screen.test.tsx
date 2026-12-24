import { act, fireEvent, render, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AccessibilityInfo, Alert, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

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
const screen = (theme: ThemeMode = 'light') => <GestureHandlerRootView><OwnlevelThemeProvider initialMode={theme}><HomeSettingsScreen /></OwnlevelThemeProvider></GestureHandlerRootView>;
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
  it('each module is a name and a switch, all on, and opening stores nothing', async () => {
    const view = await show();
    expect(order(view, 'home-settings-modules', 'home-module-')).toEqual(['training', 'nutrition', 'supplements', 'week', 'metrics', 'progress']);
    expect(view.getByRole('switch', { name: 'Mostrar Progreso en Inicio' }).props.value).toBe(true);
    expect(view.queryByRole('button', { name: /^(Subir|Bajar)/u })).toBeNull();
    for (const gone of ['Ahora', 'Balance estimado', 'Incluir calorías']) expect(view.queryByText(gone)).toBeNull();
    expect(await stored()).toBeNull();
  });
  it('«Ordenar» shows the handles; a screen reader moves a module one place and hears where it is', async () => {
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const view = await show();
    fireEvent.press(view.getByRole('button', { name: 'Ordenar módulos' }));
    expect(view.queryByRole('switch', { name: /^Mostrar/u })).toBeNull();
    const act_ = (title: string, actionName: string) => fireEvent(view.getByLabelText(`Ordenar ${title}`), 'accessibilityAction', { nativeEvent: { actionName } });
    act_('Progreso', 'increment'); act_('Entrenamiento', 'decrement');
    await settle();
    expect(await stored()).toBeNull();
    act_('Progreso', 'decrement');
    await settle();
    expect(say).toHaveBeenLastCalledWith('Progreso, 5 de 6');
    expect((await stored())!.order).toEqual(['training', 'nutrition', 'supplements', 'week', 'progress', 'metrics']);
    fireEvent.press(view.getByRole('button', { name: 'Terminar de ordenar módulos' }));
    expect(order(view, 'home-settings-modules', 'home-module-').slice(-2)).toEqual(['progress', 'metrics']);
    say.mockRestore();
  });
  it('hiding Entrenamiento says a session in progress is still there', async () => {
    const view = await show();
    expect(view.queryByText(/Una sesión en curso/u)).toBeNull();
    fireEvent(view.getByRole('switch', { name: 'Mostrar Entrenamiento en Inicio' }), 'valueChange', false);
    await settle();
    expect(view.getByText('Una sesión en curso se sigue viendo en Inicio.')).toBeTruthy();
    expect(await stored()).toMatchObject({ hidden: ['training'] });
  });
  it('the metrics are inside Métricas, by name; hiding the module hides them and keeps the choice', async () => {
    const view = await show();
    expect(within(view.getByTestId('home-module-metrics')).getByText('Sueño, Pasos')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Qué métricas' }));
    expect(order(view, 'home-settings-metrics', 'home-metric-')).toEqual(['sleep', 'steps']);
    expect(view.queryByText('Vieja')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Ordenar métricas' }));
    fireEvent(view.getByLabelText('Ordenar Sueño'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    await settle();
    fireEvent.press(view.getByRole('button', { name: 'Terminar de ordenar métricas' }));
    fireEvent(view.getByRole('switch', { name: 'Mostrar Sueño en Inicio' }), 'valueChange', false);
    await settle();
    expect((await stored())!.metrics).toEqual({ order: ['steps', 'sleep'], hidden: ['sleep'] });
    fireEvent.press(view.getByRole('button', { name: 'Crear o archivar métricas' }));
    expect(mockPush).toHaveBeenCalledWith('/settings/metrics');
    fireEvent(view.getByRole('switch', { name: 'Mostrar Métricas en Inicio' }), 'valueChange', false);
    await settle();
    expect(view.queryByRole('button', { name: 'Qué métricas' })).toBeNull();
    expect((await stored())!.metrics).toEqual({ order: ['steps', 'sleep'], hidden: ['sleep'] });
  });
  it('an empty list is «no metrics» only once a reading said so', async () => {
    mockDefinitions = [];
    const view = await show();
    fireEvent.press(view.getByRole('button', { name: 'Qué métricas' }));
    expect(view.getByText('Todavía no pudimos cargar tus métricas.')).toBeTruthy(); view.unmount();
    rememberMetricPresentation(mockClient as never, 'owner', []);
    const read = await show();
    fireEvent.press(read.getByRole('button', { name: 'Qué métricas' }));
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
  it('private mode is one switch; calories appear only while it is on, and keep their choice', async () => {
    const view = await show();
    const toggle = (name: string, value: boolean) => fireEvent(view.getByRole('switch', { name }), 'valueChange', value);
    expect(view.getByRole('switch', { name: 'Modo privado' }).props.value).toBe(false);
    toggle('Modo privado', true); await settle();
    expect(view.getByRole('switch', { name: 'Incluir calorías' }).props.value).toBe(false);
    toggle('Incluir calorías', true); await settle();
    expect(await stored()).toMatchObject({ privateMode: true, privateCalories: true });
    toggle('Modo privado', false); await settle();
    expect(view.queryByRole('switch', { name: 'Incluir calorías' })).toBeNull();
    expect(await stored()).toMatchObject({ privateMode: false, privateCalories: true });
  });
  it('resets only after confirming, as a destructive action, and leaves the balance of Nutrición', async () => {
    await resetHomePreferencesForTests();
    await AsyncStorage.setItem(homePreferencesKey('owner'), JSON.stringify({ balance: true, hidden: ['training'] }));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const view = await show();
    fireEvent.press(view.getByRole('button', { name: 'Restablecer Inicio' }));
    await settle();
    expect(await stored()).toMatchObject({ hidden: ['training'] });
    const confirm = alert.mock.calls[0]![2]!.find(button => button.text === 'Restablecer')!;
    expect(confirm.style).toBe('destructive');
    act(() => { confirm.onPress!(); });
    await settle();
    expect(await stored()).toMatchObject({ balance: true, hidden: [], metrics: null });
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
  it.each(['light', 'dark'] as const)('with large text the handle keeps its 44 pt (%s)', async theme => {
    mockFontScale = 2;
    const view = await show(theme);
    fireEvent.press(view.getByRole('button', { name: 'Ordenar módulos' }));
    expect(StyleSheet.flatten(view.getByTestId('order-drag-week').props.style)).toMatchObject({ width: 44, height: 44 });
  });
});
