import { act, render } from '@testing-library/react-native';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { AccessibilityInfo, Text } from 'react-native';
import { GlassGroup } from './glass';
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
