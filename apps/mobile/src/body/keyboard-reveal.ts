import { useCallback, useEffect, useRef } from 'react';
import { Keyboard, TextInput, useWindowDimensions, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from 'react-native';

import { spacing } from '@/design-system';

type Span = { y: number; height: number };

/**
 * Where to scroll so `field` is whole inside `viewport` (both in window coordinates), or null when it already is.
 * `hidden` is the part of the viewport's bottom that the keyboard covers; `margin` keeps the previous value under the field in sight.
 */
export function revealOffset({ field, viewport, offset, hidden, margin }: { field: Span; viewport: Span; offset: number; hidden: number; margin: number }): number | null {
  const top = viewport.y + margin, bottom = viewport.y + viewport.height - hidden - margin;
  const below = field.y + field.height - bottom, above = top - field.y;
  // A field taller than the free area (long notes, very large text) shows its end, where the caret is.
  if (below > 0) return offset + below;
  if (above > 0 && offset > 0) return Math.max(0, offset - Math.min(above, -below));
  return null;
}

/**
 * Props for a sheet's ScrollView that keep the focused field above the keyboard and its bar (#1012). React Native's own helper
 * assumes the scroll starts at the top of the screen, so inside a sheet it falls short by the height of whatever is above.
 */
export function useRevealFocused(hidden: number, reduceMotion: boolean) {
  const ref = useRef<ScrollView>(null), offset = useRef(0);
  // Room for the line under the field, which grows with the text size.
  const margin = spacing.xl * Math.max(1, useWindowDimensions().fontScale);
  const reveal = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput(), scroll = ref.current;
    if (!input || !scroll) return;
    scroll.getNativeScrollRef()?.measureInWindow((_x, y, _width, height) => {
      input.measureInWindow((_fx, fieldY, _fw, fieldHeight) => {
        const next = revealOffset({ field: { y: fieldY, height: fieldHeight }, viewport: { y, height }, offset: offset.current, hidden, margin });
        if (next !== null) scroll.scrollTo({ y: next, animated: !reduceMotion });
      });
    });
  }, [hidden, margin, reduceMotion]);
  // The keyboard and the sheet settle together: measuring before that would use the old free area.
  useEffect(() => {
    const listener = Keyboard.addListener('keyboardDidShow', reveal);
    return () => listener.remove();
  }, [reveal]);
  return {
    ref,
    scrollEventThrottle: 16,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => { offset.current = event.nativeEvent.contentOffset.y; },
    onLayout: (_event: LayoutChangeEvent) => reveal(),
    onContentSizeChange: () => reveal(),
    onFocus: () => { requestAnimationFrame(reveal); },
  };
}
