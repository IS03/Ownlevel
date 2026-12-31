import type { ReactElement } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { ScrollViewMarker } from 'react-native-screens/experimental';
import MaskedView from '@react-native-masked-view/masked-view';
import { BlurView } from 'expo-blur';

import { spacing } from './tokens';
import { useReduceTransparency } from './glass';
import { useOwnlevelTheme } from './theme';

/** Blur the content beneath floating controls. Only the backing is masked, never the rows. */
export function ScrollBottomBackdrop({ inset }: { inset: number }) {
  const { appearance, colors, isDark } = useOwnlevelTheme();
  const reduced = useReduceTransparency();
  if (inset <= 0) return null;
  const height = inset + spacing.xl;
  const blur = <BlurView intensity={isDark ? 80 : 75} tint={isDark ? 'systemThinMaterialDark' : 'systemThinMaterialLight'} style={StyleSheet.absoluteFill} />;
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.backdrop, { height }]} testID="scroll-bottom-backdrop">
    <MaskedView style={StyleSheet.absoluteFill} maskElement={<View style={[StyleSheet.absoluteFill, {
      experimental_backgroundImage: `linear-gradient(to bottom, transparent 0px, black ${spacing.xl}px, black 100%)`,
    }]} />}>
      {Platform.OS !== 'ios' || reduced
        ? <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} />
        : appearance.glass === 'reducida' ? <View style={StyleSheet.absoluteFill}>{blur}<View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, opacity: 0.7 }]} /></View> : blur}
    </MaskedView>
  </View>;
}

/**
 * The same protection with no material: what passes under the floating controls dissolves into the page's own color. For a screen that
 * scrolls all the time with a control always on top, where a blur would be a grey band over the night blue and cost every frame.
 */
export function ScrollBottomFade({ inset }: { inset: number }) {
  const { colors } = useOwnlevelTheme();
  if (inset <= 0) return null;
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="scroll-bottom-fade"
    style={[styles.backdrop, { height: inset + spacing.lg, experimental_backgroundImage: `linear-gradient(to bottom, ${colors.background}00 0px, ${colors.background}F2 ${spacing.xxl}px, ${colors.background} 100%)` }]} />;
}

/**
 * Removing a marker leaves UIKit's automatic edge enabled. Explicitly hide only this scroll's bottom effect.
 * `tabBar`: the marker only tells the native tab bar which scroll to follow (#814, 2); every edge effect stays automatic.
 */
export function ScrollBottomBoundary({ enabled, tabBar = false, children }: { enabled: boolean; tabBar?: boolean; children: ReactElement }) {
  if (!(enabled || tabBar) || Platform.OS !== 'ios' || Number.parseInt(String(Platform.Version), 10) < 26) return children;
  return <ScrollViewMarker style={styles.fill} scrollEdgeEffects={enabled ? { bottom: 'hidden' } : undefined}>{children}</ScrollViewMarker>;
}

const styles = StyleSheet.create({ backdrop: { position: 'absolute', left: 0, right: 0, bottom: 0 }, fill: { flex: 1 } });
