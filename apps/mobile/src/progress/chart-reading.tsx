import { useState, type ReactNode } from 'react';
import Animated, { FadeIn } from 'react-native-reanimated';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon, AppText, PressFeedback, brandTokens, motionDurations, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { useScrubbing } from './chart-scrub';

export type ChartReading = { title: string; value: string; detail: string; note?: string; placeholder?: boolean };

/** Intrinsic, measured reserve: selecting any real observation cannot move the plot, even with Dynamic Type. */
export function ChartReadout({ reading, candidates, testID, accessibilityLabel, onClear, noteTestID, noteHidden = false, clearPresentation = 'row', fade = true }: {
  reading: ChartReading; candidates: ChartReading[]; testID: string; accessibilityLabel?: string; onClear?: () => void; noteTestID?: string; noteHidden?: boolean; clearPresentation?: 'row' | 'inline'; fade?: boolean;
}) {
  const { colors } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const sizeKey = `${width}:${fontScale}`;
  const [measured, setMeasured] = useState({ key: sizeKey, height: 0 });
  if (measured.key !== sizeKey) setMeasured({ key: sizeKey, height: 0 });
  const height = measured.key === sizeKey ? measured.height : 0;
  // A new reading fades in; while a finger runs over the plot it changes in place, or it would never be legible.
  const scrubbing = useScrubbing();
  const text = `${reading.title}|${reading.value}|${reading.detail}|${reading.note ?? ''}`;
  const [faded, setFaded] = useState({ text, turn: 0 });
  if (faded.text !== text) setFaded({ text, turn: scrubbing ? faded.turn : faded.turn + 1 });
  const fields = (item: ChartReading, measurement = false) => <View style={styles.fields}>
    <AppText numeric muted variant="caption">{item.title}</AppText>
    <AppText numeric variant={item.placeholder ? 'subheadline' : 'title1'}>{item.value}</AppText>
    <AppText numeric muted variant="footnote">{item.detail}</AppText>
    {item.note ? <AppText numeric muted variant="footnote" testID={measurement ? undefined : noteTestID} accessibilityElementsHidden={noteHidden} importantForAccessibility={noteHidden ? 'no' : 'auto'}>{item.note}</AppText> : null}
  </View>;
  return <View style={[styles.block, clearPresentation === 'inline' && styles.inlineReading]} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
    <View testID={`${testID}-reserve`} style={{ minHeight: height }}>
      <View key={sizeKey} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.measurements}>
        {[reading, ...candidates].map((item, i) => <View key={i} style={styles.measure} onLayout={e => {
          const next = Math.ceil(e.nativeEvent.layout.height); setMeasured(old => old.key !== sizeKey || old.height >= next ? old : { key: sizeKey, height: next });
        }}>{fields(item, true)}</View>)}
      </View>
      <View testID={testID} accessible accessibilityLiveRegion="polite" accessibilityLabel={accessibilityLabel ?? `${reading.title}, ${reading.value.replace('\n', ', ')}, ${reading.detail}${reading.note ? `, ${reading.note}` : ''}`}>
        <Animated.View key={fade ? faded.turn : undefined}
          entering={fade ? FadeIn.duration(motionDurations.fast) : undefined}>{fields(reading)}</Animated.View>
      </View>
    </View>
    <PressFeedback variant={clearPresentation === 'inline' ? 'control' : 'text'} radius={radius.full} accessibilityRole="button" accessibilityLabel="Quitar selección del gráfico" disabled={!onClear}
      aria-hidden={!onClear} accessibilityElementsHidden={!onClear} importantForAccessibility={onClear ? 'auto' : 'no-hide-descendants'}
      onPress={() => { haptics.selection(); onClear?.(); }} style={[styles.clear, clearPresentation === 'inline' && styles.inlineClear, !onClear && styles.hidden]}>
      {clearPresentation === 'inline' ? <AppIcon name="close" size={17} color={colors.textMuted} /> : <AppText muted variant="subheadline">Ver período completo</AppText>}
    </PressFeedback>
  </View>;
}

/** Explicit navigation always occupies the same row; inspecting a mark never navigates. */
export function ChartOpenAction({ label, onPress, testID, accessibilityLabel }: { label: string; onPress?: () => void; testID?: string; accessibilityLabel?: string }) {
  const { colors } = useOwnlevelTheme();
  const body = <>
    <AppText variant="body" style={[styles.grow, { color: onPress ? colors.primary : colors.textMuted }]}>{label}</AppText>
    {onPress ? <AppIcon name="chevronRight" size={20} color={colors.primary} /> : null}
  </>;
  return onPress ? <PressFeedback variant="row" radius={radius.inner} testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
    onPress={onPress} style={styles.action}>{body}</PressFeedback>
    : <View testID={testID} style={styles.action} accessible accessibilityLabel={`Elegí un punto. ${label}`}>{body}</View>;
}

export function ChartExplanation({ children, label = 'Cómo se calcula' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const { colors } = useOwnlevelTheme();
  return <View style={styles.block}>
    <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }}
      onPress={() => { haptics.selection(); setOpen(v => !v); }} style={styles.action}>
      <AppIcon name="info" size={17} color={colors.textMuted} /><AppText muted variant="subheadline" style={styles.grow}>{label}</AppText>
      <AppIcon name={open ? 'chevronDown' : 'chevronRight'} size={17} color={colors.textMuted} />
    </PressFeedback>
    {open ? <View style={styles.block}>{children}</View> : null}
  </View>;
}
const styles = StyleSheet.create({
  block: { gap: spacing.xs }, fields: { gap: spacing.xs },
  measurements: { ...StyleSheet.absoluteFill, opacity: 0 }, measure: { position: 'absolute', left: 0, right: 0 },
  inlineReading: { paddingRight: brandTokens.layout.minTouch + spacing.xs }, inlineClear: { position: 'absolute', top: 0, right: 0, width: brandTokens.layout.minTouch, alignItems: 'center' },
  clear: { minHeight: brandTokens.layout.minTouch, alignSelf: 'flex-start', justifyContent: 'center' }, hidden: { opacity: 0 },
  action: { minHeight: brandTokens.layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, grow: { flex: 1 },
});
