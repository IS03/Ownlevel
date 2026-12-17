import { fireEvent, render, screen } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import type { ReactElement } from 'react';

import { Heading, ScreenHeader } from './primitives';
import { ScrollHeader } from './scroll-header';
import { OwnlevelThemeProvider } from './theme';
import { typography } from './tokens';
import { breaksAWord } from './whole-words';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-glass-effect', () => ({ GlassView: () => null, isGlassEffectAPIAvailable: () => false, isLiquidGlassAvailable: () => false }));
let mockFontScale = 2;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ fontScale: mockFontScale, height: 844, scale: 3, width: 390 }) }));
afterEach(() => { mockFontScale = 2; });

const lines = (...texts: string[]) => texts.map(text => ({ text }));
const wrap = (node: ReactElement) => <OwnlevelThemeProvider initialMode="light">{node}</OwnlevelThemeProvider>;
const title = () => screen.getByRole('header');
const size = () => (StyleSheet.flatten(title().props.style as StyleProp<TextStyle>)).fontSize!;
const measure = (...texts: string[]) => fireEvent(title(), 'textLayout', { nativeEvent: { lines: lines(...texts) } });
const full = typography.largeTitle.fontSize!;

describe('breaksAWord', () => {
  it.each([
    ['a word cut in two', ['Sesió', 'n de ', 'ejemplo'], true],
    ['a cut further down', ['Sesión ', 'de ejemp', 'lo'], true],
    ['one word per line', ['Sesión ', 'de ', 'ejemplo'], false],
    ['the space carried to the next line', ['Sesión', ' de ejemplo'], false],
    ['a break at a hyphen', ['Press-', 'banca'], false],
    ['a break at a slash', ['Empuje/', 'tracción'], false],
    ['a line break in the text', ['Sesión\n', 'libre'], false],
    ['a single line', ['Sesión'], false],
    ['nothing measured', [], false],
  ])('%s', (_case, texts, expected) => {
    expect(breaksAWord(lines(...texts))).toBe(expected);
  });
});

describe('Heading', () => {
  it('keeps its size while every word fits, also on several lines', () => {
    render(wrap(<Heading>Sesión de ejemplo</Heading>));
    measure('Sesión ', 'de ', 'ejemplo');
    expect(size()).toBe(full);
  });

  it('gets smaller when a word would be cut, and stops as soon as it fits', () => {
    render(wrap(<Heading>Sesión de ejemplo</Heading>));
    measure('Sesió', 'n de ', 'ejemplo');
    expect(size()).toBeCloseTo(full * 0.9);
    measure('Sesión ', 'de ejemp', 'lo');
    expect(size()).toBeCloseTo(full * 0.81);
    measure('Sesión ', 'de ', 'ejemplo');
    expect(size()).toBeCloseTo(full * 0.81);
  });

  it('scales the line height with the font', () => {
    render(wrap(<Heading>Sesión de ejemplo</Heading>));
    measure('Sesió', 'n');
    expect(StyleSheet.flatten(title().props.style as StyleProp<TextStyle>).lineHeight).toBeCloseTo(typography.largeTitle.lineHeight! * 0.9);
  });

  it('never goes under half its size', () => {
    render(wrap(<Heading>Otorrinolaringología</Heading>));
    for (let i = 0; i < 20; i++) measure('Otorr', 'inolaringología');
    expect(size()).toBeCloseTo(full * 0.5);
  });

  it('starts from the size the screen gave it', () => {
    render(wrap(<Heading style={{ fontSize: 40 }}>Sesión de ejemplo</Heading>));
    measure('Sesió', 'n');
    expect(size()).toBeCloseTo(36);
  });

  it('goes back to full size for another title', () => {
    const view = render(wrap(<Heading>Sesión de ejemplo</Heading>));
    measure('Sesió', 'n');
    view.rerender(wrap(<Heading>Pierna</Heading>));
    expect(size()).toBe(full);
  });

  it('goes back to full size when the text size changes', () => {
    const view = render(wrap(<Heading>Sesión de ejemplo</Heading>));
    measure('Sesió', 'n');
    mockFontScale = 1;
    view.rerender(wrap(<Heading>Sesión de ejemplo</Heading>));
    expect(size()).toBe(full);
  });

  it('leaves Dynamic Type on', () => {
    render(wrap(<Heading>Sesión de ejemplo</Heading>));
    measure('Sesió', 'n');
    expect(title().props.allowFontScaling).not.toBe(false);
    expect(title().props.maxFontSizeMultiplier).toBeUndefined();
  });

  it('does nothing to a title that is truncated on purpose', () => {
    render(wrap(<Heading numberOfLines={1}>Sesión de ejemplo</Heading>));
    measure('Sesió', 'n');
    expect(size()).toBe(full);
  });

  it('still calls the screen’s own onTextLayout', () => {
    const onTextLayout = jest.fn();
    render(wrap(<Heading onTextLayout={onTextLayout}>Sesión</Heading>));
    measure('Sesión');
    expect(onTextLayout).toHaveBeenCalledTimes(1);
  });
});

describe('the other shared titles inherit it', () => {
  it('ScreenHeader', () => {
    render(wrap(<ScreenHeader title="Entrenamientos" />));
    measure('Entrenamien', 'tos');
    expect(size()).toBeCloseTo(full * 0.9);
  });

  it('ScrollHeader', () => {
    render(wrap(<ScrollHeader title="Suplementos" onBack={() => undefined}><></></ScrollHeader>));
    measure('Suplemen', 'tos');
    expect(size()).toBeCloseTo(typography.title2.fontSize! * 0.9);
  });
});
