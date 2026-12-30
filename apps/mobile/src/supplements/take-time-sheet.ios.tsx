import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { DatePicker } from '@expo/ui/swift-ui';
import { datePickerStyle, environment, labelsHidden, tint } from '@expo/ui/swift-ui/modifiers';

import { AppIcon, appIconSize, AppSheet, AppText, brandTokens, GlassPressTarget, PressFeedback, radius, spacing, useAppSheetDismiss, useOwnlevelTheme } from '@/design-system';
import { BrandHost } from '@/design-system/brand-host';

type Props = {
  /** HH:MM where the wheel starts: a position, never a choice. */
  initial: string; onPick: (time: string) => void; onClear: () => void; onClose: () => void;
};
const { minTouch } = brandTokens.layout;
/** 24 hours, as the app writes every time: plain `es_AR` would bring an a. m./p. m. wheel. */
const LOCALE = 'es_AR@hours=h23';
const hhmm = (clock: Date) => `${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}`;

/** The time of one take (H13): only ✓ and «Dejar sin hora» change it. ✕, the backdrop and dragging the sheet down keep what was there. */
export function TakeTimeSheet({ onClose, ...props }: Props) {
  const { colors } = useOwnlevelTheme();
  return <AppSheet closeLabel="Cancelar" onClose={onClose} style={{ backgroundColor: colors.background }} testID="take-time-sheet"><Clock {...props} /></AppSheet>;
}

function Clock({ initial, onPick, onClear }: Omit<Props, 'onClose'>) {
  const { colors } = useOwnlevelTheme(), dismiss = useAppSheetDismiss();
  // The picker works in the device's zone: the time travels as local components of a fixed date.
  const [clock, setClock] = useState(() => new Date(`2026-01-01T${initial}:00`));
  return (
    <View style={styles.body}>
      <View style={styles.header}>
        <GlassPressTarget height={minTouch} radius={radius.full} accessibilityRole="button" accessibilityLabel="Cancelar" glassStyle={styles.round} onPress={() => dismiss()} testID="take-time-cancel">
          <AppIcon name="close" color={colors.text} size={appIconSize.inline} />
        </GlassPressTarget>
        <AppText accessibilityRole="header" style={styles.title} variant="headline">Hora de la toma</AppText>
        <PressFeedback variant="control" surface="fill" radius={radius.full} accessibilityRole="button" accessibilityLabel="Confirmar hora" onPress={() => { onPick(hhmm(clock)); dismiss(); }}
          style={[styles.round, { backgroundColor: colors.action, borderRadius: radius.full }]} testID="take-time-confirm">
          <AppIcon name="checkmark" color={colors.onAction} size={appIconSize.inline} />
        </PressFeedback>
      </View>
      <BrandHost style={styles.wheel}>
        <DatePicker title="Hora" selection={clock} displayedComponents={['hourAndMinute']} onDateChange={setClock}
          modifiers={[datePickerStyle('wheel'), labelsHidden(), environment('locale', LOCALE), tint(colors.primary)]} />
      </BrandHost>
      <PressFeedback variant="text" accessibilityRole="button" onPress={() => { onClear(); dismiss(); }} style={styles.clear} testID="take-time-clear">
        <AppText muted variant="subheadline">Dejar sin hora</AppText>
      </PressFeedback>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm, paddingBottom: spacing.xl, paddingHorizontal: brandTokens.layout.screenPadding },
  header: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  title: { flex: 1, textAlign: 'center' },
  round: { alignItems: 'center', height: minTouch, justifyContent: 'center', width: minTouch },
  wheel: { height: 200, width: '100%' },
  clear: { alignItems: 'center', alignSelf: 'center', justifyContent: 'center', minHeight: minTouch, paddingHorizontal: spacing.lg },
});
