import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { OwnlevelThemeProvider, type ThemeMode } from '@/design-system';
import { darkColors, lightColors } from '@/design-system/tokens';
import { AppSettingsScreen } from './app-screen';
import { ThemePreview } from './theme-preview';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ fontScale: mockFontScale, height: 844, scale: 3, width: 390 }) }));
let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));
jest.mock('./native-segmented', () => ({
  SettingsSegmented: (props: import('./native-segmented').SettingsSegmentedProps<string>) => {
    const { SegmentedControl } = jest.requireActual<typeof import('@/design-system')>('@/design-system');
    return <SegmentedControl {...props} />;
  },
}));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), haptics: { selection: jest.fn() }, triggerHaptic: jest.fn(), useHapticsPreference: () => ({ enabled: true, setEnabled: jest.fn(), persistenceFailed: false }) }));
afterEach(() => { mockFontScale = 1; mockScheme = 'light'; });

const preview = (mode: ThemeMode) => render(<OwnlevelThemeProvider initialMode={mode}><ThemePreview /></OwnlevelThemeProvider>);
const hidden = { includeHiddenElements: true };
const backgrounds = (mode: 'light' | 'dark') => screen.getByTestId(`theme-preview-${mode}`).findAll(node => typeof node.type === 'string').map(node => StyleSheet.flatten(node.props.style)?.backgroundColor);

describe('ThemePreview', () => {
  it.each(['light', 'dark', 'system'] as const)('draws each sample in its own theme, whatever the app is in (%s)', mode => {
    preview(mode);
    expect(backgrounds('light')).toContain(lightColors.background);
    expect(backgrounds('light')).not.toContain(darkColors.background);
    expect(backgrounds('dark')).toContain(darkColors.background);
    expect(backgrounds('dark')).not.toContain(lightColors.background);
  });

  it.each<['light' | 'dark' | 'system', 'light' | 'dark', string, string]>([
    ['light', 'light', 'claro', 'oscuro'],
    ['dark', 'light', 'oscuro', 'claro'],
    ['system', 'dark', 'oscuro', 'claro'],
    ['system', 'light', 'claro', 'oscuro'],
  ])('with %s and the system in %s, «en uso» is %s', (mode, scheme, current, other) => {
    mockScheme = scheme;
    preview(mode);
    expect(screen.getByLabelText(`Vista previa del tema ${current}, en uso`)).toBeTruthy();
    expect(screen.getByLabelText(`Vista previa del tema ${other}`)).toBeTruthy();
    expect(screen.getAllByText(/· en uso/, hidden)).toHaveLength(1);
  });

  it('is a picture: nothing inside can be pressed or reached by VoiceOver', () => {
    preview('light');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(within(screen.getByTestId('theme-preview-light')).getByText('Guardar', hidden)).toBeTruthy();
  });

  it('labels the sample content as an example', () => {
    preview('light');
    expect(screen.getAllByText('EJEMPLO', hidden)).toHaveLength(2);
  });

  it.each([[1, 'row'], [2, 'column']])('at text size %s the two go in a %s', (scale, direction) => {
    mockFontScale = scale;
    preview('light');
    expect(StyleSheet.flatten(screen.getByTestId('theme-preview').props.style).flexDirection).toBe(direction);
  });
});

describe('Ajustes › App', () => {
  it('shows the preview under the theme selector, and picking a theme moves «en uso»', () => {
    render(<OwnlevelThemeProvider initialMode="light"><AppSettingsScreen /></OwnlevelThemeProvider>);
    expect(screen.getByLabelText('Vista previa del tema claro, en uso')).toBeTruthy();
    fireEvent.press(screen.getByText('Oscuro'));
    expect(screen.getByLabelText('Vista previa del tema oscuro, en uso')).toBeTruthy();
  });
});
