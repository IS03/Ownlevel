import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { radius, useOwnlevelTheme } from '@/design-system';

/**
 * The place of a value while another day is read: same size as what was there, covered by a still block. The previous number stays
 * only to hold the height; it is neither visible nor spoken.
 */
export function PendingValue({ pending, children, style }: PropsWithChildren<{ pending: boolean; style?: StyleProp<ViewStyle> }>) {
  const { colors } = useOwnlevelTheme();
  return <View accessibilityElementsHidden={pending} importantForAccessibility={pending ? 'no-hide-descendants' : 'auto'}>
    <View style={[style, pending && styles.hidden]}>{children}</View>
    {pending ? <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="pending-value"><View style={[styles.block, { backgroundColor: colors.surfaceRaised }]} /></View> : null}
  </View>;
}
const styles = StyleSheet.create({ hidden: { opacity: 0 }, block: { flex: 1, borderRadius: radius.inner / 2, maxWidth: 96, marginVertical: 2 } });
