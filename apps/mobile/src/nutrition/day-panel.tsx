import { useCallback, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { RoutineSheetButton } from '@/training/routine-sheet-button';
import { StyleSheet, View } from 'react-native';
import type { MobileNutritionDayResponse, NutritionDayMetric } from '@/api/nutrition-day';
import { AnimatedNumber, AppIcon, AppSheet, AppSheetScrollView, AppText, GlassSurface, PREVIOUS_OPACITY, PressFeedback, ScreenGlow, brandTokens, useAppSheetDismiss, useOwnlevelTheme, useReduceMotion, useTweenedNumber, type AppIconName } from '@/design-system';
import { homeMetricIcon } from '@/home/home-metric-icons';
import { amount } from './day-format';
import { dayBalance } from './day-home-model';
import { NutritionSectionHeading } from './day-controls';
import { NutritionDayDetails, metricValue, type DayContextAction } from './day-details';
import { canWriteDay } from './day-write-model';
import { canEditDayMetric } from './metric-entry-model';
import { NutritionCalorieRing, ringDrawnTurns } from './day-rings';
import { PendingValue } from './pending-value';
import {useMetricPresentations} from '@/metrics/presentation-provider';

/** The ring and its number count together. */
const RING_COUNT = brandTokens.motion.duration.slow + 150;

function PanelCell({ title, value, target, icon, onPress, metric, actionLabel, date, pending, count }: {
  /** The day on screen: a value that changes with it is another day's, not something just logged. */
  date: string; pending: boolean; count?: { value: number | null; format: (value: number) => string };
  title: string; value: string; target?: string; actionLabel?: string; icon: AppIconName; onPress?: () => void; metric?: NutritionDayMetric;
}) {
  const { colors } = useOwnlevelTheme(), reduced = useReduceMotion();
  // A new metric value: the ring fills to it; without a target the icon gives a small bump instead. Back to «Sin dato» (an undone
  // first reading) the ring drains to empty; the text and VoiceOver read `value`, already «Sin dato» at the confirmation (#510).
  const goal = metric?.target ?? null;
  // Past the goal the ring draws base + current lap: draining starts from that drawing, never from the raw count (18.000 / 8.000).
  const drawn = useCallback((value: number) => goal !== null && goal > 0 ? goal * ringDrawnTurns(value / goal) : value, [goal]);
  const shown = useTweenedNumber(metric?.value ?? null, RING_COUNT, { fromEmpty: true, toEmpty: true, drawn });
  const bump = useSharedValue(1);
  const [last, setLast] = useState(metric?.value ?? null), [lastDate, setLastDate] = useState(date);
  if (date !== lastDate) {
    setLastDate(date);
    setLast(metric?.value ?? null);
  } else if ((metric?.value ?? null) !== last) {
    const next = metric?.value ?? null;
    setLast(next);
    if (!reduced && metric && metric.target === null && next !== null && (last === null || next > last)) {
      bump.set(withSequence(withTiming(1.18, { duration: brandTokens.motion.duration.fast }), withSpring(1, brandTokens.motion.spring)));
    }
  }
  const bumped = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }));
  const content = <>
    <Animated.View testID={`nutrition-panel-icon-${metric?.id ?? icon}`} style={[styles.icon, bumped]}>
      {metric ? <View style={[StyleSheet.absoluteFill, pending && styles.held]}><NutritionCalorieRing size={36} reading={{ value: shown, target: metric.target, partial: false }} track={colors.border} quietUnknown testID={`nutrition-metric-ring-${metric.id}`} /></View> : null}
      <AppIcon name={icon} color={colors.textMuted} size={17} />
    </Animated.View>
    <View style={styles.cellText}>
      <AppText muted variant="caption">{title}</AppText>
      {/* The goal always has its own line (#510): the cell is the same height with or without a reading, so the icon never moves. */}
      {/* The number counts with its ring (same start, same duration), but a missing reading is «—» at once while the ring still drains. */}
      <PendingValue pending={pending}>{metric ? <AnimatedNumber value={metric.value} format={n => metricValue(metric, n)} duration={RING_COUNT} variant="headline" accessibilityLabel={value} />
        : count ? <AnimatedNumber value={count.value} format={count.format} places={0} duration={RING_COUNT} variant="headline" accessibilityLabel={value} /> : null}</PendingValue>
      {target ? <AppText muted numeric variant="caption">{target}</AppText> : null}
    </View>
  </>;
  // The shared press response (champagne veil + a small shrink); the cell keeps its place, so the content never moves.
  return onPress ? <PressFeedback accessibilityRole="button" accessibilityState={{ busy: pending, disabled: pending }} disabled={pending} accessibilityLabel={pending ? `${title}: cargando` : `${title}: ${value}${target ? ` ${target}` : ''}. ${actionLabel ?? 'Editar actividad'}`}
    onPress={onPress} style={styles.cell} testID={metric ? `nutrition-metric-${metric.id}` : undefined} variant="row">
    {content}
  </PressFeedback> : <View style={styles.cell}>{content}</View>;
}
export function NutritionDayPanel({ data, onDetail, onMetric, pending = false }: {
  /** Another day is being read (see `NutritionDaySummary`). */
  pending?: boolean;
  data: MobileNutritionDayResponse; onDetail: () => void; onMetric?: (data: MobileNutritionDayResponse, metric: NutritionDayMetric) => void;
}) {
  const { colors } = useOwnlevelTheme();
  const definitions=useMetricPresentations();
  const n = data.nutrition.status === 'ok' && data.nutrition.data.dayState === 'recorded' ? data.nutrition.data : null;
  const kcal = n ? dayBalance(n) : null;
  // The arrow carries the direction; the number is the magnitude (no minus sign next to an arrow, no color).
  const balance = (kcal: number) => `${kcal < 0 ? '↘ ' : kcal > 0 ? '↗ ' : ''}${amount(Math.abs(kcal), 'kcal')}${n && n.summary.calories.missingCount > 0 ? ' · parcial' : ''}`;
  const spent = n?.context.expenditureKcal ?? null, day = { date: data.date, pending };
  const metrics = data.activity.status === 'ok' ? data.activity.data.metrics : [];
  return <View style={styles.section} testID="nutrition-day-panel">
    <NutritionSectionHeading action="Detalle" onAction={pending ? undefined : onDetail}>Tu día</NutritionSectionHeading>
    {/* E5 explicitly allows glass for this action panel; bocetos/PENDIENTES.md records the brand exception. */}
    <GlassSurface style={styles.panel} testID="nutrition-day-panel-material">
      <View style={styles.row}>
        <PanelCell {...day} title="Gasto estimado" value={amount(spent, 'kcal')} count={{ value: spent, format: value => amount(value, 'kcal') }} icon="flame" actionLabel="Abrir detalle del día" onPress={onDetail} />
        <PanelCell {...day} title="Balance" value={kcal === null ? 'Sin dato' : balance(kcal)} count={{ value: kcal, format: balance }}
          icon="scale" actionLabel="Abrir detalle del día" onPress={onDetail} />
      </View>
      {data.activity.status === 'unavailable' ? <AppText muted variant="footnote">Las métricas de esta fecha no están disponibles. Deslizá para reintentar.</AppText>
        : metrics.length === 0 ? <AppText muted variant="footnote">No hay métricas disponibles para esta fecha.</AppText>
        : <View style={[styles.metrics, { borderTopColor: colors.border }]}>
          {metrics.map(m => <PanelCell {...day} key={m.id} title={`${m.label}${m.isActive ? '' : ' · archivada'}`} value={metricValue(m, m.value)}
            target={m.target !== null ? `/ ${metricValue(m, m.target)}` : undefined} icon={homeMetricIcon(m.systemKey,definitions.find(d=>d.id===m.id)?.icon)} actionLabel={m.value === null ? 'Cargar esta métrica' : 'Editar esta métrica'} onPress={onMetric && canEditDayMetric(data, m) ? () => onMetric(data, m) : undefined} metric={m} />)}
        </View>}
    </GlassSurface>
  </View>;
}
export function NutritionDayDetailSheet({ data, onClose, onContext }: {
  data: MobileNutritionDayResponse; onClose: () => void; onActivity?: (data: MobileNutritionDayResponse) => void; onContext?: DayContextAction;
}) {
  const { colors } = useOwnlevelTheme();
  return <AppSheet onClose={onClose} closeLabel="Cerrar detalle del día desde el fondo" testID="nutrition-day-detail-sheet"
    style={[styles.detailSheet, { backgroundColor: colors.background }]}>
    <ScreenGlow />
    <DetailBody data={data} onContext={onContext} />
  </AppSheet>;
}
function DetailBody({ data, onContext }: { data: MobileNutritionDayResponse; onContext?: DayContextAction }) {
  const dismiss = useAppSheetDismiss(), insets = useSafeAreaInsets();
  // A value row opens the context editor focused on that number once this sheet is fully gone (no sheet over sheet).
  const adjust: DayContextAction = (day, field) => dismiss(() => onContext?.(day, field));
  const canAdjust = onContext && canWriteDay('context', data);
  // The safe area is padding of the content, not of the sheet: outside the scroll it was a solid strip that cut the rows (#801).
  return <AppSheetScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} testID="nutrition-day-detail-scroll"
    contentContainerStyle={[styles.detailContent, { paddingBottom: brandTokens.space.md + Math.max(insets.bottom, brandTokens.space.md) }]}>
    <View style={styles.detailHeader}><AppText accessibilityRole="header" variant="title2" style={{ flex: 1 }}>Tu día</AppText>
      <RoutineSheetButton label="Cerrar Detalle del día" icon="close" onPress={() => dismiss()} />
    </View>
    <NutritionDayDetails data={data} onContext={canAdjust ? adjust : undefined} />
  </AppSheetScrollView>;
}
const styles = StyleSheet.create({

  detailSheet: { maxHeight: '90%' },
  detailContent: { padding: 16, gap: 20 }, detailHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  section: { gap: 8 }, panel: { borderRadius: 20, padding: 18, gap: 12 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  cell: { flex: 1, minWidth: '42%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12 },
  held: { opacity: PREVIOUS_OPACITY },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, cellText: { flex: 1 },
});
