import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { ProgressSpark, ProgressSparkPoint } from '@/api/progress';
import { AppText, brandTokens, radius, spacing, useOwnlevelTheme, useMarkEntrance } from '@/design-system';
import Animated from 'react-native-reanimated';
import { ChartBar, ChartSelectionRule } from './chart-marks';
import { ChartScrub } from './chart-scrub';
import { ChartReadout, type ChartReading } from './chart-reading';
import { haptics } from '@/platform/haptics';
import { type DateRange, daysBetween, shortRange } from './progress-range';
import { nutritionValue } from './nutrition-values';
import { formatValue } from './progress-format';

/** Shared value scale; each lane retains its own real calendar positions. Gaps remain gaps. */
export function comparisonGeometry(spark: ProgressSpark, mode: 'bars' | 'dots') {
  const values = [...spark.current, ...(spark.reference ?? [])].flatMap(p => p.value === null ? [] : [p.value]);
  const low = mode === 'bars' ? Math.min(0, ...values) : Math.min(...values);
  const high = Math.max(mode === 'bars' ? 0 : -Infinity, ...values);
  return { low, high, position: (value: number) => high === low ? (mode === 'dots' ? 0.5 : 0) : (value - low) / (high - low) };
}

export function ComparisonChart({ spark, current, reference, mode, unit, testID, selection, onSelect, format, detail, empty }: {
  spark: ProgressSpark; current: DateRange; reference: DateRange; mode: 'bars' | 'dots'; unit: string; testID: string; selection: string | null; onSelect: (key: string | null) => void;
  /** A caller with its own words for a value, for what an interval holds or for a lane without data; the defaults are Comparar's. */
  format?: (value: number) => string; detail?: string; empty?: { current: string; reference: string };
}) {
  const { colors } = useOwnlevelTheme(), { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(280), entrance = useMarkEntrance();
  const { low, high, position } = comparisonGeometry(spark, mode);
  const lanes = [{ key: 'reference', label: 'Referencia', range: reference, points: spark.reference ?? [], color: colors.textMuted },
    { key: 'current', label: 'Período elegido', range: current, points: spark.current, color: colors.primary }];
  const count = Math.max(...lanes.map(l => l.points.length));
  // Reserve a full touch target between bucket centers, retaining each lane's own time scale.
  const minimumWidth = Math.max(...lanes.map(l => {
    const centers = l.points.map(p => daysBetween(l.range.start, p.start) - 1 + daysBetween(p.start, p.end) / 2);
    const gaps = centers.slice(1).map((x, i) => x - centers[i]).filter(n => n > 0);
    return gaps.length ? daysBetween(l.range.start, l.range.end) / Math.min(...gaps) * brandTokens.layout.minTouch + brandTokens.layout.minTouch : 0;
  }));
  const plotWidth = Math.max(width, minimumWidth);
  const selected = lanes.flatMap(l => l.points.map(p => ({ ...p, lane: l, id: `${l.key}:${p.start}:${p.end}` }))).find(p => p.id === selection);
  const value = (p: ProgressSparkPoint) => p.value === null ? 'Sin dato' : format ? format(p.value) : unit === 'kcal' ? nutritionValue(p.value, 'kcal') : formatValue(p.value, unit, unit === 'series' ? 'integer' : 'decimal');
  if (!count) return null;
  const plotHeight = brandTokens.layout.minTouch * 2;
  const read = (p: ProgressSparkPoint, lane: typeof lanes[number]): ChartReading => ({ title: `${lane.label} · ${shortRange(p, current.end)}`, value: value(p),
    detail: detail ?? (mode === 'dots' ? 'Último registro del intervalo' : unit === 'series' ? 'Total del intervalo' : 'Promedio por día utilizado del intervalo') });
  const overview: ChartReading = { title: 'Comparación de períodos', value: 'Tocá una barra', detail: 'Consultá su intervalo y valor.', placeholder: true };

  /** Where each interval sits in its lane: the left edge of its touch target, by its own calendar position. */
  const leftOf = (p: ProgressSparkPoint, within: DateRange) => {
    const x = (daysBetween(within.start, p.start) - 1 + daysBetween(p.start, p.end) / 2) / daysBetween(within.start, within.end);
    return Math.max(0, Math.min(plotWidth - brandTokens.layout.minTouch, x * (plotWidth - brandTokens.layout.minTouch)));
  };
  const idOf = (lane: typeof lanes[number], p: ProgressSparkPoint) => `${lane.key}:${p.start}:${p.end}`;
  const nearest = (lane: typeof lanes[number], at: number) => {
    const far = (p: ProgressSparkPoint) => Math.abs(leftOf(p, lane.range) + brandTokens.layout.minTouch / 2 - at);
    const best = lane.points.reduce<ProgressSparkPoint | null>((found, p) => !found || far(p) < far(found) ? p : found, null);
    return best ? idOf(lane, best) : null;
  };
  // A lane wider than the screen scrolls sideways, and there the drag belongs to the scroll: it is read by tapping.
  const scrolls = plotWidth > width;

  return <View testID={testID} style={styles.chart} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
    <ChartReadout testID={`${testID}-readout`} reading={selected ? read(selected, selected.lane) : overview}
      candidates={[overview, ...lanes.flatMap(l => l.points.map(p => read(p, l)))]} onClear={selected ? () => onSelect(null) : undefined} />
    {Number.isFinite(low) && Number.isFinite(high) ? <AppText muted numeric variant="caption">Escala compartida · {formatValue(low, unit)} a {formatValue(high, unit)}</AppText> : null}
    <ScrollView horizontal scrollEnabled={scrolls} showsHorizontalScrollIndicator={false} contentContainerStyle={{ width: plotWidth }}>
      <View style={{ width: plotWidth, gap: spacing.md }}>
        {lanes.map(lane => <View key={lane.key} style={{ gap: spacing.xs }}>
          <View style={[styles.labels, fontScale > 1.3 && styles.stacked]}><AppText variant="caption" style={{ color: lane.color }}>{lane.label}</AppText><AppText numeric muted variant="caption">{shortRange(lane.range, current.end)}</AppText></View>
          <ChartScrub scrubID={`${testID}-${lane.key}-scrub`} enabled={!scrolls && lane.points.length > 0} selected={selection} keyAt={at => nearest(lane, at)} onSelect={onSelect} style={{ height: plotHeight }}>
            {lane.points.map(p => {
              const key = idOf(lane, p);
              const left = leftOf(p, lane.range);
              const y = p.value === null ? 0 : position(p.value);
              return <Pressable key={key} testID={`${testID}-${lane.key}-${p.start}-${p.value === null ? 'missing' : p.value === 0 ? 'zero' : 'mark'}`}
                accessibilityRole="button" accessibilityLabel={`${lane.label}, ${shortRange(p, current.end)}: ${value(p)}`} accessibilityState={{ selected: key === selection }}
                onPress={() => { haptics.selection(); onSelect(key === selection ? null : key); }}
                style={[styles.target, { left, height: plotHeight }]}>
                <ChartSelectionRule selected={key === selection} />
                {p.value === null ? null : mode === 'dots' ? <Animated.View entering={entrance.dot(left / plotWidth)} style={[styles.dot, { bottom: spacing.xs + y * (plotHeight - spacing.lg), backgroundColor: lane.color }]} />
                  : <ChartBar height={p.value === 0 ? 1 : Math.max(1, Math.abs(position(p.value) - position(0)) * (plotHeight - spacing.xs))} zero={p.value === 0} negative={p.value < 0} color={lane.color}
                    style={{ position: 'absolute', bottom: Math.min(position(0), position(p.value)) * (plotHeight - spacing.xs), width: spacing.xl }} />}
              </Pressable>;
            })}
            {!lane.points.some(p => p.value !== null) ? <AppText muted variant="footnote">{empty ? empty[lane.key === 'reference' ? 'reference' : 'current'] : lane.key === 'reference' && spark.reference === null ? 'Serie de referencia no disponible' : 'Sin datos en este período'}</AppText> : null}
          </ChartScrub>
        </View>)}
      </View>
    </ScrollView>

  </View>;
}
const styles = StyleSheet.create({
  chart: { gap: spacing.sm }, labels: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xs }, stacked: { flexDirection: 'column' },
  target: { position: 'absolute', width: brandTokens.layout.minTouch, borderRadius: radius.inner, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: spacing.lg, borderTopLeftRadius: spacing.xs, borderTopRightRadius: spacing.xs },
  dot: { position: 'absolute', width: spacing.xs, height: spacing.xs, borderRadius: radius.full }, readout: { gap: spacing.xs },
});
