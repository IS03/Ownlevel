import { render } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { StyleSheet } from 'react-native';
import type { ReactNode } from 'react';

import { brandTokens } from '.';
import { Skeleton, SkeletonButton, SkeletonRows, SkeletonSection, SkeletonText } from './skeleton';
import { SkeletonBlock } from './primitives';
import { OwnlevelThemeProvider } from './theme';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ fontScale: mockFontScale, height: 844, scale: 3, width: 390 }) }));

const ui = (node: ReactNode, mode: 'light' | 'dark' = 'light') => render(<OwnlevelThemeProvider initialMode={mode}>{node}</OwnlevelThemeProvider>);
const scale = (fontScale: number) => { mockFontScale = fontScale; };
afterEach(() => { mockFontScale = 1; });

describe('Skeleton', () => {
  it.each(['light', 'dark'] as const)('says once what is loading, as a busy progressbar (%s)', mode => {
    const view = ui(<Skeleton label="Cargando rutinas" testID="loading"><SkeletonRows count={3} /></Skeleton>, mode);
    const region = view.getByRole('progressbar', { name: 'Cargando rutinas' });
    expect(region.props.accessible).toBe(true);
    expect(region.props.accessibilityState).toEqual({ busy: true });
    expect(view.getAllByRole('progressbar')).toHaveLength(1);
  });

  it('a text placeholder takes the line height of its type style', () => {
    scale(1);
    const view = ui(<SkeletonText variant="largeTitle" />);
    const line = view.UNSAFE_getByType(SkeletonBlock).parent!.parent!;
    expect(StyleSheet.flatten(line.props.style).height).toBe(brandTokens.typeScale.largeTitle.lineHeight);
  });

  it('grows with Dynamic Type, so the content does not jump when it arrives', () => {
    scale(2);
    const view = ui(<SkeletonText variant="body" />);
    const block = view.UNSAFE_getByType(SkeletonBlock);
    expect(StyleSheet.flatten(block.parent!.parent!.props.style).height).toBe(brandTokens.typeScale.body.lineHeight * 2);
    expect(block.props.height).toBe(Math.round(brandTokens.typeScale.body.fontSize * 0.75 * 2));
  });

  it('draws one row per expected item, with or without a detail line', () => {
    expect(ui(<SkeletonRows count={4} />).UNSAFE_getAllByType(SkeletonBlock)).toHaveLength(8);
    expect(ui(<SkeletonRows count={4} detail={false} />).UNSAFE_getAllByType(SkeletonBlock)).toHaveLength(4);
  });

  it('a section without its own content stands for a short list', () => {
    expect(ui(<SkeletonSection />).UNSAFE_getAllByType(SkeletonBlock)).toHaveLength(7);
    expect(ui(<SkeletonSection><SkeletonButton /></SkeletonSection>).UNSAFE_getAllByType(SkeletonBlock)).toHaveLength(2);
  });

  it('a button placeholder is as tall as a button', () => {
    expect(ui(<SkeletonButton />).UNSAFE_getByType(SkeletonBlock).props.height).toBe(brandTokens.layout.buttonHeight);
  });
});
