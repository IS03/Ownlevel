import { StyleSheet, View } from 'react-native';

import { AppText } from './primitives';

const BOX = 200, ASCENT = 0.96;
/**
 * A label at a point of a chart, laid over its `<Svg>` (same origin). It is app text and not `<SvgText>`, which does not know the
 * system's rounded and serif designs and ignores Dynamic Type. `y` is the baseline and `anchor` says which end sits on `x`, as in
 * SVG. It grows up to 1,3×: a chart has a fixed height, and what it says is also in its accessibility label.
 */
export function ChartText({ x, y, size, color, anchor = 'start', weight, children }: {
  x: number; y: number; size: number; color: string; anchor?: 'start' | 'middle' | 'end'; weight?: '600' | '700'; children: string;
}) {
  return <View pointerEvents="none" style={[styles.box, { left: anchor === 'start' ? x : anchor === 'end' ? x - BOX : x - BOX / 2, top: y - size * ASCENT }]}>
    <AppText numeric maxFontSizeMultiplier={1.3} numberOfLines={1}
      style={{ color, fontSize: size, lineHeight: undefined, fontWeight: weight ?? '400', textAlign: anchor === 'start' ? 'left' : anchor === 'end' ? 'right' : 'center' }}>{children}</AppText>
  </View>;
}
const styles = StyleSheet.create({ box: { position: 'absolute', width: BOX } });
