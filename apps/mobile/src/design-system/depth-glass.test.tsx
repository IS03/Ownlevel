import { act, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { glassLevels, parseAppearance, type Appearance } from './appearance';
import { bandGlow, depths, screenGlow, type DepthId } from './atmosphere';
import { basePalette } from './brand';
import { denseTint, GlassSurface } from './glass';
import { Screen } from './primitives';
import { OwnlevelThemeProvider, useOwnlevelTheme } from './theme';

jest.mock('expo-glass-effect', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { GlassView: (props: object) => <View {...props} accessibilityHint="glass" />, GlassContainer: View, isGlassEffectAPIAvailable: () => true, isLiquidGlassAvailable: () => true };
});
let theme: ReturnType<typeof useOwnlevelTheme>;
const capture = (value: typeof theme) => { theme = value; };
function Probe() { const value = useOwnlevelTheme(); useEffect(() => { capture(value); }); return null; }
const app = (appearance?: Partial<Appearance>) => <OwnlevelThemeProvider initialMode="dark" initialAppearance={appearance}><Probe />
  <Screen><GlassSurface testID="control" interactive /></Screen></OwnlevelThemeProvider>;
const alphas = (gradient: string | undefined) => (gradient?.match(/rgba\([^)]*\)/g) ?? []).map(color => Number(color.split(',').pop()!.replace(')', '')));
const settle = () => act(async () => undefined);

beforeEach(() => { jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false); });

describe('background depth', () => {
  it('goes from flat to deep, and never paints past the light whose contrast is proven', () => {
    const scheme = basePalette.dark, sum = (id: DepthId) => alphas(screenGlow(scheme, id)).reduce((total, alpha) => total + alpha, 0);
    expect(screenGlow(scheme, 'desactivado')).toBeUndefined();
    expect(bandGlow(scheme, 'desactivado')).toBeUndefined();
    expect(sum('suave')).toBeLessThan(sum('normal'));
    expect(sum('normal')).toBeLessThan(sum('intenso'));
    for (const id of Object.keys(depths) as DepthId[]) for (const alpha of [...alphas(screenGlow(scheme, id)), ...alphas(bandGlow(scheme, id))]) expect(alpha).toBeLessThanOrEqual(1);
    // The default draws exactly what the app drew before the option existed.
    expect(screenGlow(scheme)).toContain('radial-gradient(ellipse 560px 620px at 100% -6%, rgba(' + scheme.glow + ',0.9) 0%');
  });
  it('changes on the screen at once', async () => {
    const view = render(app()); await settle();
    const image = () => StyleSheet.flatten(view.getByTestId('screen-glow', { includeHiddenElements: true }).props.style).experimental_backgroundImage;
    expect(image()).toBe(screenGlow(basePalette.dark, 'normal'));
    act(() => theme.setAppearance({ depth: 'intenso' }));
    expect(image()).toBe(screenGlow(basePalette.dark, 'intenso'));
    act(() => theme.setAppearance({ depth: 'desactivado' }));
    expect(image()).toBeUndefined();
  });
});

describe('glass', () => {
  const isGlass = (view: ReturnType<typeof render>) => view.getByTestId('control').props.accessibilityHint === 'glass';
  it('sistema is untouched, reducida fills the glass with the surface and solida removes it', async () => {
    const view = render(app()); await settle();
    expect(isGlass(view)).toBe(true);
    expect(view.getByTestId('control').props.tintColor).toBeUndefined();
    act(() => theme.setAppearance({ glass: 'reducida' }));
    expect(isGlass(view)).toBe(true);
    expect(view.getByTestId('control').props.tintColor).toBe(denseTint(theme.colors.surfaceRaised));
    act(() => theme.setAppearance({ glass: 'solida' }));
    expect(isGlass(view)).toBe(false);
    expect(StyleSheet.flatten(view.getByTestId('control').props.style)).toMatchObject({ backgroundColor: theme.colors.surface, borderWidth: 1 });
  });
  it.each(Object.keys(glassLevels) as (keyof typeof glassLevels)[])('Reduce Transparency of iOS always wins over %s', async glass => {
    jest.mocked(AccessibilityInfo.isReduceTransparencyEnabled).mockResolvedValue(true);
    const view = render(app({ glass })); await settle();
    expect(isGlass(view)).toBe(false);
  });
  it('a reduced tint keeps the control\'s color over the surface', () => {
    expect(denseTint('#000000')).toBe('rgba(0,0,0,0.82)');
    expect(denseTint('#000000', 'rgba(200,100,50,0.5)')).toBe('rgba(100,50,25,0.82)');
    expect(denseTint('#000000', '#C9B68A')).toBe('rgba(201,182,138,1)');
  });
});

it('reads the background and the glass on their own', () => {
  expect(parseAppearance('{"depth":"intenso","glass":"solida"}')).toEqual({ depth: 'intenso', glass: 'solida' });
  expect(parseAppearance('{"depth":"mucho","glass":"solida"}')).toEqual({ glass: 'solida' });
});
