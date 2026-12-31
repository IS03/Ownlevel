import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { motion } from './brand';
import { motionTiming, useReduceMotion } from './motion';
import { spacing } from './tokens';

/** The clip of a line reaches past both ends, so the first and last points are never cut in half. */
const CLIP_BLEED = spacing.sm;
const share = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

/**
 * The filled part of a track (#1047). It mounts already on its real size, because the truth never waits for a mount animation, and
 * a later change grows or shrinks from what is on screen. The same value again does nothing. `axis="y"` fills from the bottom.
 * It says nothing to VoiceOver: whoever owns the track announces the final value. Never render it for a missing value (missing ≠ zero).
 */
export function ProgressFill({ fraction, axis = 'x', style, testID, duration = motionTiming.count.duration }: {
  fraction: number; axis?: 'x' | 'y'; style?: StyleProp<ViewStyle>; testID?: string; duration?: number;
}) {
  const reduced = useReduceMotion(), size = `${share(fraction) * 100}%` as const;
  const animated = useAnimatedStyle(() => {
    const next = reduced ? size : withTiming(size, { duration, easing: motionTiming.count.easing });
    return axis === 'x' ? { width: next } : { height: next };
  }, [axis, duration, reduced, size]);
  return <Animated.View pointerEvents="none" testID={testID} style={[axis === 'x' ? styles.fillX : styles.fillY, style, animated]} />;
}

/** On while the reading on screen is the previous one, dimmed until its replacement arrives (`PreviousReading`): nothing draws itself on old data. */
export const HeldDrawing = createContext(false);

const growMark = () => {
  'worklet';
  return { initialValues: { transform: [{ scaleY: 0 }] }, animations: { transform: [{ scaleY: withTiming(1, motionTiming.draw) }] } };
};
/**
 * The entrance of charts whose marks live in their own column (each one a button), where `DrawIn` cannot wrap them together: bars grow
 * from their axis and dots show up from left to right, with the same clock. `at` is the place of the mark in the chart (0–1).
 */
export function useMarkEntrance() {
  const reduced = useReduceMotion(), held = useContext(HeldDrawing);
  return reduced || held ? { bar: undefined, dot: () => undefined }
    : { bar: growMark, dot: (at: number) => FadeIn.duration(motion.duration.fast).delay(share(at) * motionTiming.draw.duration) };
}

/**
 * Draws a chart once, as it appears (#1047): `left` uncovers a line and its points together from left to right, `base` grows every bar
 * from the axis. One clock moves the whole drawing, so 200 marks cost the same as one, and nothing is interpolated: gaps stay gaps.
 *
 * `id` is what is drawn (range of the data on screen, unit). A refresh of the same `id` does not draw again; another `id` does, and the
 * drawing it replaces fades out. Give it a parent of fixed height. With Reduce Motion the drawing is simply there.
 * `origin` is where the axis sits, from the top (0–1), for charts with values below zero.
 */
