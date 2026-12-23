import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import type { LoadPattern } from '@/api/active-session';
import { AppIcon, AppText, Button, motionDurations, PressFeedback, radius, sizes, spacing, useOwnlevelTheme } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { quickHistoryDate } from './active-session-model';
import { patternDetail, patternTitle } from './load-pattern-model';
import { lastTimeLabel, spokenLoad, type LastTime } from './session-today-model';

/** Each source keeps its own name; a source with nothing to say has no row, never a zero or a dash. */
type Suggestion = { kind: 'reminder'; text: string } | { kind: 'pattern'; pattern: LoadPattern; disabled: boolean; onPress: () => void };
export function SessionTodayBlock({ goal, last, mode, suggestion, use }: {
  goal: string | null; last: LastTime; mode: string | null; suggestion: Suggestion | null;
  /** Copies the last time into today's sets, on purpose. Only while today's exercise has nothing loaded. */
  use?: { disabled: boolean; onPress: () => void };
}) {
  const lastLoad = last.status === 'ready' ? lastTimeLabel(last.session, mode) : null;
  const lastDate = last.status === 'ready' ? quickHistoryDate(last.session.logDate) : null;
  // Failed is not empty: only then the row says so.
  const lastFailed = last.status === 'unavailable';
  if (!goal && !lastLoad && !lastFailed && !suggestion) return null;
  return <View style={styles.block} testID="session-today">
    <AppText accessibilityRole="header" muted variant="caption">Para hoy</AppText>
    {goal ? <TodayRow label="Objetivo" value={goal} spoken={`Objetivo: ${spokenLoad(goal)}`} testID="session-today-goal" /> : null}
    {lastLoad && lastDate ? <Animated.View entering={FadeIn.duration(motionDurations.fast)}>
      <TodayRow label="Última vez" value={lastLoad} meta={lastDate} spoken={`Última vez, ${lastDate}: ${spokenLoad(lastLoad)}`} testID="session-today-last"
        action={use ? <Button label="Usar" variant="quiet" disabled={use.disabled} accessibilityHint={`Copia las series del ${lastDate} en este ejercicio.`} onPress={use.onPress} /> : null} />
    </Animated.View> : lastFailed ? <TodayRow label="Última vez" meta="No disponible por ahora" spoken="Última vez: no disponible por ahora" testID="session-today-last" /> : null}
    {suggestion?.kind === 'reminder' ? <TodayRow label="Sugerencia" value={suggestion.text} meta="Tu recordatorio" spoken={`Sugerencia, tu recordatorio: ${suggestion.text}`} testID="session-today-reminder" /> : null}
    {suggestion?.kind === 'pattern' ? <PatternRow {...suggestion} /> : null}
  </View>;
}
function TodayRow({ label, value, meta, spoken, action, testID }: { label: string; value?: string; meta?: string; spoken: string; action?: ReactNode; testID: string }) {
  const large = useWindowDimensions().fontScale > 1.3;
  return <View style={large ? styles.lineLarge : styles.line}>
    <View accessible accessibilityLabel={spoken} style={large ? null : styles.fill} testID={testID}><RowText label={label} value={value} meta={meta} /></View>
    {action}
  </View>;
}
/** #537: it reads earlier sessions only, so logging today's sets never moves it. Its sheet holds the evidence and the choices. */
function PatternRow({ pattern, disabled, onPress }: { pattern: LoadPattern; disabled: boolean; onPress: () => void }) {
  const { colors } = useOwnlevelTheme();
  const title = patternTitle(pattern), detail = patternDetail(pattern);
  return <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel={`Sugerencia. ${title}. ${spokenLoad(detail)}`} accessibilityHint="Abre las sesiones que lo muestran"
    disabled={disabled} testID={`load-pattern-${pattern.signal}`} onPress={() => { haptics.selection(); onPress(); }} style={[styles.line, styles.press, disabled && styles.dim]}>
    <View style={styles.fill}><RowText label="Sugerencia" value={title} meta={detail} /></View>
    <AppIcon name="chevronRight" color={colors.textMuted} size={15} />
  </PressFeedback>;
}
function RowText({ label, value, meta }: { label: string; value?: string; meta?: string }) {
  const { fontScale } = useWindowDimensions(), stacked = fontScale > 1.3;
  return <View style={stacked ? styles.stacked : styles.row}>
    <AppText muted variant="footnote" style={stacked ? null : { width: Math.ceil(LABEL_WIDTH * Math.max(1, fontScale)) }}>{label}</AppText>
    <View style={stacked ? null : styles.fill}>
      {value ? <AppText numeric variant="subheadline">{value}</AppText> : null}
      {meta ? <AppText muted numeric variant="footnote">{meta}</AppText> : null}
    </View>
  </View>;
}
const LABEL_WIDTH = 80;
const styles = StyleSheet.create({
  block: { gap: spacing.xs }, fill: { flex: 1 }, dim: { opacity: 0.45 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, press: { minHeight: sizes.touchTarget, paddingVertical: spacing.xs }, lineLarge: { alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }, stacked: { gap: 0 },
});
