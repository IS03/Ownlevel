import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { ChartBar, ChartSelectionRule } from './chart-marks';
import { ChartScrub } from './chart-scrub';
import { haptics } from '@/platform/haptics';
import { AppText, brandTokens, spacing, useOwnlevelTheme, useMarkEntrance } from '@/design-system';
import Animated from 'react-native-reanimated';

export type PeriodChartPoint = { key: string; label: string; value: number | null; text: string; onPress?: () => void; hint?: string; soft?: boolean;
  /** `dots` only: the value written over the dot ("62,7"); shown for every point when there are few, otherwise first, last, lowest and highest. */
  valueText?: string };
/** A plan stage behind the points (keys are dates): start inclusive, end exclusive (null = open). */
export type PeriodChartBand = { id: string; start: string; end: string | null; label: string; current: boolean };

const H = 140, DOT = 8, LABEL = 18;

/**
 * One mark per point, fitting the width (IDENTIDAD.md § Gráficos):
 * - `bars`: from 0, so heights compare; 0 is a faint baseline and null is a gap (never 0);
 * - `dots`: a position between the lowest and highest value shown (weight, measures), where bars from 0 would hide the change.
 * Bars are full champagne and dots stress the latest record; `soft` marks a point still in progress.
 */
export function PeriodChart({ points, mode, target, bands, testID, inspection, compact = false }: {
  points: PeriodChartPoint[]; mode: 'bars' | 'dots'; target?: number | null; bands?: PeriodChartBand[]; testID: string;
  /** Portada preview only; default detail charts keep their existing geometry. */
  compact?: boolean;
  /** Opt-in for Métricas: inspect even empty buckets. The whole period fits the width (never a sideways scroll). */
  inspection?: { selectedKey: string | null; onSelect: (key: string) => void };
}) {
  const { colors, scheme } = useOwnlevelTheme();
  const [width, setWidth] = useState(300), entrance = useMarkEntrance();
  const plotHeight = compact ? brandTokens.layout.minTouch : H;
  const known = points.map(p => p.value).filter((v): v is number => v !== null);
  const high = Math.max(mode === 'bars' ? 1 : -Infinity, ...known, ...(mode === 'bars' && target ? [target] : []));
  const low = mode === 'dots' ? Math.min(...known) : inspection ? Math.min(0, ...known, target ?? 0) : 0;
  const lastKnown = points.map(p => p.value !== null).lastIndexOf(true);
  const n = points.length, step = Math.ceil(n / 5);
  // A date every step, and the last one; a step date too close to the last one is skipped so the two never touch.
  const labeled = (i: number) => n <= 6 || i === n - 1 || (i % step === 0 && n - 1 - i >= Math.max(step, 3));
  const bandOf = (key: string) => bands?.find(b => key >= b.start && (b.end === null || key < b.end)) ?? null;
  // Dots can carry their value on top: a few always, many only at the ends and at the lowest and highest.
  const idx = points.flatMap((p, i) => p.value === null ? [] : [i]);
  const byValue = [...idx].sort((a, b) => points[a].value! - points[b].value!);
  const written = new Set(mode !== 'dots' || !points.some(p => p.valueText) ? [] : idx.length <= 6 ? idx
    : [idx[0], idx[idx.length - 1], byValue[0], byValue[byValue.length - 1]]);
  const room = written.size ? LABEL : 0;
  // Dots sit a few points above the dates, so the lowest one never touches its label.
  const lift = mode === 'dots' ? 4 : 0;
  const y = (v: number) => mode === 'bars' ? (plotHeight * v) / (high - low) : high === low ? (plotHeight - room) / 2 : lift + ((v - low) / (high - low)) * (plotHeight - DOT - room - lift);
  const baseline = mode === 'bars' ? y(-low) : 0;
  // Every bucket has the same width, empty ones too: dragging reads them like tapping does.
  const keyAt = (x: number) => points[Math.max(0, Math.min(n - 1, Math.floor(x / (width / Math.max(1, n)))))]?.key ?? null;
  return <ChartScrub scrubID={`${testID}-scrub`} enabled={!!inspection && n > 0} selected={inspection?.selectedKey ?? null} keyAt={keyAt} onSelect={key => inspection?.onSelect(key)}
    testID={testID} onLayout={e => setWidth(e.nativeEvent.layout.width)} style={[styles.chart, { minHeight: plotHeight + 28 }, inspection && { flex: 1 }]}>
    {inspection && low < 0 ? <View pointerEvents="none" style={[styles.target, { top: plotHeight - baseline, borderColor: colors.border }]} /> : null}
    {/* A dashed border on one side draws solid on iOS: the target is a real dashed line. */}
    {mode === 'bars' && target != null && (target !== 0 || inspection) ? <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"
      testID={`${testID}-target`} style={[styles.targetLine, { top: plotHeight - baseline - y(target) - 1 }]}>
      <Svg width="100%" height={2}><Line x1={0} y1={1} x2={width} y2={1} stroke={colors.text} strokeWidth={1} strokeDasharray="4 3" /></Svg>
    </View> : null}
    {points.map((p, i) => {
      // Bars are all champagne (soft only while in progress); dots stress the latest record, as in the sketches.
      const full = mode === 'bars' ? !p.soft : i === lastKnown && !p.soft;
      const color = colors.primary, opacity = full ? 1 : scheme.partial;
      const mark = p.value === null ? null
        : mode === 'dots' ? <>
          <Animated.View entering={entrance.dot(i / Math.max(1, n - 1))} style={StyleSheet.absoluteFill}><View style={[styles.dot, { bottom: y(p.value), backgroundColor: color, opacity }]} /></Animated.View>
          {written.has(i) && p.valueText ? <AppText numeric variant="caption" numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no"
            style={[styles.value, { bottom: y(p.value) + DOT + 2, color: full ? colors.text : colors.textMuted }]}>{p.valueText}</AppText> : null}
        </>
        : <ChartBar height={p.value === 0 ? 1 : Math.max(2, inspection ? Math.abs(y(p.value)) : y(p.value))}
          zero={p.value === 0} negative={p.value < 0} soft={!!p.soft} color={color}
          style={inspection ? { position: 'absolute', bottom: baseline + Math.min(0, y(p.value)), width: Math.min(spacing.xxl, width / Math.max(1, n) * 0.58), maxWidth: '100%', alignSelf: 'center' } : undefined} />;
      const kind = p.value === null ? 'gap' : p.value === 0 && mode === 'bars' ? 'zero' : 'mark';
      const a11y = `${p.label}, ${p.text}`;
      const band = bandOf(p.key), firstOfBand = !!band && (i === 0 || bandOf(points[i - 1].key)?.id !== band.id);
      const backdrop = band ? <View pointerEvents="none" testID={`${testID}-band-${band.id}-${p.key}`}
        style={[{ position: 'absolute', top: 0, bottom: 0, left: -(n > 20 ? 1 : 3), right: -(n > 20 ? 1 : 3) }, { backgroundColor: band.current ? colors.primary : colors.border, opacity: band.current ? 0.14 : 0.45 }]} /> : null;
      const tag = firstOfBand ? <AppText numberOfLines={1} variant="caption" style={[styles.band, { color: band!.current ? colors.primary : colors.textMuted }]}>{band!.label}</AppText> : null;
      const selected = inspection?.selectedKey === p.key;
      const body = <><View style={[styles.plot, { height: plotHeight }]}>{backdrop}{tag}<ChartSelectionRule selected={selected} />{mark}</View>
        <AppText muted numeric variant="caption" numberOfLines={1} style={[styles.date, { width: Math.max(44, width / 5) }]}>{labeled(i) ? p.label : ''}</AppText></>;
      return inspection
        ? <Pressable key={p.key} testID={`${testID}-${p.key}-${kind}`} accessibilityRole="button" accessibilityLabel={a11y}
          accessibilityState={{ selected }} accessibilityHint="Tocá para ver el detalle. Tocá otra vez para quitar la selección."
          onPress={() => { haptics.selection(); inspection.onSelect(p.key); }} style={[styles.slot, { paddingHorizontal: n > 20 ? 1 : 3 }]}>{body}</Pressable>
        : p.onPress && p.value !== null
        ? <Pressable key={p.key} testID={`${testID}-${p.key}-${kind}`} accessibilityRole="button" accessibilityLabel={a11y} accessibilityHint={p.hint} onPress={p.onPress} style={[styles.slot, { paddingHorizontal: n > 20 ? 1 : 3 }]}>{body}</Pressable>
        : <View key={p.key} testID={`${testID}-${p.key}-${kind}`} accessible accessibilityLabel={a11y} style={[styles.slot, { paddingHorizontal: n > 20 ? 1 : 3 }]}>{body}</View>;
    })}
  </ChartScrub>;
}
const styles = StyleSheet.create({
  chart: { flexDirection: 'row', minHeight: H + 28 },
  slot: { flex: 1, minWidth: 0, gap: spacing.xs },
  plot: { height: H, justifyContent: 'flex-end' },
  dot: { position: 'absolute', alignSelf: 'center', width: DOT, height: DOT, borderRadius: DOT / 2 },
  value: { position: 'absolute', left: -24, right: -24, textAlign: 'center' },
  date: { alignSelf: 'center', textAlign: 'center' },
  band: { position: 'absolute', top: 2, left: 2, width: 120, zIndex: 1 },
  target: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed', opacity: 0.6, zIndex: 1 },
  targetLine: { position: 'absolute', left: 0, right: 0, height: 2, opacity: 0.6, zIndex: 1 },
});
