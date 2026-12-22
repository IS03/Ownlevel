/** Regla de selectores compactos (design-2.0.md): el menú nativo real de cada faceta, sobre el envoltorio instalado de @expo/ui. */
import { act, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { ReactNode } from 'react';
import { darkColors, lightColors, OwnlevelThemeProvider } from '@/design-system';
import { CatalogFacetMenu } from './catalog-facet-menu.ios';

jest.mock('expo', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ...jest.requireActual<object>('expo'), requireNativeView: (_module: string, name: string) =>
    function NativeView({ children, ...props }: { children?: ReactNode }) { return <View {...props} testID={`native-${name}`}>{children}</View>; } };
});
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn() }));
const haptic = jest.requireMock<{ triggerMetricHaptic: jest.Mock }>('@/platform/haptics').triggerMetricHaptic;

const options = [{ value: 'pecho', label: 'Pecho' }, { value: 'espalda', label: 'Espalda' }, { value: 'bíceps', label: 'Bíceps' }];
function menu(selected: string[], dark = false) {
  const onToggle = jest.fn(), onClear = jest.fn();
  return { ...render(<OwnlevelThemeProvider initialMode={dark ? 'dark' : 'light'}><CatalogFacetMenu title="Grupo" options={options} selected={selected} onToggle={onToggle} onClear={onClear} /></OwnlevelThemeProvider>), onToggle, onClear };
}
const hidden = { includeHiddenElements: true };

beforeEach(() => { haptic.mockReset(); });

describe('menú nativo por faceta', () => {
  it('muestra el nombre, el valor elegido o el valor y cuántos más; VoiceOver los lee todos', () => {
    for (const [selected, label, spoken] of [[[], 'Grupo', 'Grupo: todos'], [['espalda'], 'Espalda', 'Grupo: Espalda'], [['bíceps', 'pecho'], 'Pecho +1', 'Grupo: Pecho, Bíceps']] as const) {
      const view = menu([...selected]);
      expect(view.getByText(label, hidden)).toBeTruthy();
      expect(view.getByTestId('native-MenuView').props.modifiers).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'accessibilityLabel', label: spoken })]));
      view.unmount();
    }
  });

  it('queda abierto al marcar, refleja lo elegido y avisa cada cambio con un tic', () => {
    const view = menu(['pecho']);
    expect(view.getByTestId('native-MenuView').props.modifiers).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'menuActionDismissBehavior', behavior: 'disabled' })]));
    const toggles = view.getAllByTestId('native-ToggleView');
    expect(toggles.map((toggle) => [toggle.props.label, toggle.props.isOn])).toEqual([['Todos', false], ['Pecho', true], ['Espalda', false], ['Bíceps', false]]);
    act(() => { toggles[2].props.onIsOnChange({ nativeEvent: { isOn: true } }); });
    act(() => { toggles[1].props.onIsOnChange({ nativeEvent: { isOn: true } }); }); // ya estaba así: nada cambia
    expect(view.onToggle.mock.calls).toEqual([['espalda']]);
    expect(haptic).toHaveBeenCalledTimes(1);
  });

  it('«Todos» está marcado sin nada elegido y limpia solo si hay algo', () => {
    const empty = menu([]), all = empty.getAllByTestId('native-ToggleView')[0];
    expect(all.props.isOn).toBe(true);
    act(() => { all.props.onIsOnChange({ nativeEvent: { isOn: false } }); });
    expect(empty.onClear).not.toHaveBeenCalled();
    expect(haptic).not.toHaveBeenCalled();
    empty.unmount();
    const view = menu(['pecho']);
    act(() => { view.getAllByTestId('native-ToggleView')[0].props.onIsOnChange({ nativeEvent: { isOn: true } }); });
    expect(view.onClear).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('lleva el acento y el esquema de la app (oscuro=%s)', (dark) => {
    const host = menu([], dark).getByTestId('native-HostView');
    expect(host.props.colorScheme).toBe(dark ? 'dark' : 'light');
    expect(host.props.seedColor).toBe((dark ? darkColors : lightColors).primary);
  });
});
