import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

import { AppIcon, appIconSize } from './icons';
import { PressFeedback } from './press-feedback';
import { AppText } from './primitives';
import { sizes, spacing } from './tokens';
import { useOwnlevelTheme } from './theme';

/**
 * One block of a screen that could not be read, in that block's place (Diseño 2.0): the rest of the screen stays as it is.
 * For a failure that asking again can fix. A conflict, a missing record or a denied read is not one of those, and keeps its own state.
 * The message is neutral (muted, never red) and «Reintentar» is a full touch target; with large text it goes under the message.
 */
export function BlockError({ message, onRetry, style, testID }: {
  message: string; onRetry: () => void; style?: StyleProp<ViewStyle>; testID?: string;
}) {
  const { colors } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3;
  return <View style={[stacked ? styles.stacked : styles.inline, style]} testID={testID}>
    <View accessible accessibilityRole="alert" style={[styles.message, !stacked && styles.flex]}>
      <AppIcon color={colors.textMuted} name="warning" size={appIconSize.inline} />
      <AppText muted style={styles.flex} variant="footnote">{message}</AppText>
    </View>
    {/* The hint says what will be read again: several blocks of one screen can offer the same label. */}
    <PressFeedback accessibilityRole="button" accessibilityLabel="Reintentar" accessibilityHint={message} onPress={onRetry}
      style={[styles.retry, stacked && styles.retryStacked]} variant="text">
      <AppText style={[styles.label, { color: colors.primary }]} variant="subheadline">Reintentar</AppText>
    </PressFeedback>
  </View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.touchTarget },
  stacked: { gap: spacing.xs },
  message: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  retry: { minHeight: sizes.touchTarget, minWidth: sizes.touchTarget, justifyContent: 'center', alignItems: 'flex-end' },
  retryStacked: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  label: { fontWeight: '600' },
});
