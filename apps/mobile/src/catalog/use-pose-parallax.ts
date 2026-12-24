import { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { spacing } from '@/design-system';

/** How far the images may move or grow past their box: less than the space around them, so they never cover the text. */
export const PARALLAX_ROOM = spacing.lg;
const LAG = 0.12;

/** Pulling down stretches the images; scrolling makes them trail the content a little. `size`: the longest side of the images block. */
export function poseParallax(offset: number, size: number): { translateY: number; scale: number } {
  'worklet';
  if (offset < 0) return { translateY: 0, scale: 1 + Math.min(-offset, 2 * PARALLAX_ROOM) / size };
  return { translateY: Math.min(offset * LAG, PARALLAX_ROOM), scale: 1 };
}

/**
 * The parallax of the catalog images (pulido-07), on the UI thread. The resting offset is read when the first drag starts, because the
 * native header may inset the content (it rests below zero). With Reduce Motion the images stay still.
 */
export function usePoseParallax(size: number, still: boolean) {
  const rest = useSharedValue<number | null>(null), offset = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: event => { if (rest.get() === null) rest.set(event.contentOffset.y); },
    onScroll: event => { const from = rest.get(); if (from !== null) offset.set(event.contentOffset.y - from); },
  });
  const style = useAnimatedStyle(() => {
    const { translateY, scale } = still ? { translateY: 0, scale: 1 } : poseParallax(offset.get(), size);
    return { transform: [{ translateY }, { scale }] };
  }, [size, still]);
  return { onScroll, style };
}
