import { StyleSheet, View } from 'react-native';

import { radius, spacing, useOwnlevelTheme } from '@/design-system';

/** More than this on one side is not drawn: squeezed discs would stop being countable, and the words already say it. */
export const MAX_DRAWN_PLATES = 12;
const HEAVIEST_KG = 25;
const HERO = { height: 84, side: 112 }, ROW = { height: 32, side: 72 };

/** Bigger and thicker the heavier it is, so 20 and 2,5 are never mistaken for each other. */
export function plateSize(kilos: number, height: number): { height: number; width: number } {
  const share = Math.sqrt(Math.min(kilos, HEAVIEST_KG) / HEAVIEST_KG);
  return { height: Math.round(height * (0.3 + 0.7 * share)), width: Math.round(height * (0.08 + 0.12 * share)) };
}

/**
 * The bar as it is loaded: one drawn disc per disc of the build, the heaviest next to the collar. It draws what `platesFor` answered
 * and works nothing out. Next to a row (`compact`) only one side is drawn; the words beside it carry the meaning, so it is hidden from VoiceOver.
 */
export function PlateBar({ plates, compact = false }: { plates: readonly number[]; compact?: boolean }) {
  const { colors, scheme } = useOwnlevelTheme();
  if (plates.length > MAX_DRAWN_PLATES) return null;
  const box = compact ? ROW : HERO, gap = compact ? 1 : 2;
  const drawn = plates.map(kilos => plateSize(kilos, box.height));
  // Many discs get thinner together; their heights still tell them apart.
  const squeeze = Math.min(1, (box.side - gap * drawn.length) / Math.max(1, drawn.reduce((total, plate) => total + plate.width, 0)));
  const steel = { backgroundColor: scheme.outline }, thickness = compact ? 3 : 6;
  const side = (mirrored: boolean) => <View style={[styles.side, { gap }, mirrored && styles.mirrored]}>
    <View style={[steel, { width: compact ? 3 : 5, height: compact ? 10 : 20, borderRadius: 1 }]} />
    {drawn.map((plate, index) => <View key={index} testID={mirrored ? undefined : 'plate'}
      style={{ height: plate.height, width: Math.max(2, plate.width * squeeze), borderRadius: compact ? 2 : spacing.xs, backgroundColor: colors.primary }} />)}
    <View style={[steel, { width: compact ? 6 : 14, height: thickness, borderTopRightRadius: radius.full, borderBottomRightRadius: radius.full }]} />
  </View>;
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" testID="plate-bar" style={[styles.bar, { height: box.height }]}>
    {compact ? null : side(true)}
    <View style={[steel, compact ? styles.stub : styles.shaft, { height: compact ? 3 : 4 }]} />
    {side(false)}
  </View>;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center' }, side: { flexDirection: 'row', alignItems: 'center' }, mirrored: { flexDirection: 'row-reverse' },
  shaft: { flex: 1, minWidth: spacing.xxl }, stub: { width: spacing.md },
});
