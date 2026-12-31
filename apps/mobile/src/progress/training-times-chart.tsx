import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText, brandTokens, pressedStyle, radius, spacing, useReduceMotion } from '@/design-system';
import { ChartBar, ChartSelectionRule } from './chart-marks';
import { ChartScrub, useColumnScrub } from './chart-scrub';
import { haptics } from '@/platform/haptics';
import type { TrainingTimeGroup, TrainingTimeMetric } from '@/api/training-times';
import { timeAt, timeMetricCount, timeMetricText, timeMetricValue, timeRange } from './training-times-model';

/** Two-hour descriptions, never a curve interpolating between independent sessions. The whole day fits the width; dragging reads it without scrolling. */
export function TrainingTimesChart({ bins, metric, selected, unit, onSelect }: { bins: TrainingTimeGroup[]; metric: TrainingTimeMetric; selected: number | null; unit?: string; onSelect: (bin: number | null) => void }) {
  return <TrainingTimingColumns testID="training-times-chart" prefix="training-time-bin" label="Horarios de inicio, de 00 a 24 horas" caption="Hora de inicio · cada columna abarca 2 h"
    selected={selected} onSelect={onSelect} maximum={metric === 'energy' ? 5 : metric === 'improvements' ? 100 : undefined}
    items={bins.map(bin => ({ label: timeAt(bin.fromMinute).slice(0, 2), value: timeMetricValue(bin, metric),
      spoken: `${timeRange(bin)}. ${timeMetricText(bin, metric, unit)}. ${timeMetricCount(bin, metric)} registros utilizados.` }))} />;
}

/** Narrower than this a column stops being readable, so the chart scrolls instead. Dragging reaches every one without aiming. */
const MIN_COLUMN = spacing.xl;
export function TrainingTimingColumns({ items, selected, onSelect, maximum: fixedMaximum, testID, prefix, label, caption }: {
  items: { label: string; value: number | null; spoken: string }[]; selected: number | null; onSelect: (index: number | null) => void;
  maximum?: number; testID: string; prefix: string; label: string; caption: string;
}) {
  const { fontScale } = useWindowDimensions(), reduced = useReduceMotion();
  // Choosing a column reads its sessions from the server. While the finger moves, the value is read here; the choice is made on release,
  // with the same single read a tap makes.
  const [reading, setReading] = useState<number | null>(null), current = reading ?? selected;
  const slot = items.length > 6 && fontScale <= 1.3 ? MIN_COLUMN : brandTokens.layout.minTouch * Math.max(1, fontScale);
  const columns = useColumnScrub(items.map((_, index) => String(index)), slot);
  // The finger can leave in the same frame it reaches the last column: that one counts, not the last one painted.
  const latest = useRef<number | null>(null);
  const read = (key: string) => { latest.current = Number(key); setReading(latest.current); };
  const release = () => { const at = latest.current; latest.current = null; setReading(null); if (at !== null && at !== selected) onSelect(at); };
  const maximum = fixedMaximum ?? Math.max(1, ...items.flatMap(item => item.value === null ? [] : [item.value]));
  return <View style={styles.block} testID={testID}>
    <ScrollView horizontal scrollEnabled={columns.scrollEnabled} onLayout={columns.onLayout} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.content} accessibilityLabel={label}>
      <ChartScrub scrubID={`${testID}-scrub`} {...columns.scrub} selected={selected === null ? null : String(selected)} onSelect={read} onRelease={release} style={styles.columns}>
      {items.map((item, index) => <Pressable key={index} accessibilityRole="button" testID={`${prefix}-${index}`}
        accessibilityState={{ selected: selected === index }} accessibilityLabel={`${item.spoken} Ver sesiones.`}
        onPress={() => { haptics.selection(); onSelect(selected === index ? null : index); }}
        style={({ pressed }) => [styles.column, { minWidth: slot }, pressedStyle(pressed, reduced)]}>
        <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <ChartSelectionRule selected={current === index} />
          {item.value === null ? <AppText muted variant="caption">—</AppText> : <ChartBar height={item.value === 0 ? 1 : 112 * item.value / maximum} zero={item.value === 0} style={styles.bar} />}
        </View>
        <AppText numeric muted={current !== index} variant="caption">{item.label}</AppText>
      </Pressable>)}
      </ChartScrub>
    </ScrollView>
    <AppText muted={reading === null} numeric variant="footnote" testID={`${testID}-caption`}>{reading === null ? caption : items[reading]?.spoken}</AppText>
  </View>;
}
const styles = StyleSheet.create({
  block: { gap: spacing.sm }, content: { flexGrow: 1 }, columns: { flexDirection: 'row', flexGrow: 1 },
  column: { flex: 1, minHeight: brandTokens.layout.minTouch, paddingVertical: spacing.xs, paddingHorizontal: spacing.xs / 2, gap: spacing.sm, borderRadius: radius.chip, alignItems: 'center' },
  track: { height: 120, justifyContent: 'flex-end', alignItems: 'center', width: '100%' }, bar: { width: '80%', maxWidth: spacing.xl },
});
