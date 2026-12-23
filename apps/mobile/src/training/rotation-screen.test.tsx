import { act, fireEvent, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AccessibilityInfo } from 'react-native';

import { OwnlevelThemeProvider, type ThemeMode } from '@/design-system';
import { RotationScreen, rotationSummary } from './rotation-screen';
import { resetRotationForTests, rotationKey } from './rotation-storage';

let mockFontScale = 1;
let mockRead: { status: string; current?: unknown };
const mockRefresh = jest.fn();
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 393, height: 852, scale: 3, fontScale: mockFontScale }) }));
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: {} }) }));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: 'owner' } } }) }));
jest.mock('@/api/use-cached-read', () => ({ useCachedRead: () => ({ refresh: mockRefresh, state: mockRead }) }));

const routine = (id: string, name: string, isActive = true) => ({ id, name, isActive });
const read = (...routines: ReturnType<typeof routine>[]) => ({ status: 'ready', current: { confirmedAt: 1, data: { routines: { status: 'ok', data: routines } } } });
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
async function show(theme: ThemeMode = 'light') { const view = render(<OwnlevelThemeProvider initialMode={theme}><RotationScreen /></OwnlevelThemeProvider>); await settle(); return view; }
const lines = (view: Awaited<ReturnType<typeof show>>) => view.queryAllByTestId(/^rotation-routine-/).map(line => String(line.props.testID).slice('rotation-routine-'.length));
const stored = async () => JSON.parse((await AsyncStorage.getItem(rotationKey('owner'))) ?? 'null') as unknown;

beforeEach(async () => {
  await AsyncStorage.clear(); await resetRotationForTests(); jest.clearAllMocks(); mockFontScale = 1;
  mockRead = read(routine('push', 'Push'), routine('pull', 'Pull'), routine('old', 'Vieja', false), routine('legs', 'Piernas'));
});

describe('Entrenar › Rutinas › Rotación', () => {
  it('starts off, with no list, and stores nothing by opening', async () => {
    const view = await show();
    expect(view.getByRole('switch', { name: 'Usar rotación' }).props.value).toBe(false);
    expect(lines(view)).toEqual([]);
    expect(await stored()).toBeNull();
  });
  it.each<[ThemeMode, number]>([['light', 1], ['dark', 1], ['light', 2]])('orders and skips the active routines (%s, letra %p)', async (theme, fontScale) => {
    mockFontScale = fontScale;
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const view = await show(theme);
    fireEvent(view.getByRole('switch', { name: 'Usar rotación' }), 'valueChange', true);
    await settle();
    expect(lines(view)).toEqual(['push', 'pull', 'legs']);
    expect(view.getByRole('button', { name: 'Subir Push' }).props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(view.getByRole('button', { name: 'Subir Piernas' }));
    fireEvent(view.getByRole('switch', { name: 'Incluir Push en la rotación' }), 'valueChange', false);
    await settle();
    expect(lines(view)).toEqual(['push', 'legs', 'pull']);
    expect(say).toHaveBeenLastCalledWith('Piernas, 2 de 3');
    expect(await stored()).toEqual({ enabled: true, order: ['push', 'legs', 'pull'], skipped: ['push'] });
    say.mockRestore();
  });
  it('says so when all are skipped or there are none', async () => {
    await resetRotationForTests('owner', { enabled: true, skipped: ['push', 'pull', 'legs'] });
    const view = await show();
    expect(view.getByText('Están todas salteadas, así que no hay una que siga.')).toBeTruthy(); view.unmount();
    mockRead = read(routine('old', 'Vieja', false));
    expect((await show()).getByText('No tenés rutinas activas para rotar.')).toBeTruthy();
  });
  it('a failed refresh keeps the last list and says so', async () => {
    mockRead = { status: 'unavailable', previous: read(routine('push', 'Push')).current } as typeof mockRead;
    const view = await show();
    expect(view.getByText('No se pudo actualizar. Mostramos la última lectura confirmada.')).toBeTruthy();
    expect(view.getByRole('switch', { name: 'Usar rotación' })).toBeTruthy();
  });
  it('without the routines it offers a retry, never an empty rotation', async () => {
    mockRead = { status: 'unavailable' };
    const view = await show();
    expect(view.queryByRole('switch')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Reintentar' }));
    expect(mockRefresh).toHaveBeenCalled();
  });
  it('the row of Rutinas sums it up', () => {
    const active = [{ id: 'a' }, { id: 'b' }], of = (enabled: boolean, skipped: string[] = []) => rotationSummary({ status: 'ready', persistenceFailed: false, preferences: { enabled, order: [], skipped } }, active);
    expect([of(false), of(true), of(true, ['a']), of(true, ['gone'])]).toEqual(['Apagada', '2 rutinas', '1 de 2 rutinas', '2 rutinas']);
  });
});
