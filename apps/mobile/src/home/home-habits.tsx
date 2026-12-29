import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import type { ProgressHabitWeek, ProgressMetricHabit } from '@/api/progress';
import { AnimatedNumber, LinkRow, AppIcon, AppText, BlockError, PressFeedback, brandTokens, pressOutset, useOwnlevelTheme, Skeleton, SkeletonText, typography } from '@/design-system';
import { formatValue } from '@/progress/progress-format';

import { homeMetricIcon } from './home-metric-icons';
import {useMetricPresentations} from '@/metrics/presentation-provider';
import type { HomeResource } from './home-resource';
import { StaleNote } from './home-ui';
import { HIDDEN_LABEL, HiddenValue, isPrivateMetric, useHomePrivacy } from './home-view';

/** Only a server-comparable change carries a neutral direction arrow. */
export function habitDirection(item: ProgressMetricHabit): string | null {
  if (item.average === null || item.comparison.status !== 'comparable') return null;
  return item.comparison.change === 'increased' ? '↗' : item.comparison.change === 'decreased' ? '↘' : null;
}

export function HomeHabits({ habits, now, onOpen, onMetrics, onRetry, today, weekStart, when = 'esta semana' }: {
  habits: HomeResource<ProgressHabitWeek>; now?: number; onOpen: (metricId: string) => void; onMetrics: () => void; onRetry: () => void; today: string; weekStart: string; when?: string;
}) {
  const { colors } = useOwnlevelTheme();
  const definitions=useMetricPresentations();
  const privacy = useHomePrivacy();
  const { fontScale, width } = useWindowDimensions();
  // One row's real height (it grows with the text size); never clip a row at the carousel edge.
  const [rowHeight, setRowHeight] = useState<number>(() => Math.max(brandTokens.layout.minTouch, Math.ceil((typography.body.lineHeight + typography.caption.lineHeight) * fontScale)));
  const data = habits.data?.weekStart === weekStart && habits.data.today === today ? habits.data : undefined;
  // Leave room for complete names/values and the remainder action at accessibility sizes.
  const limit = fontScale > 2 ? 1 : fontScale > 1.3 || width < 375 ? 2 : 4;
  if (!data) return habits.status === 'loading'
    ? <Skeleton label="Cargando tus hábitos" style={[styles.loading, { height: rowHeight * limit }]} testID="home-habits-loading">
      {Array.from({ length: limit }, (_, index) => <View key={index} style={[styles.loadingRow, { height: rowHeight }]}>
        <SkeletonText variant="body" width="46%" /><SkeletonText variant="caption" width="34%" />
      </View>)}
    </Skeleton>
    : <BlockError message={`No pudimos cargar Hábitos de ${when}.`} onRetry={onRetry} testID="home-habits-error" />;
  const stale = habits.status === 'unavailable';
  if (data.items.length === 0) return <View style={styles.empty} testID="home-habits-empty">
    <AppText variant="headline">Tus hábitos, semana a semana</AppText>
    <AppText muted variant="subheadline">Activá una métrica para ver acá tus promedios.</AppText>
    <LinkRow label="Ir a Métricas" onPress={onMetrics} />
    {stale ? <StaleNote confirmedAt={habits.confirmedAt} now={now} /> : null}
  </View>;
  const visibleLimit = stale && data.items.length > limit ? Math.min(2, limit) : limit;
  const overflow = data.items.length > visibleLimit;
  // Additional metrics scroll inside the fixed window; the last visible row stays whole.
  const windowHeight = rowHeight * visibleLimit;
  return <View testID="home-week-habits">
    <ScrollingRows height={windowHeight} overflow={overflow}>
    {data.items.map((item, index) => {
      const value = item.average === null ? '—' : formatValue(item.average, item.unit, item.valueType);
      // Monday to today: each metric counts the days it has, out of the days the week has had so far.
      const days = item.coverage.eligible ?? data.completedDays + (data.includesToday ? 1 : 0);
      const coverage = `Promedio · ${item.coverage.registered} de ${days} ${days === 1 ? 'día' : 'días'}`;
      const covered = isPrivateMetric(item, privacy);
      const arrow = covered ? null : habitDirection(item);
      const direction = arrow === '↗' ? '. Subió frente a la semana anterior' : arrow === '↘' ? '. Bajó frente a la semana anterior' : '';
      return <PressFeedback variant="row" radius={brandTokens.radius.inner} outset={rowOutset} accessibilityRole="button" accessibilityLabel={`${item.name}: ${covered ? HIDDEN_LABEL : value}. ${coverage}${direction}`}
        accessibilityHint="Abre esta métrica en Progreso" key={item.id} onPress={() => onOpen(item.id)}
        onLayout={index === 0 ? event => { const h = Math.ceil(event.nativeEvent.layout.height); if (h !== rowHeight) setRowHeight(h); } : undefined}
        style={[styles.row, index > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}
        testID={`home-habit-${item.id}`}>
        <AppIcon color={colors.textMuted} name={homeMetricIcon(item.systemKey,definitions.find(d=>d.id===item.id)?.icon)} size={20} />
        <View style={styles.name}>
          <AppText numberOfLines={1} variant="body">{item.name}</AppText>
          <AppText muted numeric variant="caption">{coverage}</AppText>
        </View>
        <View style={styles.value}>
          {arrow ? <AppText muted testID={`home-habit-${item.id}-direction`} variant="body">{arrow}</AppText> : null}
          {covered ? <HiddenValue variant="title2" /> : <AnimatedNumber value={item.average} format={n => formatValue(n, item.unit, item.valueType)} style={styles.number} variant="title2" />}
        </View>
      </PressFeedback>;
    })}
    </ScrollingRows>
    {stale ? <StaleNote confirmedAt={habits.confirmedAt} now={now} /> : null}
  </View>;
}

// Rows without space between them: the veil only widens, so it never covers the next one.
const rowOutset = { horizontal: pressOutset.horizontal, vertical: 0 };

function ScrollingRows({ children, height, overflow }: { children: ReactNode; height: number; overflow: boolean }) {
  return overflow ? <ScrollView nestedScrollEnabled showsVerticalScrollIndicator bounces={false}
    accessibilityHint="Deslizá para ver más métricas" style={[styles.window, { height }]} contentContainerStyle={styles.windowRows} testID="home-habits-scroll">{children}</ScrollView> : <>{children}</>;
}

const styles = StyleSheet.create({
  window: { flexGrow: 0, marginHorizontal: -pressOutset.horizontal },
  windowRows: { paddingHorizontal: pressOutset.horizontal },
  empty: { gap: brandTokens.space.xs },
  loading: { gap: 0 },
  loadingRow: { justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.sm, minHeight: brandTokens.layout.minTouch, paddingVertical: 0 },
  name: { flex: 1, minWidth: 0 },
  value: { flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.xxs, flexShrink: 1, maxWidth: '50%' },
  number: { flexShrink: 1, fontWeight: '600', textAlign: 'right' },
});
