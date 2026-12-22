import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon, AppText, PressFeedback, brandTokens, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { triggerHaptic } from '@/platform/haptics';
import { addDays, addMonths, type DateRange } from './progress-range';

export type CalendarMark = { range: DateRange | { start: string; end: null }; tone: 'a' | 'b' };
type CalendarRecords = { dates: ReadonlySet<string>; eligible: ReadonlySet<string>; months: readonly string[] };
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const CELL = 40;

/**
 * One month, Monday first, with up to two ranges painted (A champagne, B grey). Plain RN on purpose:
 * the native date picker selects single days and cannot paint two ranges. Days after `max` are disabled.
 */
export function RangeCalendar({ month, onMonth, marks, max, onDay, fixedWeeks = false, records }: {
  month: string; onMonth: (month: string) => void; marks: CalendarMark[]; max?: string; onDay: (day: string) => void; fixedWeeks?: boolean;
  records?: CalendarRecords;
}) {
  const { colors } = useOwnlevelTheme();
  // Rows grow with Dynamic Type so day numbers never overlap vertically; the numbers keep the user's size.
  const { fontScale } = useWindowDimensions();
  const cell = (records ? brandTokens.layout.minTouch : CELL) * Math.max(1, fontScale);
  const sized = { height: cell }, round = { width: cell - 6, height: cell - 6, borderRadius: (cell - 6) / 2 };
  const first = `${month.slice(0, 7)}-01`, offset = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const days = Number(addDays(addMonths(first, 1), -1).slice(8));
  const cells = Array.from({ length: fixedWeeks ? 42 : Math.ceil((offset + days) / 7) * 7 }, (_, i) => i - offset + 1);
  const toneOf = (d: string) => {
    for (const m of marks) {
      const end = m.range.end ?? m.range.start;
      if (d >= m.range.start && d <= end) return { tone: m.tone, start: d === m.range.start, end: d === end };
    }
    return null;
  };
  const monthIndex = records?.months.indexOf(first) ?? -1;
  const previousMonth = records ? records.months[monthIndex - 1] : addMonths(first, -1);
  const nextMonth = records ? records.months[monthIndex + 1] : addMonths(first, 1);
  const canNext = !!nextMonth && (!max || nextMonth <= max);
  return <View style={styles.wrap} testID="progress-range-calendar">
    <View style={[styles.head, records && fontScale > 1.3 && styles.stackedMonth]}>
      <AppText variant="headline" accessibilityLiveRegion={records ? 'polite' : undefined}>{MONTHS[Number(first.slice(5, 7)) - 1]} {first.slice(0, 4)}</AppText>
      <View style={styles.arrows}>
        <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel="Mes anterior" accessibilityState={records ? { disabled: !previousMonth } : undefined}
          disabled={records ? !previousMonth : undefined} style={styles.arrow}
          onPress={() => { if (previousMonth) { triggerHaptic('stepperChange'); onMonth(previousMonth); } }}>
          <AppIcon name="chevronLeft" color={previousMonth ? colors.primary : colors.border} size={20} /></PressFeedback>
        <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel="Mes siguiente" accessibilityState={{ disabled: !canNext }} disabled={!canNext} style={styles.arrow}
          onPress={() => { triggerHaptic('stepperChange'); onMonth(nextMonth); }}>
          <AppIcon name="chevronRight" color={canNext ? colors.primary : colors.border} size={20} /></PressFeedback>
      </View>
    </View>
    <View style={styles.row}>{WEEKDAYS.map(d => <View key={d} style={styles.cell}><AppText muted variant="caption">{d}</AppText></View>)}</View>
    {Array.from({ length: cells.length / 7 }, (_, r) => <View key={r} testID={`range-calendar-week-${r + 1}`} style={styles.row}>{cells.slice(r * 7, r * 7 + 7).map((n, i) => {
      if (n < 1 || n > days) return <View key={i} style={[styles.cell, sized]} />;
      const day = `${first.slice(0, 8)}${String(n).padStart(2, '0')}`, mark = toneOf(day), future = !!max && day > max;
      const dateLabel = `${n} de ${MONTHS[Number(first.slice(5, 7)) - 1].toLowerCase()}`;
      if (records) {
        const recorded = records.dates.has(day);
        const eligible = !future && records.eligible.has(day);
        return <PressFeedback variant="control" radius={radius.chip} surface={mark ? 'fill' : 'default'} key={i} accessibilityRole="button" accessibilityLabel={`${dateLabel} de ${first.slice(0, 4)}, ${eligible ? 'con registro' : recorded ? 'registro no elegible' : 'sin registro'}`}
          accessibilityState={{ disabled: !eligible, selected: !!mark }} disabled={!eligible}
          onPress={() => { triggerHaptic('stepperChange'); onDay(day); }} style={[styles.cell, sized]}>
          <View style={[styles.recordDay, mark && { backgroundColor: colors.action }]}>
            <AppText numeric variant="caption" style={[styles.recordNumber, { color: mark ? colors.onAction : eligible ? colors.text : colors.textMuted }]}>{n}</AppText>
            <View style={[styles.recordMark, recorded && { borderColor: mark ? colors.onAction : colors.textMuted }, eligible && { backgroundColor: mark ? colors.onAction : colors.primary, borderColor: mark ? colors.onAction : colors.primary }]} />
          </View>
        </PressFeedback>;
      }
      const band = mark ? (mark.tone === 'a' ? colors.brandSubtle : colors.surfaceRaised) : 'transparent';
      const dot = mark && (mark.start || mark.end) ? (mark.tone === 'a' ? colors.action : colors.textMuted) : null;
      const onDot = mark?.tone === 'a' ? colors.onAction : colors.onPrimary;
      // The band rounds off where a week (or the month) breaks it, so each row reads as one piece.
      const opens = i === 0 || n === 1, closes = i === 6 || n === days, isToday = day === max;
      return <PressFeedback variant="control" radius={radius.full} key={i} accessibilityRole="button" accessibilityLabel={`${dateLabel}${isToday ? ', hoy' : ''}`}
        accessibilityState={{ disabled: future, selected: !!mark }} disabled={future} onPress={() => { triggerHaptic('stepperChange'); onDay(day); }} style={[styles.cell, sized]}>
        <View style={[styles.band, { backgroundColor: band }, opens && styles.bandOpen, closes && styles.bandClose, mark?.start && styles.bandStart, mark?.end && styles.bandEnd]} />
        <View style={[styles.dot, round, dot ? { backgroundColor: dot } : null]}>
          <AppText numeric variant="body" style={{ color: dot ? onDot : future ? colors.border : isToday ? colors.primary : colors.text, fontWeight: dot || isToday ? '700' : '500' }}>{n}</AppText>
        </View>
      </PressFeedback>;
    })}</View>)}
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 4 }, head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 6 },
  arrows: { flexDirection: 'row', gap: 8 }, row: { flexDirection: 'row' },
  arrow: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  cell: { flex: 1, height: CELL, alignItems: 'center', justifyContent: 'center' },
  // Half a point of overlap so neighbouring days never show a hairline seam.
  band: { position: 'absolute', left: -0.5, right: -0.5, top: 3, bottom: 3 },
  bandOpen: { left: 3, borderTopLeftRadius: 17, borderBottomLeftRadius: 17 }, bandClose: { right: 3, borderTopRightRadius: 17, borderBottomRightRadius: 17 },
  bandStart: { left: '50%' }, bandEnd: { right: '50%' },
  dot: { width: CELL - 6, height: CELL - 6, borderRadius: (CELL - 6) / 2, alignItems: 'center', justifyContent: 'center' },
  stackedMonth: { flexWrap: 'wrap', gap: spacing.xs },
  recordDay: { width: '90%', flex: 1, marginVertical: brandTokens.space.xxs, gap: brandTokens.space.xxs, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
  recordNumber: { maxWidth: '100%', textAlign: 'center' },
  recordMark: { width: spacing.xs, height: spacing.xs, borderRadius: radius.full, borderWidth: StyleSheet.hairlineWidth, borderColor: 'transparent' },
});
