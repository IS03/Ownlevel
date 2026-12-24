import { useId, useState, type ReactNode } from 'react';
import MaskedView from '@react-native-masked-view/masked-view';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import type { ProgressHabitWeek, ProgressMetricHabit } from '@/api/progress';
import { AnimatedNumber, LinkRow, AppIcon, AppText, BlockError, PressFeedback, brandTokens, motionDurations, pressOutset, useOwnlevelTheme, useReduceMotion, Skeleton, SkeletonText, typography } from '@/design-system';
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

export function HomeHabits({ habits, now, onOpen, onMetrics, onRetry, today, weekStart }: {
  habits: HomeResource<ProgressHabitWeek>; now?: number; onOpen: (metricId: string) => void; onMetrics: () => void; onRetry: () => void; today: string; weekStart: string;
}) {
  const { colors } = useOwnlevelTheme();
  const definitions=useMetricPresentations();
  const privacy = useHomePrivacy();
  const { fontScale, width } = useWindowDimensions();
  // One row's real height (it grows with the text size), so the window shows exactly `limit` rows and a hint of the next.
  const [rowHeight, setRowHeight] = useState<number>(() => Math.max(brandTokens.layout.minTouch, Math.ceil((typography.body.lineHeight + typography.caption.lineHeight) * fontScale)));
  const data = habits.data?.weekStart === weekStart && habits.data.today === today ? habits.data : undefined;
  // Leave room for complete names/values and the remainder action at accessibility sizes.
  const limit = fontScale > 2 ? 1 : fontScale > 1.3 || width < 375 ? 2 : 3;
  if (!data) return habits.status === 'loading'
    ? <Skeleton label="Cargando tus hábitos" style={[styles.loading, { height: rowHeight * (limit + 0.5) }]} testID="home-habits-loading">
      {Array.from({ length: limit }, (_, index) => <View key={index} style={[styles.loadingRow, { height: rowHeight }]}>
        <SkeletonText variant="body" width="46%" /><SkeletonText variant="caption" width="34%" />
      </View>)}
    </Skeleton>
    : <BlockError message="No pudimos cargar Hábitos de esta semana." onRetry={onRetry} testID="home-habits-error" />;
  const stale = habits.status === 'unavailable';
  if (data.items.length === 0) return <View style={styles.empty} testID="home-habits-empty">
    <AppText variant="headline">Tus hábitos, semana a semana</AppText>
    <AppText muted variant="subheadline">Activá una métrica para ver acá tus promedios.</AppText>
    <LinkRow label="Ir a Métricas" onPress={onMetrics} />
    {stale ? <StaleNote confirmedAt={habits.confirmedAt} now={now} /> : null}
  </View>;
  const visibleLimit = stale && data.items.length > limit ? Math.min(2, limit) : limit;
  const overflow = data.items.length > visibleLimit;
  // The block keeps its size: more metrics than fit scroll inside it, with half of the next row showing that there is more.
  const windowHeight = rowHeight * (visibleLimit + 0.5);
  return <View testID="home-week-habits">
    <ScrollingRows height={windowHeight} fadeHeight={rowHeight / 2} overflow={overflow}>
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

function ScrollingRows({ children, height, fadeHeight, overflow }: { children: ReactNode; height: number; fadeHeight: number; overflow: boolean }) {
  return overflow ? <MaskedRows height={height} fadeHeight={fadeHeight}>{children}</MaskedRows> : <>{children}</>;
}

function MaskedRows({ children, height, fadeHeight }: { children: ReactNode; height: number; fadeHeight: number }) {
  const [atBottom, setAtBottom] = useState(false);
  const reduced = useReduceMotion();
  const gradient = useId();
  const fadeIn = reduced ? undefined : FadeIn.duration(motionDurations.fast);
  const fadeOut = reduced ? undefined : FadeOut.duration(motionDurations.fast);
  return <MaskedView style={[styles.window, { height }]} androidRenderingMode="software" testID="home-habits-mask"
    maskElement={<View style={styles.mask} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.maskOpaque} />
      <View style={{ height: fadeHeight }}>
        <Svg width="100%" height={fadeHeight} preserveAspectRatio="none">
          <Defs><LinearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="black" stopOpacity={1} />
            <Stop offset="1" stopColor="black" stopOpacity={0} />
          </LinearGradient></Defs>
          <Rect width="100%" height="100%" fill={`url(#${gradient})`} />
        </Svg>
        {atBottom ? <Animated.View entering={fadeIn} exiting={fadeOut} testID="home-habits-mask-opaque"
          style={styles.maskFill} /> : null}
      </View>
    </View>}>
    <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} scrollEventThrottle={16} bounces={false}
      onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) =>
        setAtBottom(contentSize.height - layoutMeasurement.height - contentOffset.y <= 1)}
      style={{ height, flexGrow: 0 }} contentContainerStyle={styles.windowRows} testID="home-habits-scroll">{children}</ScrollView>
  </MaskedView>;
}

const styles = StyleSheet.create({
  // The clip leaves room for the rows' veil at the sides; the content stays in place.
  window: { flexGrow: 0, marginHorizontal: -pressOutset.horizontal },
  windowRows: { paddingHorizontal: pressOutset.horizontal },
  mask: { flex: 1 },
  maskOpaque: { flex: 1, backgroundColor: 'black' },
  maskFill: { position: 'absolute', inset: 0, backgroundColor: 'black' },
  empty: { gap: brandTokens.space.xs },
  loading: { gap: 0 },
  loadingRow: { justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.sm, minHeight: brandTokens.layout.minTouch, paddingVertical: 0 },
  name: { flex: 1, minWidth: 0 },
  value: { flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.xxs, flexShrink: 1, maxWidth: '50%' },
  number: { flexShrink: 1, fontWeight: '600', textAlign: 'right' },
});
