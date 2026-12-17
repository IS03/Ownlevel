import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { AccessibilityInfo, Share, StyleSheet, type ShareAction } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import { INTEGRATION_CATALOG, type IntegrationActionId } from '@/integrations/catalog';
import { classifyExternalUrl } from '@/integrations/link';
import { quickActionsKey, resetQuickActionsForTests } from '@/integrations/quick-actions-storage';
import { IntegrationsSettingsScreen } from './integrations-screen';

let mockUser: string | null = 'owner';
let mockVariant: 'development' | 'daily' = 'development';
let mockFontScale = 1;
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
const element = (showQuickActions?: boolean) => (
  <OwnlevelThemeProvider initialMode="light">
    <IntegrationsSettingsScreen {...(showQuickActions === undefined ? {} : { showQuickActions })} />
  </OwnlevelThemeProvider>
);
const share = jest.spyOn(Share, 'share');
const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  resetQuickActionsForTests();
  mockUser = 'owner';
  mockVariant = 'development';
  mockFontScale = 1;
  share.mockResolvedValue({ action: 'sharedAction' } as ShareAction);
  announce.mockImplementation(() => undefined);
});

describe('Ajustes › Integraciones', () => {
  it('lists the ten catalog actions, each with what it opens and that it saves nothing by itself', () => {
    const view = render(element());
    expect(ids).toHaveLength(10);
    for (const id of ids) {
      const row = within(view.getByTestId(`integration-action-${id}`));
      expect(row.getByText(INTEGRATION_CATALOG[id].navigation === 'form'
        ? /^Abre .+ No guarda nada solo: confirmás vos\.$/
        : /^Abre .+ Solo abre, no guarda nada\.$/)).toBeTruthy();
    }
    expect(view.getByText('Registrar comida')).toBeTruthy();
    expect(view.getByText('Abre Nutrición con el menú para agregar. No guarda nada solo: confirmás vos.')).toBeTruthy();
    expect(view.getByText('Abre el entrenamiento que tengas en curso. Solo abre, no guarda nada.')).toBeTruthy();
  });

  it('groups them by domain, under headers', () => {
    const view = render(element());
    for (const domain of ['Entrenar', 'Nutrición', 'Métricas', 'Cuerpo']) {
      expect(view.getByRole('header', { name: domain })).toBeTruthy();
    }
  });

  it('explains «Abrir URL» and promises nothing about Siri or Spotlight', () => {
    const view = render(element());
    expect(view.getByText(/agregá la acción «Abrir direcciones URL»\. La encontrás buscando «Abrir URL»/)).toBeTruthy();
    expect(view.queryByText(/Siri|Spotlight|Widget|Centro de control|Actividad de integraciones/i)).toBeNull();
  });

  it('shows the fixed security text, without controls', () => {
    const view = render(element());
    expect(view.getByText('Para usar un enlace tenés que tener la sesión iniciada.')).toBeTruthy();
    expect(view.getByText('Un enlace nunca guarda datos: abre la app y confirmás vos.')).toBeTruthy();
    expect(view.getByText('Otra cuenta no hereda tus acciones.')).toBeTruthy();
    expect(view.queryAllByRole('switch')).toHaveLength(0);
    // The only controls on the screen are the ten share buttons.
    expect(view.getAllByRole('button')).toHaveLength(10);
  });

  describe.each<['development' | 'daily', string]>([['development', 'ownlevel-dev'], ['daily', 'ownlevel-daily']])('%s build', (variant, scheme) => {
    it.each(ids)(`shares ${scheme}://i/%s, which the F2.1 gate accepts as that action`, async id => {
      mockVariant = variant;
      const view = render(element());
      const row = within(view.getByTestId(`integration-action-${id}`));
      await act(async () => { fireEvent.press(row.getByRole('button', { name: /^Compartir enlace de / })); });
      expect(share).toHaveBeenCalledTimes(1);
      expect(share).toHaveBeenCalledWith({ url: `${scheme}://i/${id}` });
      expect(classifyExternalUrl(`${scheme}://i/${id}`, { scheme, today: '2026-12-17', devClient: false }))
        .toEqual({ kind: 'action', action: id, params: {} });
    });
  });

  it('a share that fails says so under its action, and announces it', async () => {
    share.mockRejectedValueOnce(new Error('no sheet'));
    const view = render(element());
    await act(async () => { fireEvent.press(view.getByLabelText('Compartir enlace de Registrar peso')); });
    expect(within(view.getByTestId('integration-action-weight.log')).getByText('No pudimos abrir Compartir. Probá de nuevo.')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('No pudimos abrir Compartir. Probá de nuevo.');
  });

  it('VoiceOver reads each action as one sentence, then its share button with the action name', () => {
    const view = render(element());
    expect(view.getByLabelText('Registrar peso. Abre la hoja de peso. No guarda nada solo: confirmás vos.')).toBeTruthy();
    expect(view.getByRole('button', { name: 'Compartir enlace de Registrar peso' })).toBeTruthy();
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
