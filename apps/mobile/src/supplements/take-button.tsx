import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, ZoomIn } from 'react-native-reanimated';

import { AppText, brandTokens, FeedbackIcon, motionDurations, PressFeedback, radius, spacing, useOwnlevelTheme, useReduceMotion, useTurnedOn } from '@/design-system';
import { useControlFill } from './form-card';

const HEIGHT = brandTokens.layout.chipHeight;

/** The small capsule of a take or a group. While it works its label gives its place to the spinner, so nothing around it moves. */
export function TakeButton({ label, accessibilityLabel, disabled = false, busy = false, numeric = false, onPress, testID }: {
  label: string; accessibilityLabel?: string; disabled?: boolean; busy?: boolean; numeric?: boolean; onPress: () => void; testID: string;
}) {
  const { colors } = useOwnlevelTheme(), fill = useControlFill();
  const off = disabled || busy;
  return (
    <PressFeedback variant="control" radius={radius.full} outset={0} accessibilityLabel={accessibilityLabel ?? label} accessibilityRole="button" accessibilityState={{ disabled: off, busy }}
      disabled={off} hitSlop={{ top: 5, bottom: 5 }} onPress={onPress} style={[styles.button, { backgroundColor: fill }, disabled && !busy && styles.off]} testID={testID}>
      <AppText numeric={numeric} style={[styles.label, busy && styles.hidden]} variant="subheadline">{label}</AppText>
      {busy ? <Over><ActivityIndicator color={colors.primary} size="small" /></Over> : null}
    </PressFeedback>
  );
}

/** The champagne check of a confirmed take. It grows in and bounces once if the confirmation came on screen; with Reduce Motion it only fades. */
export function TakeCheck({ turned }: { turned: boolean }) {
  const { colors } = useOwnlevelTheme(), reduced = useReduceMotion();
  const entering = !turned ? undefined : reduced ? FadeIn.duration(motionDurations.fast).reduceMotion(ReduceMotion.Never) : ZoomIn.duration(motionDurations.base);
  return <Animated.View entering={entering}><FeedbackIcon play={turned} color={colors.primary} name="check" size={24} /></Animated.View>;
}

/** The place of a take's action. Its hidden label keeps the width of the button once the check is there: the text beside never reflows. */
export function TakeSlot({ done, label, children }: { done: boolean; label: string; children?: ReactNode }) {
  const turned = useTurnedOn(done);
  if (!done) return children;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.button} testID="supplement-take-done">
      <AppText style={[styles.label, styles.hidden]} variant="subheadline">{label}</AppText>
      <Over><TakeCheck turned={turned} /></Over>
    </View>
  );
}

const Over = ({ children }: { children: ReactNode }) => <View pointerEvents="none" style={styles.over}>{children}</View>;

const styles = StyleSheet.create({
  button: { alignItems: 'center', borderRadius: radius.full, justifyContent: 'center', minHeight: HEIGHT, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  label: { fontWeight: '600' },
  hidden: { opacity: 0 },
  off: { opacity: 0.45 },
  over: { alignItems: 'center', bottom: 0, justifyContent: 'center', left: 0, position: 'absolute', right: 0, top: 0 },
});
