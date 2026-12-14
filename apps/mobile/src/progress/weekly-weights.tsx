import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon, AppText, Separator, appIconSize, brandTokens, spacing, useOwnlevelTheme } from '@/design-system';
import { displayNutritionDate } from '@/nutrition/day-format';
import { MIN_WEEKLY_WEIGH_INS, weeklyWeights, type BodyWeekly } from '../../../../src/lib/progress/body-evolution/weekly';
import { arrowDelta, formatValue } from './progress-format';
import { shortRange } from './progress-range';

const WEEKDAY = new Intl.DateTimeFormat('es-AR', { weekday: 'short', timeZone: 'UTC' });
const weekday = (date: string) => `${WEEKDAY.format(new Date(`${date}T12:00:00Z`)).replace('.', '')} ${Number(date.slice(8, 10))}`;
const weighIns = (count: number) => count === 1 ? '1 pesaje' : `${count} pesajes`;
const REASON = {
  week_insufficient: `No se puede calcular el cambio: esta semana tiene menos de ${MIN_WEEKLY_WEIGH_INS} pesajes`,
  previous_week_insufficient: `No se puede calcular el cambio: la semana anterior tiene menos de ${MIN_WEEKLY_WEIGH_INS} pesajes`,
} as const;
/**
 * A change that was computed. Zero is a real equality between two medians, said as such: "sin cambio" would read like the
 * comparison that could not be made (#415).
 */
export function changeText(change: number) {
  return Math.abs(change) < 1e-9 ? '= 0 kg, igual que la semana anterior' : `${arrowDelta(change, 'kg')} frente a la semana anterior`;
}

function weeksNewestFirst(weekly: BodyWeekly, today: string) {
  const changes = new Map(weekly.changes.map(change => [change.weekStart, change]));
  return [...weekly.weeks].reverse().map(week => ({
    week,
    label: `Semana ${shortRange(week, today)}`,
    change: changes.get(week.start),
  }));
}

/**
 * For the quarterly report: one row per closed week, newest first, with its median, its weigh-in dates, and the change from the
 * week right before, with an arrow and its size. Never a color or a word that judges it, and never across an empty week.
 */
export function weeklyRows(weekly: BodyWeekly, today: string) {
  return weeksNewestFirst(weekly, today).map(({ week, label, change }) => {
    const value = week.median === null ? 'Sin mediana' : `Mediana ${formatValue(week.median, 'kg')}`;
    const dates = week.weighIns.length ? `${weighIns(week.weighIns.length)}: ${week.weighIns.map(row => weekday(row.date)).join(', ')}` : 'Sin pesajes';
    const versus = !change ? null : change.change === null ? REASON[change.reason as keyof typeof REASON] : changeText(change.change);
    const detail = versus ? `${dates} · ${versus}` : dates;
    return { key: week.start, label, value, detail, spoken: `${label}: ${value.toLocaleLowerCase('es-AR')}. ${detail}` };
  });
}

