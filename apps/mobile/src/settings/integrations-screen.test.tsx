import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import { INTEGRATION_CATALOG, type IntegrationActionId } from '@/integrations/catalog';
import { classifyExternalUrl } from '@/integrations/link';
import { quickActionsKey, resetQuickActionsForTests } from '@/integrations/quick-actions-storage';
import { IntegrationsSettingsScreen } from './integrations-screen';

let mockUser: string | null = 'owner';
let mockVariant: 'development' | 'daily' = 'development';
let mockFontScale = 1;
const mockCopy = jest.fn<(text: string) => void>();
jest.mock('@/platform/clipboard', () => ({ copyText: (text: string) => mockCopy(text) }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));
jest.mock('@/auth', () => ({
  useMobileAuth: () => ({ session: mockUser ? { user: { id: mockUser } } : null }),
}));
jest.mock('@/config/ios-variant', () => {
  const actual = jest.requireActual<typeof import('@/config/ios-variant')>('@/config/ios-variant');
  return { iosVariant: () => actual.iosVariant(mockVariant) };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const ids = Object.keys(INTEGRATION_CATALOG) as IntegrationActionId[];
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, right: 0, bottom: 34, left: 0 } };
const element = (showQuickActions?: boolean) => (
  <SafeAreaProvider initialMetrics={metrics}><OwnlevelThemeProvider initialMode="light">
    <IntegrationsSettingsScreen {...(showQuickActions === undefined ? {} : { showQuickActions })} />
  </OwnlevelThemeProvider></SafeAreaProvider>
);
const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  resetQuickActionsForTests();
  mockUser = 'owner';
  mockVariant = 'development';
  mockFontScale = 1;
  announce.mockImplementation(() => undefined);
});

describe('Ajustes › Integraciones', () => {
  it('lists the ten catalog actions by name, in a card per part of the app, with no text of their own', () => {
    const view = render(element());
    expect(ids).toHaveLength(10);
    for (const id of ids) expect(within(view.getByTestId(`integration-action-${id}`)).getAllByText(/./u)).toHaveLength(1);
    for (const domain of ['Entrenar', 'Nutrición', 'Métricas', 'Cuerpo']) expect(view.getByRole('header', { name: domain })).toBeTruthy();
    expect(view.getAllByText(/No guarda nada solo: confirmás vos/u)).toHaveLength(1);
    expect(view.getByText('Los enlaces solo funcionan con tu sesión iniciada.')).toBeTruthy();
    expect(view.queryByText(/Siri|Spotlight|Widget|Centro de control|Actividad de integraciones/i)).toBeNull();
    // The ten actions and the row with the steps; nothing shares.
    expect(view.getAllByRole('button')).toHaveLength(11);
    expect(view.queryByLabelText(/Compartir/u)).toBeNull();
  });

  it('«Cómo usarlo en Atajos» opens the steps in a sheet', () => {
    const view = render(element());
    expect(view.queryByText(/«Abrir direcciones URL»/u)).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Cómo usarlo en Atajos' }));
    expect(view.getByTestId('integrations-how-to')).toBeTruthy();
    expect(view.getByText(/agregá «Abrir direcciones URL»\. La encontrás buscando «Abrir URL»/u)).toBeTruthy();
  });

  describe.each<['development' | 'daily', string]>([['development', 'ownlevel-dev'], ['daily', 'ownlevel-daily']])('%s build', (variant, scheme) => {
    it.each(ids)(`copies ${scheme}://i/%s, which the F2.1 gate accepts as that action`, id => {
      mockVariant = variant;
      const view = render(element());
      fireEvent.press(view.getByTestId(`integration-action-${id}`));
      expect(mockCopy.mock.calls).toEqual([[`${scheme}://i/${id}`]]);
      expect(classifyExternalUrl(`${scheme}://i/${id}`, { scheme, today: '2026-12-17', devClient: false }))
        .toEqual({ kind: 'action', action: id, params: {} });
    });
  });

  it('says «Enlace copiado», aloud too and again for the next link, and it goes away', () => {
    jest.useFakeTimers();
    try {
      const view = render(element());
      fireEvent.press(view.getByRole('button', { name: 'Registrar peso' }));
      expect(view.getByText('Enlace copiado')).toBeTruthy();
      act(() => { jest.advanceTimersByTime(1500); });
      fireEvent.press(view.getByRole('button', { name: 'Registrar agua' }));
      expect(announce.mock.calls).toEqual([['Enlace copiado'], ['Enlace copiado']]);
      act(() => { jest.advanceTimersByTime(1500); });
      expect(view.getByText('Enlace copiado')).toBeTruthy();
      act(() => { jest.advanceTimersByTime(1000); });
      expect(view.queryByText('Enlace copiado')).toBeNull();
    } finally { jest.useRealTimers(); }
  });

  it('a copy that fails never says it was copied', () => {
    mockCopy.mockImplementationOnce(() => { throw new Error('no clipboard'); });
    const view = render(element());
    fireEvent.press(view.getByRole('button', { name: 'Registrar peso' }));
    expect(view.queryByText('Enlace copiado')).toBeNull();
    expect(announce).toHaveBeenCalledWith('No pudimos copiar el enlace. Probá de nuevo.');
  });

  it.each(['light', 'dark'] as const)('%s, large text: every name is whole', theme => {
    mockFontScale = 2;
    const view = render(<OwnlevelThemeProvider initialMode={theme}><IntegrationsSettingsScreen /></OwnlevelThemeProvider>);
    expect(view.getByText('Continuar entrenamiento').props.numberOfLines).toBeUndefined();
  });

  it('does not show quick actions until F2.2b', () => {
    const view = render(element());
    expect(view.queryByText('Acciones rápidas')).toBeNull();
    expect(view.queryByTestId('quick-actions-preview')).toBeNull();
  });
});

