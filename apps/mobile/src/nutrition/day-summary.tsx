import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { MobileNutritionDayResponse } from '@/api/nutrition-day';
import { AnimatedNumber, AppText, PREVIOUS_OPACITY, PressFeedback, brandTokens, radius, useOwnlevelTheme, useReduceMotion, useTweenedNumber } from '@/design-system';
import { PendingValue } from './pending-value';
import { NutritionSwitchText } from '@/home/home-nutrition-switch';
import { number, nutrientAmount } from './day-format';
import { dayRings, type RingReading } from './day-home-model';
import { MovingNutritionRings } from './day-rings';

export function readingLabel(reading: RingReading, unit: string, remaining = false) {
  if (reading.value === null) return 'Sin dato';
  const value = remaining && reading.target !== null ? reading.target - reading.value : reading.value;
  return `${number(value)}${unit ? ` ${unit}` : ''}${reading.partial ? ' · parcial' : ''}`;
}
/** Each total counts in its own leaf: its frames redraw one line of text, never the whole summary. */
function SummaryValue({ label, reading: confirmed, pending, unit, progress, remaining, reduced, color, testID, onPress }: {
  label: string; reading: RingReading; pending: boolean; unit: string; progress: Animated.Value; remaining: boolean; reduced: boolean; color: string; testID: string; onPress?: () => void;
}) {
  const reading = { ...confirmed, value: useTweenedNumber(confirmed.value) };
  const content = <>
    <View style={styles.label}><View style={[styles.dot, { backgroundColor: color }]} /><AppText muted variant="footnote">{label}</AppText></View>
    <PendingValue pending={pending} style={styles.value}>
      <NutritionSwitchText alternate={readingLabel(reading, '', true)} numeric progress={progress} reduced={reduced} remaining={remaining}
        testID={testID} value={readingLabel(reading, '')} variant="title2" />
      {reading.target === null ? <AppText muted numeric variant="caption">{unit}</AppText>
        : <AnimatedNumber muted value={reading.target} format={target => `/ ${number(target)}${unit === 'g' ? ' g' : ''}`} variant="caption" />}
    </PendingValue>
    {reading.target === null ? <AppText muted variant="caption">Sin objetivo</AppText> : null}
  </>;
  return onPress ? <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel="Proteína del día"
    onPress={onPress} style={[styles.stat, styles.tappableStat]} testID="protein-day-open">{content}</PressFeedback> : <View style={styles.stat}>{content}</View>;
}
function Macro({ label, value, empty, pending }: { label: string; value: DayNutrient | null; empty: string; pending: boolean }) {
  const total = useTweenedNumber(value ? value.total.knownTotal : null);
  return <View style={styles.macro}>
    <AppText muted variant="caption">{label}</AppText>
    <PendingValue pending={pending}><AppText numeric variant="subheadline">{value ? nutrientAmount({ ...value.total, knownTotal: total ?? value.total.knownTotal }, value.entries, 'g') : empty}</AppText></PendingValue>
  </View>;
}
type DayNutrient = { total: { knownTotal: number; missingCount: number }; entries: number };
/**
 * `pending`: another day is being read. `data` is still the previous one, and only its drawing stays, dimmed: the totals are covered
 * and announced as loading, so nothing of one day is ever read as another's. Its arcs then move to the new day.
 */
