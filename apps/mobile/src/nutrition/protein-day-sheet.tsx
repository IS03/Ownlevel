import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import type { MobileNutritionDayResponse } from '@/api/nutrition-day';
import { AnimatedNumber, AppSheet, AppText, ScreenGlow, brandTokens, spacing, useAppSheetDismiss, useOwnlevelTheme } from '@/design-system';
import { RoutineSheetButton } from '@/training/routine-sheet-button';
import { amount } from './day-format';
import { clock, nowMinute, proteinDay, proteinDomain, type ProteinStep, type ProteinSum } from './protein-day-model';

type RecordedDay = Extract<Extract<MobileNutritionDayResponse['nutrition'], { status: 'ok' }>['data'], { dayState: 'recorded' }>;
const PLOT = 140, DOT = 3, STROKE = 2;
const grams = (n: number) => amount(n, 'g');
const sumText = ({ value, missing }: ProteinSum) => value === null ? 'Sin dato' : `${grams(value)}${missing ? ' · parcial' : ''}`;

/** Decision B1-1: the day's protein along its hours, built from the meals already on screen (no extra read). */
export function ProteinDaySheet({ day, date, today, onClose }: { day: RecordedDay; date: string; today: string; onClose: () => void }) {
  const { colors } = useOwnlevelTheme();
  return <AppSheet onClose={onClose} closeLabel="Cerrar proteína del día desde el fondo" testID="protein-day-sheet"
    style={[styles.sheet, { backgroundColor: colors.background }]}>
    <ScreenGlow />
    <Body day={day} date={date} today={today} />
  </AppSheet>;
}
function Body({ day, date, today }: { day: RecordedDay; date: string; today: string }) {
  const dismiss = useAppSheetDismiss(), insets = useSafeAreaInsets();
  const { knownTotal, missingCount } = day.summary.proteinG, target = day.context.proteinTargetG;
  const total = day.summary.entryCount > 0 && missingCount === day.summary.entryCount ? null : knownTotal;
  const model = proteinDay(day.meals, date);
  // An imported summary is not a meal: without the value, its own row says so.
  const missing = missingCount - (model.imported?.missing ?? 0);
  const notes = [
    model.imported ? 'Incluye un resumen importado, sin horas: no hay curva.' : null,
    model.untimed !== null ? `Sin hora: ${grams(model.untimed)}` : null,
    missing > 0 ? `Falta el dato en ${missing} ${missing === 1 ? 'comida' : 'comidas'}` : null,
  ].filter((note): note is string => note !== null);
  return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
    contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.md }]}>
    <View style={styles.header}><AppText accessibilityRole="header" variant="title2" style={styles.flex}>Proteína del día</AppText>
      <RoutineSheetButton label="Cerrar Proteína del día" icon="close" onPress={() => dismiss()} />
    </View>
    <View style={styles.total} testID="protein-day-total">
      <AnimatedNumber value={total} format={grams} empty="Sin dato" variant="largeTitle" />
      {target !== null || (total !== null && missingCount > 0) ? <AppText muted numeric variant="subheadline">
        {[target !== null ? `${total === null ? 'Objetivo:' : 'de'} ${grams(target)}` : null, total !== null && missingCount > 0 ? 'parcial' : null].filter(Boolean).join(' · ')}
      </AppText> : null}
    </View>
    {model.steps.length ? <ProteinCurve steps={model.steps} target={target} date={date} today={today} /> : null}
    {notes.length ? <View style={styles.notes}>{notes.map(note => <AppText key={note} muted numeric variant="footnote">{note}</AppText>)}</View> : null}
    {model.groups.length || model.imported ? <View>
      {model.groups.map((g, i) => <Row key={g.key} label={g.label} sum={g} divider={i > 0} />)}
      {model.imported ? <Row label="Resumen importado" sum={model.imported} divider={model.groups.length > 0} /> : null}
    </View> : null}
  </ScrollView>;
}
function Row({ label, sum, divider }: { label: string; sum: ProteinSum; divider: boolean }) {
  const { colors } = useOwnlevelTheme();
  const stacked = useWindowDimensions().fontScale > 1.3;
  return <View accessible accessibilityLabel={`${label}: ${sumText(sum)}`} testID={`protein-day-row-${label}`}
    style={[styles.row, stacked && styles.stacked, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
    <AppText>{label}</AppText><AppText muted numeric>{sumText(sum)}</AppText>
  </View>;
}

/** Each meal goes up one step at its time. The dashed line is the day's target, never a target per meal. */
function ProteinCurve({ steps, target, date, today }: { steps: ProteinStep[]; target: number | null; date: string; today: string }) {
  const { colors } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(300), [now] = useState(() => Date.now());
  const { start, end } = proteinDomain(steps), last = steps[steps.length - 1];
  const goal = target !== null && target > 0 ? target : null;
  // Room over the highest mark for the target's own label, at any text size.
  const label = brandTokens.typeScale.caption.lineHeight * fontScale, top = Math.max(DOT, goal ? label + 2 : 0), bottom = top + PLOT;
  const max = Math.max(1, last.total, goal ?? 0);
  const x = (minute: number) => DOT + ((minute - start) / (end - start)) * (width - 2 * DOT);
  const y = (value: number) => bottom - (value / max) * PLOT;
  // Today's line stops now: the hours to come have nothing to say yet.
  const until = Math.min(end, Math.max(last.minute, nowMinute(date, today, now) ?? end));
  const path = `M ${x(start)} ${y(0)} ${steps.map(s => `H ${x(s.minute)} V ${y(s.total)}`).join(' ')} H ${x(until)}`;
  const every = fontScale > 1.3 ? 12 * 60 : 6 * 60, tick = 56 * Math.max(1, fontScale);
  const ticks = Array.from({ length: Math.floor(end / every) + 1 }, (_, i) => i * every).filter(m => m >= start);
  const spoken = `Proteína acumulada por hora. ${steps.map(s => `${clock(s.minute)}, ${grams(s.total)}`).join('. ')}.${goal ? ` Objetivo del día: ${grams(goal)}.` : ''}`;
  return <View accessible accessibilityRole="image" accessibilityLabel={spoken} testID="protein-day-curve" onLayout={e => setWidth(e.nativeEvent.layout.width)}>
    <View style={{ height: bottom + STROKE }}>
      <Svg width="100%" height="100%">
        <Line x1={0} y1={bottom} x2={width} y2={bottom} stroke={colors.border} strokeWidth={StyleSheet.hairlineWidth} />
        {goal ? <Line testID="protein-day-target" x1={0} y1={y(goal)} x2={width} y2={y(goal)} stroke={colors.text} strokeOpacity={0.6} strokeWidth={1} strokeDasharray="4 3" /> : null}
        <Path testID="protein-day-path" d={path} fill="none" stroke={colors.primary} strokeWidth={STROKE} strokeLinejoin="round" />
        {steps.map(s => <Circle key={s.id} cx={x(s.minute)} cy={y(s.total)} r={DOT} fill={colors.primary} />)}
      </Svg>
      {goal ? <AppText muted numeric variant="caption" style={[styles.goal, { top: y(goal) - label - 2 }]}>Objetivo {grams(goal)}</AppText> : null}
    </View>
    <View style={{ height: label + spacing.xs }}>{ticks.map(m => {
      const left = Math.max(0, Math.min(width - tick, x(m) - tick / 2));
      return <AppText key={m} muted numeric variant="caption" numberOfLines={1}
        style={[styles.tick, { left, width: tick, textAlign: left === 0 ? 'left' : left === width - tick ? 'right' : 'center' }]}>{m / 60} h</AppText>;
    })}</View>
  </View>;
}
const styles = StyleSheet.create({
  flex: { flex: 1 }, sheet: { maxHeight: '90%' }, content: { padding: spacing.lg, gap: spacing.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.sm },
  // On the left, over the line: the curve is still low there.
  goal: { position: 'absolute', left: 0 }, tick: { position: 'absolute', top: spacing.xs }, notes: { gap: spacing.xs },
  row: { minHeight: brandTokens.layout.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.sm },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 0 },
});
