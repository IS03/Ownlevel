import { act, render } from '@testing-library/react-native';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { GlassGroup, GlassSurface } from './glass';
import { azulNocturno } from './brand';
import { OwnlevelThemeProvider } from './theme';

let mockGlass = true;
jest.mock('expo-glass-effect', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { GlassView: View, GlassContainer: (props: object) => <View {...props} accessibilityHint="glass-container" />,
    isGlassEffectAPIAvailable: () => mockGlass, isLiquidGlassAvailable: () => mockGlass };
});
beforeEach(() => { jest.restoreAllMocks(); mockGlass = true; });
const group = () => render(<OwnlevelThemeProvider initialMode="dark"><GlassGroup testID="group" style={{ flexDirection: 'row' }}><Text>A</Text></GlassGroup></OwnlevelThemeProvider>);

it('#814 · D7: groups glass controls in a native container, with a spacing so the effect exists', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
  const view = group(); await act(async () => undefined);
  expect(view.getByTestId('group').props.accessibilityHint).toBe('glass-container');
  expect(view.getByTestId('group').props.spacing).toBeGreaterThan(0);
  expect(view.getByTestId('group').props.style).toEqual({ flexDirection: 'row' });
});
it.each([['without native glass', false, false], ['with Reduce Transparency', true, true]])('%s it is a plain view with the same layout', async (_name, glass, reduced) => {
  mockGlass = glass as boolean;
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(reduced as boolean);
  const view = group(); await act(async () => undefined);
  expect(view.getByTestId('group').props.accessibilityHint).toBeUndefined();
  expect(view.getByTestId('group').props.style).toEqual({ flexDirection: 'row' });
  expect(view.getByText('A')).toBeTruthy();
});

it.each(['light', 'dark'] as const)('#1013: with Reduce Transparency a control is solid, outlined, and keeps its tint over the surface (%s)', async mode => {
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(true);
  const view = render(<OwnlevelThemeProvider initialMode={mode}>
    <GlassSurface interactive testID="control" /><GlassSurface testID="panel" /><GlassSurface outlined testID="under-target" /><GlassSurface interactive tint="rgba(1,2,3,0.2)" testID="tinted" />
  </OwnlevelThemeProvider>);
  await act(async () => undefined);
  const style = (id: string) => StyleSheet.flatten(view.getByTestId(id).props.style), { colors, outline } = azulNocturno[mode];
  expect(style('control')).toMatchObject({ backgroundColor: colors.surface, borderColor: outline, borderWidth: 1 });
  expect(style('under-target')).toMatchObject({ borderColor: outline, borderWidth: 1 });
  expect(style('panel').borderWidth).toBeUndefined();
  expect(style('tinted')).toMatchObject({ backgroundColor: colors.surface, experimental_backgroundImage: 'linear-gradient(rgba(1,2,3,0.2), rgba(1,2,3,0.2))' });
});