export function NutritionDaySummary({ data, onProtein, pending = false }: { data: MobileNutritionDayResponse; onProtein?: () => void; pending?: boolean }) {
  const { colors, isDark } = useOwnlevelTheme();
  const { width, fontScale } = useWindowDimensions();
  const reduced = useReduceMotion();
  const [remaining, setRemaining] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  const hasToggled = useRef(false);
  useEffect(() => {
    if (!hasToggled.current && !remaining) return;
    hasToggled.current = true;
    const [x1, y1, x2, y2] = brandTokens.motion.easing;
    const animation = Animated.timing(progress, { toValue: remaining ? 1 : 0, duration: reduced ? 200 : 300,
      easing: Easing.bezier(x1, y1, x2, y2), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced, remaining]);
  // A confirmed missing day log contains an empty meal list: intake is zero, but no objective snapshot exists.
  const confirmedEmpty = data.date <= data.today && data.nutrition.status === 'ok' && data.nutrition.data.dayState === 'missing';
  const raw = confirmedEmpty ? { calories: { value: 0, target: null, partial: false }, protein: { value: 0, target: null, partial: false } } : dayRings(data);
  const n = data.nutrition.status === 'ok' && data.nutrition.data.dayState === 'recorded' ? data.nutrition.data : null;
  const macro = (key: 'carbsG' | 'fatG'): DayNutrient | null => n ? { total: n.summary[key], entries: n.summary.entryCount } : null;
  const canToggle = !pending && [raw.calories, raw.protein].some(r => r.target !== null && r.value !== null);
  const status = remaining ? 'Te falta' : 'Llevás';
  const stacked = width < 350 || fontScale > 1.3;
  return <PressFeedback variant="card" radius={radius.card} accessibilityRole="button" accessibilityState={{ disabled: !canToggle, busy: pending }} disabled={!canToggle}
    accessibilityLabel={pending ? 'Cargando el día elegido' : `${status}. Calorías: ${readingLabel(raw.calories, 'kcal', remaining)}. Objetivo: ${raw.calories.target === null ? 'sin objetivo' : number(raw.calories.target)} kcal. Proteína: ${readingLabel(raw.protein, 'g', remaining)}. Objetivo: ${raw.protein.target === null ? 'sin objetivo' : number(raw.protein.target)} g. Carbos: ${n ? nutrientAmount(n.summary.carbsG, n.summary.entryCount, 'g') : confirmedEmpty ? '0 g' : 'Sin dato'}. Grasas: ${n ? nutrientAmount(n.summary.fatG, n.summary.entryCount, 'g') : confirmedEmpty ? '0 g' : 'Sin dato'}.`}
    accessibilityHint={canToggle ? `Tocá para ver lo que ${remaining ? 'llevás' : 'te falta'}. Los valores negativos indican cuánto superaste el objetivo.` : undefined}
    onPress={() => setRemaining(v => !v)} style={[styles.summary, stacked && styles.stacked]} testID="nutrition-summary">
    <View style={pending && styles.held}><MovingNutritionRings fill gradient={data.date === data.today} calories={raw.calories} protein={raw.protein} /></View>
    <View style={[styles.legend, stacked && styles.stackedLegend]}>
      <AppText muted variant="caption" testID="nutrition-summary-mode">{status}</AppText>
      <SummaryValue label="Calorías" pending={pending} reading={raw.calories} unit="kcal" progress={progress} remaining={remaining} reduced={reduced}
        color={brandTokens.palette.dark.accent} testID="nutrition-calorie-value" />
      <SummaryValue label="Proteína" pending={pending} reading={raw.protein} unit="g" progress={progress} remaining={remaining} reduced={reduced}
        color={isDark ? brandTokens.palette.dark.heroTo : colors.primary} testID="nutrition-protein-value" onPress={pending ? undefined : onProtein} />
      <View style={[styles.macros, { opacity: remaining ? 0.55 : 1 }]} testID="nutrition-summary-macros">
        {(['carbsG', 'fatG'] as const).map((key, i) => <Macro key={key} label={i === 0 ? 'Carbos' : 'Grasas'} value={macro(key)}
          empty={confirmedEmpty ? '0 g' : 'Sin dato'} pending={pending} />)}
      </View>
    </View>
  </PressFeedback>;
}
const styles = StyleSheet.create({
  summary: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 8 },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  stackedLegend: { flex: 0, width: '100%' }, legend: { flex: 1, gap: 8 }, stat: { gap: 0 }, tappableStat: { minHeight: 44 }, label: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 }, value: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 4 },
  held: { opacity: PREVIOUS_OPACITY },
  macros: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' }, macro: { gap: 0 },
});
