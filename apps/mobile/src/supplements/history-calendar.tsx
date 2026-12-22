import { memo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { AppText, ListGroup, ListRow, PressFeedback, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { weekdayLabels } from './model';
import { calendarWeeks, cellLabel, dayTitle, DAY_KINDS, type CalendarCell, type DayKind, type Month } from './history-model';
import type { HistoryDay } from '@/api/supplements-history';

type Props = { month: Month; today: string; days: readonly HistoryDay[]; selected: string | null; onSelect: (date: string) => void };

const Cell = memo(function Cell({ cell, today, selected, onSelect }: { cell: CalendarCell; today: string; selected: boolean; onSelect: (date: string) => void }) {
  const { colors } = useOwnlevelTheme();
  // Neither a day that has not arrived nor one that was not read has facts to open.
  const closed = cell.kind === 'future' || cell.kind === 'unread';
  const faded = closed || cell.kind === 'outside';
  return (
    <PressFeedback variant="control" radius={radius.chip} accessibilityLabel={cellLabel(cell, today)} accessibilityRole="button" accessibilityState={{ disabled: closed, selected }} disabled={closed}
      onPress={() => onSelect(cell.date)} testID={`supplement-day-${cell.date}`}
      style={[styles.cell, selected && { backgroundColor: colors.surfaceRaised }, cell.date === today && { borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }]}>
      <AppText muted={faded} numeric variant="footnote">{String(cell.number)}</AppText>
      <AppText muted={cell.kind !== 'complete'} style={cell.kind === 'complete' ? { color: colors.primary } : undefined} variant="subheadline">
        {DAY_KINDS[cell.kind].symbol}{cell.extra ? '+' : ''}
      </AppText>
    </PressFeedback>
  );
});

/**
 * One month of a supplement's history. Each state is a symbol with its name in the legend and in the cell's accessibility label, never a
 * color alone. With large text the grid would squeeze the figures, so the same days become rows.
 */
export function HistoryCalendar({ month, today, days, selected, onSelect }: Props) {
  const large = useWindowDimensions().fontScale > 1.3;
  const weeks = calendarWeeks(month, today, days);
  const cells = weeks.flat().filter((cell): cell is CalendarCell => cell !== null);
  if (large) {
    return (
      <View testID="supplement-calendar-list">
        <ListGroup>
          {cells.filter(cell => cell.kind !== 'future').map(cell => (
            <ListRow key={cell.date} accessibilityLabel={cellLabel(cell, today)} chevron={false} onPress={cell.kind === 'unread' ? undefined : () => onSelect(cell.date)} testID={`supplement-day-${cell.date}`}
              subtitle={`${DAY_KINDS[cell.kind].label}${cell.extra ? ' · además, consumo fuera de la pauta' : ''}${cell.date === selected ? ' · elegida' : ''}`} title={dayTitle(cell.date)} />
          ))}
        </ListGroup>
      </View>
    );
  }
  const present = [...new Set(cells.map(cell => cell.kind))].filter(kind => kind !== 'future' && DAY_KINDS[kind].symbol.trim() !== '');
  const order = Object.keys(DAY_KINDS) as DayKind[];
  return (
    <View style={styles.wrap} testID="supplement-calendar">
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.week}>
        {weekdayLabels.map(label => <AppText key={label} muted style={styles.head} variant="caption">{label}</AppText>)}
      </View>
      {weeks.map((week, index) => (
        <View key={index} style={styles.week}>
          {week.map((cell, column) => cell
            ? <Cell key={cell.date} cell={cell} onSelect={onSelect} selected={cell.date === selected} today={today} />
            : <View key={`pad-${column}`} style={styles.pad} />)}
        </View>
      ))}
      {present.length > 0 ? (
        <View style={styles.legend} testID="supplement-calendar-legend">
          {order.filter(kind => present.includes(kind)).map(kind => (
            <AppText key={kind} muted variant="caption">{`${DAY_KINDS[kind].symbol}  ${DAY_KINDS[kind].label}`}</AppText>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  week: { flexDirection: 'row', gap: spacing.xs },
  head: { flex: 1, textAlign: 'center' },
  pad: { flex: 1 },
  cell: { alignItems: 'center', borderRadius: radius.chip, flex: 1, justifyContent: 'center', minHeight: 48, minWidth: 0, paddingVertical: spacing.xs },
  legend: { columnGap: spacing.lg, flexDirection: 'row', flexWrap: 'wrap', paddingTop: spacing.sm, rowGap: spacing.xs },
});