describe('Acciones rápidas section', () => {
  const stored = async () => JSON.parse((await AsyncStorage.getItem(quickActionsKey('owner')))!) as string[];
  const open = async () => {
    const view = render(element(true));
    await view.findByTestId('quick-actions-preview');
    return view;
  };
  const press = (view: ReturnType<typeof render>, name: string) =>
    act(async () => { fireEvent.press(view.getByRole('button', { name })); });
  const order = (view: ReturnType<typeof render>) =>
    view.getAllByTestId(/^quick-action-(?!line-)/).map(node => String(node.props.testID).replace('quick-action-', ''));

  it('starts with the four defaults and a preview of the menu', async () => {
    const view = await open();
    expect(order(view)).toEqual(['train.start', 'food.log', 'supplement.log', 'water.log']);
    expect(view.getByText('Elegidas · 4 de 4')).toBeTruthy();
    const preview = within(view.getByTestId('quick-actions-preview'));
    for (const title of ['Iniciar entrenamiento', 'Registrar comida', 'Registrar suplemento', 'Registrar agua']) expect(preview.getByText(title)).toBeTruthy();
    expect(preview.getByText(/«Continuar entrenamiento» pasa al primer lugar/)).toBeTruthy();
  });

  it('reorders with Subir and Bajar, stores the order and announces the new place', async () => {
    const view = await open();
    await press(view, 'Subir Registrar agua');
    expect(order(view)).toEqual(['train.start', 'food.log', 'water.log', 'supplement.log']);
    expect(announce).toHaveBeenLastCalledWith('Registrar agua, 3 de 4');
    await press(view, 'Bajar Iniciar o continuar entrenamiento');
    expect(order(view)).toEqual(['food.log', 'train.start', 'water.log', 'supplement.log']);
    expect(await stored()).toEqual(['food.log', 'train.start', 'water.log', 'supplement.log']);
  });

  it.each([[1, 'row'], [2, 'column']])('at font scale %s the reorder controls sit in a %s with the name', async (fontScale, direction) => {
    mockFontScale = fontScale as number;
    const view = await open();
    expect(StyleSheet.flatten(view.getByTestId('quick-action-line-train.start').props.style).flexDirection).toBe(direction);
  });

  it('Subir is disabled on the first row and Bajar on the last', async () => {
    const view = await open();
    expect(view.getByRole('button', { name: 'Subir Iniciar o continuar entrenamiento' }).props.accessibilityState.disabled).toBe(true);
    expect(view.getByRole('button', { name: 'Bajar Registrar agua' }).props.accessibilityState.disabled).toBe(true);
    expect(view.getByRole('button', { name: 'Bajar Registrar comida' }).props.accessibilityState.disabled).toBe(false);
  });

  it('with four picked, adding is disabled and says why; removing one makes room', async () => {
    const view = await open();
    expect(view.getByText('Ya elegiste 4. Quitá una para agregar otra.')).toBeTruthy();
    expect(view.getByRole('button', { name: 'Agregar Registrar peso' }).props.accessibilityState.disabled).toBe(true);
    await press(view, 'Quitar Registrar comida');
    expect(view.queryByText('Ya elegiste 4. Quitá una para agregar otra.')).toBeNull();
    await press(view, 'Agregar Registrar peso');
    expect(order(view)).toEqual(['train.start', 'supplement.log', 'water.log', 'weight.log']);
  });

  it('offers no separate «Continuar entrenamiento» to pick', async () => {
    const view = await open();
    expect(view.queryByRole('button', { name: 'Agregar Continuar entrenamiento' })).toBeNull();
  });

  it('with none picked, the preview says so', async () => {
    await AsyncStorage.setItem(quickActionsKey('owner'), '[]');
    const view = await open();
    expect(view.getByText('Sin acciones elegidas, el menú no muestra ninguna de OWNLEVEL.')).toBeTruthy();
  });

  it('shows the selection of the signed-in account, and none without one', async () => {
    await AsyncStorage.setItem(quickActionsKey('owner'), JSON.stringify(['weight.log']));
    const view = await open();
    expect(order(view)).toEqual(['weight.log']);
    mockUser = 'other';
    view.rerender(element(true));
    await view.findByText('Elegidas · 4 de 4');
    expect(order(view)).toEqual(['train.start', 'food.log', 'supplement.log', 'water.log']);
    mockUser = null;
    view.rerender(element(true));
    expect(view.queryByText('Acciones rápidas')).toBeNull();
  });

  it('a selection that cannot be read is not shown as empty, and can be retried', async () => {
    await AsyncStorage.setItem(quickActionsKey('owner'), JSON.stringify(['weight.log']));
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('disk'));
    const view = render(element(true));
    await view.findByText('No pudimos leer tus acciones rápidas en este iPhone.');
    expect(view.queryByTestId('quick-actions-preview')).toBeNull();
    await press(view, 'Reintentar');
    expect(order(view)).toEqual(['weight.log']);
  });

  it('says so when a change could not be stored', async () => {
    const view = await open();
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk'));
    await press(view, 'Quitar Registrar comida');
    expect(await view.findByText('El cambio se ve, pero no pudimos guardarlo en este iPhone.')).toBeTruthy();
  });
});
