import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, StyleSheet, Text, TextInput } from 'react-native';
import { OwnlevelThemeProvider, accentOf, accents, defaultAppearance, paletteAccents, palettes, useOwnlevelTheme, type Appearance, type AppearanceStorage, type ThemeMode } from '@/design-system';
import { AppearanceSettingsScreen, appearanceSummary } from './appearance-screen';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ fontScale: mockFontScale, height: 844, scale: 3, width: 390 }) }));
jest.mock('./native-segmented', () => ({
  SettingsSegmented: (props: import('./native-segmented').SettingsSegmentedProps<string>) => {
    const { SegmentedControl } = jest.requireActual<typeof import('@/design-system')>('@/design-system');
    return <SegmentedControl {...props} />;
  },
}));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), haptics: { selection: jest.fn() }, triggerHaptic: jest.fn() }));

let theme: ReturnType<typeof useOwnlevelTheme>;
const capture = (value: typeof theme) => { theme = value; };
let mounts = 0, unmounts = 0;
/** Something in progress elsewhere in the app: a draft and a running count. */
function Work() {
  const value = useOwnlevelTheme(), [draft, setDraft] = useState('');
  useEffect(() => { capture(value); });
  useEffect(() => { mounts += 1; return () => { unmounts += 1; }; }, []);
  return <><TextInput testID="draft" value={draft} onChangeText={setDraft} /><Text testID="work">{value.appearance.palette}</Text></>;
}
const open = async (initialAppearance?: Partial<Appearance>, storage?: AppearanceStorage, initialMode: ThemeMode = 'light') => {
  const view = render(<OwnlevelThemeProvider initialMode={initialMode} initialAppearance={initialAppearance} appearancePersistence={storage}><Work /><AppearanceSettingsScreen /></OwnlevelThemeProvider>);
  await act(async () => undefined);
  return view;
};
const pick = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));

beforeEach(() => { mounts = 0; unmounts = 0; jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false); });
afterEach(() => { mockFontScale = 1; jest.restoreAllMocks(); });

describe('Ajustes › Apariencia', () => {
  it('every choice applies at once, and what was in progress stays mounted with what it had', async () => {
    const write = jest.fn(async () => undefined);
    await open(undefined, { read: async () => ({}), write });
    fireEvent.changeText(screen.getByTestId('draft'), '82,5');
    pick('Oscuro'); expect(theme.mode).toBe('dark');
    pick('Cobre oscuro'); expect(theme.colors.background).toBe(palettes.cobre.grounds.dark.bg);
    pick('Perla'); expect(theme.colors.action).toBe(accents.perla.fill);
    pick('Serif'); expect(theme.font.design).toBe('serif');
    pick('Intenso'); expect(theme.appearance.depth).toBe('intenso');
    pick('Sólida'); expect(theme.appearance.glass).toBe('solida');
    await act(async () => undefined);
    expect(write).toHaveBeenLastCalledWith({ palette: 'cobre', accents: { cobre: 'perla' }, font: 'serif', depth: 'intenso', glass: 'solida' });
    expect(screen.getByTestId('draft').props.value).toBe('82,5');
    expect([mounts, unmounts]).toEqual([1, 0]);
  });

  it.each(Object.keys(palettes) as (keyof typeof palettes)[])('%s offers only the accents whose contrast is proven on it', async palette => {
    await open({ palette });
    for (const id of Object.keys(accents) as (keyof typeof accents)[]) {
      expect(screen.queryAllByRole('radio', { name: accents[id].name })).toHaveLength(paletteAccents[palette].includes(id) ? 1 : 0);
    }
    expect(screen.getByRole('radio', { name: accents[accentOf({ palette, accents: {} })].name })).toBeChecked();
  });

  it('each miniature is drawn in its own palette, whichever is in use', async () => {
    await open({ palette: 'oliva' });
    for (const id of Object.keys(palettes) as (keyof typeof palettes)[]) {
      const found = screen.getByRole('radio', { name: palettes[id].name }).findAll(node => typeof node.type === 'string').map(node => StyleSheet.flatten(node.props.style)?.backgroundColor);
      expect(found).toContain(palettes[id].grounds.light.bg);
    }
  });

  it('restores the default look, only after asking', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const chosen: Appearance = { palette: 'grafito', accents: { grafito: 'malva' }, font: 'redondeada', depth: 'suave', glass: 'reducida' };
    await open(chosen, undefined, 'dark');
    fireEvent.press(screen.getByRole('button', { name: 'Restaurar apariencia predeterminada' }));
    expect(theme.appearance).toEqual(chosen);
    act(() => alert.mock.calls[0]![2]!.find(button => button.text === 'Restaurar')!.onPress!());
    expect(theme.appearance).toEqual(defaultAppearance);
    expect(theme.mode).toBe('system');
  });

  it('with Reduce Transparency on in iOS, says that it decides and does not offer a choice that would do nothing', async () => {
    jest.mocked(AccessibilityInfo.isReduceTransparencyEnabled).mockResolvedValue(true);
    await open();
    expect(screen.getByText(/los controles se ven sólidos con cualquier opción/)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Reducida' })).toBeDisabled();
  });

  it('a choice that could not be saved is applied and says so', async () => {
    await open(undefined, { read: async () => ({}), write: async () => { throw new Error('full'); } });
    pick('Oliva mineral'); await act(async () => undefined);
    expect(theme.appearance.palette).toBe('oliva');
    expect(screen.getByText(/no pudimos guardarlo/)).toBeTruthy();
  });

  it('the preview is one picture: an example, with nothing to press and no figures', async () => {
    await open();
    const preview = screen.getByRole('image', { name: 'Ejemplo de cómo se ve la app con lo que elegiste' });
    const texts = preview.findAllByType(Text).flatMap(node => node.props.children).filter(child => typeof child === 'string');
    expect(texts).toContain('EJEMPLO');
    expect(texts.join('')).not.toMatch(/\d/);
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
  });

  it('large text stacks the typefaces', async () => {
    mockFontScale = 2; await open();
    expect(StyleSheet.flatten(screen.getByLabelText('Tipografía').props.style).flexDirection).toBe('column');
  });

  it('says the look in one line for Ajustes', () => {
    expect(appearanceSummary(defaultAppearance, 'system')).toBe('Azul nocturno · modo del sistema');
    expect(appearanceSummary({ ...defaultAppearance, palette: 'cobre' }, 'dark')).toBe('Cobre oscuro · modo oscuro');
  });
});
