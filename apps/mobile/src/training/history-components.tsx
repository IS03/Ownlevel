import { ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewProps } from 'react-native';
import type { TrainingHistorySession } from '@/api/training-history';
import { AppIcon, AppText, Button, InlineUnavailable, PressFeedback, Skeleton, SkeletonRows, SkeletonText, Surface, UnavailableState, brandTokens, radius, sizes, spacing, useOwnlevelTheme } from '@/design-system';
import { trainingRoutineColor } from './routine-colors';
import { plural, sessionRowTiming, sessionTotals, volumeLabel } from './history-model';
import type { ReadState } from './use-read';

/**
 * #814 (19) · Compact density, a pilot in Historial only and with no setting until Inicio 2.0. It takes air out between lines and
 * rows, never type size or the 44 pt touch area. Large text keeps the comfortable spacing.
 */
export function useCompactRows(): boolean {
  return useWindowDimensions().fontScale <= 1.3;
}

/** One completed session (HI1): routine color strip (none = no strip), start · duration, series and volume on the right. */
export function SessionRow({ session, onPress, divided }: { session: TrainingHistorySession; onPress: () => void; divided?: boolean }) {
  const { colors, isDark } = useOwnlevelTheme(), compact = useCompactRows();
  const timing = sessionRowTiming(session), volume = volumeLabel(session.volumeKg);
  return <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel={`${session.routineName}. ${timing}. ${sessionTotals(session)}`}
    testID={`history-session-${session.id}`} onPress={onPress}
    style={[styles.sessionRow, compact && styles.compactRow]}>
    {divided ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
    {session.routineColor ? <View style={[styles.identity, { backgroundColor: trainingRoutineColor(session.routineColor, isDark) }]} /> : null}
    <View style={[styles.sessionContent, !compact && styles.stacked]}><View style={[styles.flex, compact && styles.tight]}>
      <AppText variant="headline">{session.routineName}</AppText>
      <AppText muted numeric variant="footnote">{timing}</AppText>
    </View>
    <View style={[styles.totals, compact ? styles.tight : styles.stackedTotals]}>
      <AppText numeric variant="subheadline">{plural(session.completedSets, 'serie')}</AppText>
      {volume ? <AppText muted numeric variant="footnote">{volume}</AppText> : null}
    </View></View>
    <AppIcon color={colors.textMuted} name="chevronRight" size={20} />
  </PressFeedback>;
}

/** The rows on their way, as tall as the ones that arrive in either density. */
export function HistoryRowsSkeleton({ count }: { count: number }) {
  if (!useCompactRows()) return <SkeletonRows count={count} />;
  return <View>{Array.from({ length: count }, (_, index) => <View key={index} testID="history-skeleton-row" style={styles.skeletonRow}>
    <SkeletonText variant="headline" width={index % 2 ? '44%' : '58%'} /><SkeletonText variant="footnote" width={index % 2 ? '38%' : '30%'} />
  </View>)}</View>;
}

export function ListCard({ children }: { children: React.ReactNode }) {
  return <Surface style={styles.listCard}>{children}</Surface>;
}

export function SegmentedControl<T extends string>({ options, value, onChange, label }: {
  options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void; label: string;
}) {
  const { colors } = useOwnlevelTheme();
  return <View accessibilityLabel={label} accessibilityRole="tablist" style={[styles.segmented, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
    {options.map(option => {
      const selected = option.value === value;
      return <PressFeedback key={option.value} variant="control" radius={radius.md - 2} feedback={!selected} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => onChange(option.value)}
        style={[styles.segment, selected ? { backgroundColor: colors.surface, borderColor: colors.border } : null]}>
        <AppText style={{ color: selected ? colors.text : colors.textMuted }} variant="label">{option.label}</AppText>
      </PressFeedback>;
    })}
  </View>;
}

/** Screen scroll for large-title history screens: the ScrollView is the root so the native title collapses into the bar. */
export function HistoryScroll({ children, testID, contentContainerStyle, contentInsetAdjustmentBehavior = 'automatic', ...props }: ScrollViewProps & { children: React.ReactNode; testID: string }) {
  const { colors } = useOwnlevelTheme();
  return <ScrollView {...props} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} testID={testID} contentInsetAdjustmentBehavior={contentInsetAdjustmentBehavior} keyboardShouldPersistTaps="handled"
    style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={[styles.scroll, contentContainerStyle]}>{children}</ScrollView>;
}

/** Loading / unavailable / not-found screens shared by history reads. Returns null when ready. */
export function ReadStateScreen<T>({ state, onRetry, notFoundTitle = 'No disponible', testID, header, loading, frame = scroll => scroll }: {
  state: ReadState<T>; onRetry: () => void; notFoundTitle?: string; testID: string; header?: React.ReactNode;
  /** The shape of the screen being read; a short list when not given. */
  loading?: React.ReactNode;
  /** Wraps the scroller, for a screen that draws its own header over it. */
  frame?: (scroll: React.ReactElement<ScrollViewProps>) => React.ReactElement;
}) {
  if (state.status === 'ready') return null;
  return frame(<HistoryScroll testID={`${testID}-${state.status}`}>
    {header}
    {state.status === 'loading' ? <Skeleton>{loading ?? <SkeletonRows count={4} />}</Skeleton>
      : state.status === 'not_found' ? <UnavailableState title={notFoundTitle} description="Puede que se haya eliminado o que no pertenezca a tu cuenta." />
        : <UnavailableState title="No pudimos cargar los datos" description="Tus datos siguen seguros. Revisá la conexión e intentá nuevamente."
          action={<Button label="Reintentar" onPress={onRetry} />} />}
  </HistoryScroll>);
}

export function StaleNotice({ onRetry }: { onRetry: () => void }) {
  return <Surface><InlineUnavailable actionLabel="Reintentar" message="No se pudo actualizar. Mostramos la última lectura confirmada." onAction={onRetry} /></Surface>;
}

const styles = StyleSheet.create({
  scroll: { alignSelf: 'center', flexGrow: 1, gap: brandTokens.layout.blockGap, maxWidth: sizes.contentMaxWidth, padding: brandTokens.layout.screenPadding, paddingBottom: 120, width: '100%' },
  flex: { flex: 1, gap: 2 },
  listCard: { padding: 0, gap: 0, overflow: 'hidden' },
  sessionContent: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: spacing.sm },
  stackedTotals: { alignItems: 'flex-start', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  sessionRow: { minHeight: brandTokens.layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  skeletonRow: { minHeight: brandTokens.layout.minTouch, justifyContent: 'center', paddingVertical: spacing.xs },
  compactRow: { paddingVertical: spacing.xs }, tight: { gap: 0 },
  divider: { position: 'absolute', top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth },
  identity: { width: 4, alignSelf: 'stretch', borderRadius: 2, marginVertical: spacing.xs },
  totals: { alignItems: 'flex-end', gap: 2 },
  segmented: { flexDirection: 'row', borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: 3, gap: 3 },
  segment: { flex: 1, minHeight: sizes.touchTarget - 6, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md - 2,
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'transparent' },
});