export function DrawIn({ id, from, origin = 1, enabled = true, children, style, testID }: PropsWithChildren<{
  id: string; from: 'left' | 'base'; origin?: number; enabled?: boolean; style?: StyleProp<ViewStyle>; testID?: string;
}>) {
  const reduced = useReduceMotion(), held = useContext(HeldDrawing);
  return <Drawing key={id} from={from} origin={origin} reduced={reduced} still={reduced || held || !enabled} style={style} testID={testID}>{children}</Drawing>;
}
function Drawing({ from, origin, still, reduced, children, style, testID }: PropsWithChildren<{
  from: 'left' | 'base'; origin: number; still: boolean; reduced: boolean; style?: StyleProp<ViewStyle>; testID?: string;
}>) {
  const drawn = useSharedValue(still ? 1 : 0), [width, setWidth] = useState(0);
  // The line waits for its real width: a percentage would squeeze the drawing instead of uncovering it.
  const ready = from === 'base' || width > 0;
  useEffect(() => { if (ready) drawn.value = still ? 1 : withTiming(1, motionTiming.draw); }, [drawn, ready, still]);
  const grow = useAnimatedStyle(() => ({ transform: [{ scaleY: drawn.value }] }));
  // Before the first layout there is nothing to measure against: the whole drawing when it is still, none of it when it is to be drawn.
  const uncover = useAnimatedStyle(() => ({ width: width === 0 ? (still ? '100%' as const : 0) : drawn.value * (width + 2 * CLIP_BLEED) }), [still, width]);
  const exiting = reduced ? undefined : FadeOut.duration(motion.duration.fast);
  if (from === 'base') return <Animated.View exiting={exiting} pointerEvents="box-none" testID={testID}
    style={[StyleSheet.absoluteFill, { transformOrigin: ['50%', `${origin * 100}%`, 0] }, style, grow]}>{children}</Animated.View>;
  return <Animated.View exiting={exiting} pointerEvents="box-none" testID={testID} style={[StyleSheet.absoluteFill, style]}
    onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    <Animated.View pointerEvents="box-none" style={[styles.clip, uncover]}>
      <View pointerEvents="box-none" style={[styles.clipped, { width: width || '100%' }]}>{children}</View>
    </Animated.View>
  </Animated.View>;
}

/**
 * Content that stands in the same place as another one (the title of the day, its list of meals): the new one comes in with a short fade
 * and a small step from the side it comes from; the old one leaves at once, so two readings never overlap. It does not animate on
 * mount nor while `id` stays the same. With Reduce Motion it is a direct change. Never around glass: glass is not faded.
 */
export function ContentSwap({ id, direction = 0, delay = 0, children, style, testID }: PropsWithChildren<{
  id: string; /** 1: comes from the right (a later day), -1: from the left, 0: only fades. */ direction?: -1 | 0 | 1; delay?: number; style?: StyleProp<ViewStyle>; testID?: string;
}>) {
  const reduced = useReduceMotion();
  const [seen, setSeen] = useState({ id, changed: false });
  if (seen.id !== id) setSeen({ id, changed: true });
  const entering = !seen.changed || reduced ? undefined : direction === 0 ? FadeIn.duration(motion.duration.base).delay(delay) : slideIn(direction, delay);
  return <Animated.View key={id} entering={entering} style={style} testID={testID}>{children}</Animated.View>;
}
const slideIn = (direction: number, delay: number) => () => {
  'worklet';
  return { initialValues: { opacity: 0, transform: [{ translateX: direction * spacing.md }] },
    animations: { opacity: withDelay(delay, withTiming(1, motionTiming.move)), transform: [{ translateX: withDelay(delay, withTiming(0, motionTiming.move)) }] } };
};

/**
 * One selection that slides behind the options of a row of equal cells, instead of one background per cell that jumps. It moves with the
 * brand spring from wherever it is, so quick taps never queue. Decorative: each option keeps announcing its own `selected` state.
 */
export function SlidingSelection({ index, count, style, testID }: { index: number; count: number; style?: StyleProp<ViewStyle>; testID?: string }) {
  const reduced = useReduceMotion(), left = `${(index / Math.max(1, count)) * 100}%` as const;
  const animated = useAnimatedStyle(() => ({ left: reduced ? left : withSpring(left, motion.spring) }), [left, reduced]);
  if (index < 0) return null;
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}
    style={[styles.selection, { width: `${100 / Math.max(1, count)}%` }, style, animated]} />;
}

const styles = StyleSheet.create({
  fillX: { height: '100%' },
  fillY: { width: '100%', position: 'absolute', bottom: 0 },
  clip: { position: 'absolute', top: -CLIP_BLEED, bottom: -CLIP_BLEED, left: -CLIP_BLEED, overflow: 'hidden' },
  clipped: { position: 'absolute', top: CLIP_BLEED, bottom: CLIP_BLEED, left: CLIP_BLEED },
  selection: { position: 'absolute', top: 0, bottom: 0 },
});
