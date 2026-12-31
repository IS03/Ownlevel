import { useEffect, useId, useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { motionDurations, motionTiming, radius, spacing, useMarkEntrance, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { useScrubbing } from './chart-scrub';

type BarProps = {
  height: number; zero?: boolean; negative?: boolean; soft?: boolean; color?: string; style?: StyleProp<ViewStyle>; testID?: string;
  /** Decorative miniatures keep the same shape without an SVG/animation per tiny mark. */
  compact?: boolean;
  /** Off where the whole plot is drawn at once (`DrawIn`): the bar does not make its own entrance. */
  enter?: boolean;
  zeroColor?: string;
};
/** Exact baseline, modest rounding, no outline or glass. Missing observations never create this mark. A soft bar is flat: fading it further would drop its base below 3:1 (#1013). */
export function ChartBar({ height, zero = false, negative = false, soft = false, color, style, testID, compact = false, enter = true, zeroColor }: BarProps) {
  const { colors, scheme } = useOwnlevelTheme();
  const curve = zero ? 0 : Math.min(spacing.xs, height / 2);
  const ink = color ?? colors.primary;
  const shape: ViewStyle = { width: '100%', overflow: 'hidden', opacity: soft ? scheme.partial : 1,
    borderTopLeftRadius: negative ? 0 : curve, borderTopRightRadius: negative ? 0 : curve,
    borderBottomLeftRadius: negative ? curve : 0, borderBottomRightRadius: negative ? curve : 0,
    backgroundColor: zero ? (zeroColor ?? colors.border) : compact ? ink : 'transparent' };
  return compact ? <View testID={testID} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[shape, style, { height }]} />
    : <AnimatedBar enter={enter && !zero} negative={negative} height={height} zero={zero} flat={soft} ink={ink} shape={shape} style={style} testID={testID} />;
}
function AnimatedBar({ enter, negative, height, zero, flat, ink, shape, style, testID }: {
  enter: boolean; negative: boolean; height: number; zero: boolean; flat: boolean; ink: string; shape: ViewStyle; style?: StyleProp<ViewStyle>; testID?: string;
}) {
  const reduced = useReduceMotion(), entrance = useMarkEntrance();
  const id = `bar${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const previous = useRef(height), shown = useSharedValue(height), alpha = useSharedValue(1);
  useEffect(() => {
    shown.value = reduced ? height : withTiming(height, motionTiming.move);
    if (reduced && previous.current !== height) { alpha.value = 0; alpha.value = withTiming(1, { duration: motionDurations.fast }); }
    previous.current = height;
  }, [alpha, height, reduced, shown]);
  const animated = useAnimatedStyle(() => ({ height: shown.value }));
  const fade = useAnimatedStyle(() => ({ opacity: alpha.value }));
  return <Animated.View entering={enter ? entrance.bar : undefined} testID={testID} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[shape, { transformOrigin: negative ? 'top' : 'bottom' }, style, animated]}>
    {!zero ? <Animated.View style={[StyleSheet.absoluteFill, fade]}><Svg width="100%" height="100%"><Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor={ink} stopOpacity={1} /><Stop offset="1" stopColor={ink} stopOpacity={flat ? 1 : 0.82} />
    </LinearGradient></Defs><Rect width="100%" height="100%" fill={`url(#${id})`} /></Svg></Animated.View> : null}
  </Animated.View>;
}
/** Which column is being read: an outline around its place. It says nothing about the value, so it never looks like a bar of its own. */
export function ChartSelectionRule({ selected }: { selected: boolean }) {
  const { colors } = useOwnlevelTheme(), reduced = useReduceMotion(), scrubbing = useScrubbing();
  return selected ? <Animated.View entering={reduced || scrubbing ? undefined : FadeIn.duration(motionDurations.fast)} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.band, StyleSheet.absoluteFill, { borderColor: colors.primary }]} /> : null;
}
/**
 * The same marker on a plot drawn as a whole: one, that slides to the point chosen and follows a finger without lag. Bars get the outline;
 * dots, a rule on their exact date and a ring around the point (`top`), absent where that date has no value.
 */
export function ChartMarker({ x, width, top = null, kind, testID }: { x: number; width: number; top?: number | null; kind: 'bars' | 'dots'; testID: string }) {
  const { colors } = useOwnlevelTheme(), reduced = useReduceMotion(), scrubbing = useScrubbing(), still = reduced || scrubbing;
  const ring = top ?? 0;
  const place = useAnimatedStyle(() => ({ left: still ? x : withTiming(x, { duration: motionDurations.fast, easing: motionTiming.move.easing }) }), [still, x]);
  const height = useAnimatedStyle(() => ({ top: still ? ring : withTiming(ring, { duration: motionDurations.fast, easing: motionTiming.move.easing }) }), [ring, still]);
  return <Animated.View testID={testID} entering={still ? undefined : FadeIn.duration(motionDurations.fast)} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.marker, place]}>
    {kind === 'bars' ? <View style={[styles.marker, styles.band, { left: -width / 2, width, borderColor: colors.primary }]} /> : <><View style={[styles.rule, { backgroundColor: colors.textMuted }]} />
      {top === null ? null : <Animated.View testID={`${testID}-ring`} style={[styles.ring, { borderColor: colors.text }, height]} />}</>}
  </Animated.View>;
}
const RULE = 1.5, RING = spacing.lg;
const styles = StyleSheet.create({
  marker: { position: 'absolute', top: 0, bottom: 0 },
  // An outline, never a fill: over a zero, a filled column would read as a tall bar.
  band: { borderRadius: radius.chip, borderWidth: 1 },
  rule: { position: 'absolute', top: 0, bottom: 0, left: -RULE / 2, width: RULE },
  ring: { position: 'absolute', left: -RING / 2, marginTop: -RING / 2, width: RING, height: RING, borderRadius: radius.full, borderWidth: 2 },
});