function WeekRow({ week, label, change, stacked }: { week: BodyWeekly['weeks'][number]; label: string; change: number | null; stacked: boolean }) {
  const { colors } = useOwnlevelTheme();
  const [open, setOpen] = useState(false);
  const hasRecords = week.weighIns.length > 0;
  const count = hasRecords ? weighIns(week.weighIns.length) : 'Sin pesajes';
  const median = week.median === null ? null : formatValue(week.median, 'kg');
  const delta = change === null ? null : change === 0 ? '= 0 kg' : arrowDelta(change, 'kg');
  const spokenDelta = change === null ? '' : change === 0 ? '. Igual que la semana anterior, 0 kg de diferencia'
    : `. ${formatValue(Math.abs(change), 'kg')} ${change > 0 ? 'más' : 'menos'} que la semana anterior`;
  const spoken = `${label}. ${median === null ? 'Sin mediana' : `Mediana ${median}`}. ${count}${spokenDelta}`;
  const summary = <View style={[styles.pair, stacked && styles.stacked]}>
    <View style={styles.column}>
      <AppText numeric variant="subheadline">{label}</AppText>
      <AppText muted numeric variant="footnote">{count}</AppText>
    </View>
    <View style={[styles.column, !stacked && styles.end]}>
      {median === null ? <AppText muted variant="subheadline">Sin mediana</AppText> : <>
        <AppText muted variant="caption">Mediana</AppText>
        <AppText numeric variant="title2">{median}</AppText>
        {delta !== null ? <AppText muted numeric variant="footnote">{delta}</AppText> : null}
      </>}
    </View>
  </View>;

  if (!hasRecords) return <View accessible accessibilityLabel={spoken} style={[styles.row, styles.withoutChevron]}>{summary}</View>;

  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel={spoken} accessibilityState={{ expanded: open }}
      accessibilityHint={open ? 'Ocultá los pesajes de esta semana' : 'Mostrá los pesajes de esta semana'}
      onPress={() => setOpen(value => !value)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {summary}
      <View style={open ? styles.flipped : undefined}>
        <AppIcon name="chevronDown" size={appIconSize.row} color={open ? colors.primary : colors.textMuted} />
      </View>
    </Pressable>
    {open ? <View style={styles.records}>
      {week.weighIns.map(({ date, value }) => {
        const dateLabel = displayNutritionDate(date);
        const weight = formatValue(value, 'kg');
        return <View key={date} accessible accessibilityLabel={`${dateLabel}, ${weight}`} style={[styles.record, stacked && styles.stacked]}>
          <AppText muted numeric variant="footnote" style={styles.date}>{dateLabel}</AppText>
          <AppText numeric variant="subheadline">{weight}</AppText>
        </View>;
      })}
    </View> : null}
  </View>;
}

/** Present the existing weekly DTO, including the recorded values behind each median. */
export function WeeklyWeightRows({ weekly, today }: { weekly: BodyWeekly; today: string }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3 || width < 360;
  const rows = weeksNewestFirst(weekly, today);
  return rows.length ? <View>{rows.map(({ week, label, change }, index) => <View key={week.start}>
    {index > 0 ? <Separator /> : null}
    <WeekRow week={week} label={label} change={change?.change ?? null} stacked={stacked} />
  </View>)}</View> : <AppText muted variant="footnote" testID="body-weekly-empty">Este período no tiene semanas completas ya cerradas.</AppText>;
}

/** Cuerpo → peso: the weeks of the period already read. Nothing is asked for here, and nothing is interpolated. */
export function WeeklyWeights({ observations, period, today, compactMethod = false }: { compactMethod?: boolean; observations: readonly { date: string; value: number }[]; period: { start: string; end: string }; today: string }) {
  const weekly = weeklyWeights(observations, period, today);
  const left = weekly.outside.partialWeeks + weekly.outside.currentWeek;
  const showMethod = !compactMethod || weekly.weeks.length > 0;
  return <View style={styles.section} testID="body-weekly">
    <AppText muted variant="footnote" accessibilityRole="header">Semana a semana</AppText>
    <WeeklyWeightRows weekly={weekly} today={today} />
    {showMethod || left > 0 ? <View style={styles.note}>
      {showMethod ? <AppText muted numeric variant="caption">
        {compactMethod ? '' : 'De lunes a domingo, sin contar la semana en curso. '}
        {`La mediana requiere al menos ${MIN_WEEKLY_WEIGH_INS} pesajes. El cambio compara medianas de semanas seguidas.`}
      </AppText> : null}
      {left > 0 ? <AppText muted numeric variant="caption">
        {`${weighIns(left)} del período ${left === 1 ? 'queda' : 'quedan'} fuera por caer en una semana incompleta o en curso.`}
      </AppText> : null}
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  note: { gap: spacing.xs, paddingTop: spacing.xs },
  row: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, minHeight: brandTokens.layout.minTouch, paddingVertical: spacing.sm },
  withoutChevron: { paddingRight: appIconSize.row + spacing.sm },
  pair: { alignItems: 'center', flex: 1, flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  column: { flexShrink: 1 },
  end: { alignItems: 'flex-end' },
  stacked: { alignItems: 'flex-start', flexDirection: 'column' },
  pressed: { opacity: 0.7 },
  flipped: { transform: [{ rotate: '180deg' }] },
  records: { gap: spacing.xs, paddingBottom: spacing.sm, paddingLeft: spacing.sm, paddingRight: appIconSize.row + spacing.sm },
  record: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xs, paddingVertical: spacing.xs },
  date: { flexShrink: 1 },
});
