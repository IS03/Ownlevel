import { act, fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { RefreshControl, ScrollView, StyleSheet, Text, type ScrollViewProps } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ScrollHeader } from './scroll-header';
import * as glass from './glass';
import { ScrollEdgeBlur } from './scroll-edge';
import { OwnlevelThemeProvider } from './theme';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

const onBack = jest.fn();
const wrap = (child: React.ReactElement<ScrollViewProps>, title = 'Corregir sesión', mode: 'dark' | 'light' = 'light') => render(
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, bottom: 34, left: 0, right: 0 } }}>
    <OwnlevelThemeProvider initialMode={mode}><ScrollHeader title={title} onBack={onBack}>{child}</ScrollHeader></OwnlevelThemeProvider>
  </SafeAreaProvider>,
);

describe('ScrollHeader', () => {
  it('leaves «volver» to the caller, as a labelled button', () => {
    onBack.mockClear();
    const view = wrap(<ScrollView><Text>contenido</Text></ScrollView>);
    fireEvent.press(view.getByRole('button', { name: 'Volver' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('announces the title as a header and never truncates it', () => {
    const title = 'Press inclinado con mancuernas en banco regulable';
    const view = wrap(<ScrollView><Text>contenido</Text></ScrollView>, title);
    const heading = view.getByRole('header', { name: title });
    expect(heading.props.numberOfLines).toBeUndefined();
    expect(heading.props.allowFontScaling).not.toBe(false);
  });

  it('pads the scroller by the measured bar, so a title that wraps at large text never covers the content', () => {
    const view = wrap(<ScrollView testID="reader" contentContainerStyle={{ padding: 16 }}><Text>contenido</Text></ScrollView>);
    fireEvent(view.getByTestId('detail-header-bar'), 'layout', { nativeEvent: { layout: { height: 140 } } });
    expect(StyleSheet.flatten(view.getByTestId('reader').props.contentContainerStyle).paddingTop).toBe(47 + 140 + 16);
  });

  it.each(['light', 'dark'] as const)('shows the scroll edge only once content is under the bar (%s)', mode => {
    const view = wrap(<ScrollView testID="reader"><Text>contenido</Text></ScrollView>, 'Historial', mode);
    expect(view.UNSAFE_getByType(ScrollEdgeBlur).props.visible).toBe(false);
    act(() => fireEvent.scroll(view.getByTestId('reader'), { nativeEvent: { contentOffset: { y: 120, x: 0 } } }));
    expect(view.UNSAFE_getByType(ScrollEdgeBlur).props.visible).toBe(true);
  });

  describe.each(['light', 'dark'] as const)('a two-line title (%s)', mode => {
    const open = (reduced: boolean) => {
      const spy = jest.spyOn(glass, 'useReduceTransparency').mockReturnValue(reduced);
      const view = wrap(<ScrollView testID="reader"><Text>contenido</Text></ScrollView>, 'Cambiar pauta', mode);
      fireEvent(view.getByTestId('detail-header-bar'), 'layout', { nativeEvent: { layout: { height: 140 } } });
      const edge = view.UNSAFE_getByType(ScrollEdgeBlur).props;
      const wash = StyleSheet.flatten(view.getByTestId('detail-scroll-edge-wash', { includeHiddenElements: true }).props.style).opacity;
      spy.mockRestore();
      return { edge, wash };
    };

    it('with Reduce Transparency is fully opaque over its whole height, and fades only below it', () => {
      const { edge, wash } = open(true);
      expect(wash).toBe(1);
      expect(edge.height - edge.fade!).toBe(47 + 140);
    });

    it('without Reduce Transparency keeps the blur and its light wash', () => {
      const { edge, wash } = open(false);
      expect(wash).toBe(0.35);
      expect(edge.height).toBe(47 + 140 + 8);
    });
  });

  it('keeps pull to refresh working below the bar', () => {
    const onRefresh = jest.fn();
    const view = wrap(<ScrollView testID="reader" refreshControl={<RefreshControl refreshing={false} onRefresh={onRefresh} />}><Text>x</Text></ScrollView>);
    const refresh = view.getByTestId('reader').props.refreshControl;
    expect(refresh.props.progressViewOffset).toBeGreaterThan(47);
    refresh.props.onRefresh();
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('floats a fixed action clear of the measured safe area, over no solid block, and lets the last row scroll above it', () => {
    const view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, bottom: 83, left: 0, right: 0 } }}>
      <OwnlevelThemeProvider initialMode="light"><ScrollHeader title="Cambiar pauta" onBack={onBack} footer={<Text>Guardar</Text>}><ScrollView testID="reader"><Text>contenido</Text></ScrollView></ScrollHeader></OwnlevelThemeProvider>
    </SafeAreaProvider>);
    const footer = view.getByTestId('fixed-form-footer');
    expect(StyleSheet.flatten(footer.props.style)).toMatchObject({ bottom: 83 + 8 });
    expect(StyleSheet.flatten(footer.props.style).backgroundColor).toBeUndefined();
    fireEvent(footer, 'layout', { nativeEvent: { layout: { height: 72 } } });
    expect(StyleSheet.flatten(view.getByTestId('reader').props.contentContainerStyle).paddingBottom).toBeGreaterThanOrEqual(72 + 8);
  });
});
