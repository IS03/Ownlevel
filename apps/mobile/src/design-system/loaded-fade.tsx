import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { layout, motion } from './brand';
import { useReduceMotion } from './motion';
import { HeldDrawing } from './motion-parts';
import { useOwnlevelTheme } from './theme';

/** Opacity of a reading that stands in for the one being asked for (interaction polish, «Esperar»). */
export const PREVIOUS_OPACITY = 0.5;

/**
 * Silhouette → content as a short cross-fade (200 ms); with Reduce Motion, a direct change. Content that was ready from the start
 * (a reading already in memory) does not fade: there was nothing to replace. Never around a glass surface: glass is not faded.
 */
export function LoadedFade({ children, loading, placeholder, style, testID }: PropsWithChildren<{
  loading: boolean; placeholder: ReactNode; style?: StyleProp<ViewStyle>; testID?: string;
}>) {
  const reduced = useReduceMotion();
  const [waited, setWaited] = useState(loading);
  if (loading && !waited) setWaited(true);
  const duration = motion.duration.fast;
  if (loading) return <Animated.View key="placeholder" exiting={reduced ? undefined : FadeOut.duration(duration)}>{placeholder}</Animated.View>;
  return <Animated.View key="content" entering={waited && !reduced ? FadeIn.duration(duration) : undefined} style={[styles.region, style]} testID={testID}>
    {children}
  </Animated.View>;
}

/**
 * The previous period's reading while the new one arrives: dimmed, out of reach and announced as loading, so it is never read or used
 * as the current one. `veil` dims with a layer of the background instead of opacity, for content that holds a glass control.
 */
export function PreviousReading({ active, children, label = 'Cargando el período elegido', style, testID, veil = false }: PropsWithChildren<{
  active: boolean; label?: string; style?: StyleProp<ViewStyle>; testID?: string; veil?: boolean;
}>) {
  const { colors } = useOwnlevelTheme();
  return <View accessible={active} accessibilityLabel={active ? label : undefined} accessibilityState={active ? { busy: true } : undefined}
    pointerEvents={active ? 'none' : 'auto'} style={[styles.region, active && !veil && styles.previous, style]} testID={testID}>
    <HeldDrawing.Provider value={active}>{children}</HeldDrawing.Provider>
    {active && veil ? <View style={[styles.veil, { backgroundColor: colors.background }]} testID="previous-veil" /> : null}
  </View>;
}

const styles = StyleSheet.create({
  region: { gap: layout.blockGap },
  previous: { opacity: PREVIOUS_OPACITY },
  veil: { ...StyleSheet.absoluteFill, opacity: 1 - PREVIOUS_OPACITY },
});
