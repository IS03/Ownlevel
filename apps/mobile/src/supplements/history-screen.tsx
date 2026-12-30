import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { useMobileApi } from '@/api';
import { isDeniedRead } from '@/api/resource';
import { isUuid, SUPPLEMENT_ICON_KEYS } from '@/api/supplements';
import { fetchSupplementHistory, historyReadKey, type HistoryDay, type SupplementHistory } from '@/api/supplements-history';
import { useCachedRead } from '@/api/use-cached-read';
import {
  AppIcon, appIconSize, AppText, BlockError, Button, EmptyState, LinkRow, PressFeedback, radius, ScrollScreen, SectionHeader,
  SegmentedControl, Skeleton, SkeletonBlock, SkeletonRows, SkeletonSection, spacing, UnavailableState, useOwnlevelTheme,
} from '@/design-system';
import { ScrollHeaderScreen } from '@/navigation/scroll-header-screen';
import { nutritionToday } from '@/nutrition/day-format';
import { triggerHaptic } from '@/platform/haptics';
import { DayMark } from './day-mark';
import { DayRegisterSheet, PendingWrite } from './day-section';
import { FormCard } from './form-card';
import { HistoryCalendar } from './history-calendar';
import {
  canGoBack, canGoForward, clampAnchor, dayFacts, dayKind, DAY_KINDS, dayRowParts, dayRowText, dayTitle, highlights, monthLabel, monthOf, newestDate, periodLabel, periodNotes, periodRange,
  scheduleStanding, shiftMonth, standingText, summaryRows, versionText, type Month, type PeriodMonths, type ScheduleStanding, type SummaryRow,
} from './history-model';
import { doseText, formatDisplayDate, momentLabels, scheduleSummary, supplementIcon } from './model';
import { useSupplements } from './provider';
import { useSupplementSurface } from './use-day';

const base = '/nutrition/supplements';
const PERIODS = [{ value: '1', label: 'Mes' }, { value: '3', label: '3 meses' }, { value: '12', label: '12 meses' }] as const;
const DATES_PAGE = 30;

/** The day itself, read only while it is open: the same sheet, controller and durable intent as Inicio and Nutrición (F1.2b). */
function DaySheet({ date, supplementId, onClose }: { date: string; supplementId: string; onClose: () => void }) {
  const surface = useSupplementSurface(date);
  return <DayRegisterSheet controller={surface.controller} date={date} entry={surface.entry} onClose={onClose} state={surface.state} supplementId={supplementId} />;
}

function Stepper({ label, previous, next }: { label: string; previous: (() => void) | null; next: (() => void) | null }) {
  const { colors } = useOwnlevelTheme();
  const arrow = (name: 'chevronLeft' | 'chevronRight', text: string, onPress: (() => void) | null, testID: string) => (
    <PressFeedback variant="control" radius={radius.full} accessibilityLabel={text} accessibilityRole="button" accessibilityState={{ disabled: !onPress }} disabled={!onPress}
      onPress={() => { triggerHaptic('stepperChange'); onPress?.(); }} style={[styles.arrow, !onPress && styles.off]} testID={testID}>
      <AppIcon color={colors.textMuted} name={name} size={20} />
    </PressFeedback>
  );
  return (
    <View style={styles.stepper}>
      {arrow('chevronLeft', 'Mes anterior', previous, 'supplement-history-previous')}
      <AppText accessibilityLiveRegion="polite" accessibilityRole="header" numeric style={styles.stepperLabel} testID="supplement-history-period" variant="headline">{label}</AppText>
      {arrow('chevronRight', 'Mes siguiente', next, 'supplement-history-next')}
    </View>
  );
}

/** The period at a glance: what was recorded first, then takes, days and constancy, each with its own denominator. */
function Summary({ history }: { history: SupplementHistory }) {
  const { colors } = useOwnlevelTheme();
  const stacked = useWindowDimensions().fontScale > 1.3;
  const [open, setOpen] = useState(false);
  const rows = summaryRows(history.metrics);
  const quantities = rows.filter(row => row.key.startsWith('quantity'));
  // The coverages, and what a figure above leaves unsaid. «Tomas» names the ones that are not whole.
  const details = rows.filter(row => !quantities.includes(row) && row.key !== 'constancy' && row.detail !== null);
  const notes = periodNotes(history);
  return (
    <View style={styles.section} testID="supplement-history-summary">
      <SectionHeader subtitle="Solo lo que anotaste. Lo demás queda sin dato." title="Resumen" />
      <FormCard plain>
        {quantities.map(row => (
          <View key={row.key} accessible accessibilityLabel={spoken(row)} testID={`supplement-summary-${row.key}`}>
            <AppText muted variant="footnote">{row.label}</AppText>
            <AppText numeric variant="title1">{row.value}</AppText>
            {row.detail ? <AppText muted numeric variant="footnote">{row.detail}</AppText> : null}
          </View>
        ))}
        <View style={[styles.highlights, stacked && styles.highlightsStacked, { borderColor: colors.border }]}>
          {highlights(history.metrics).map(item => (
            <View key={item.key} accessible accessibilityLabel={`${item.label}: ${item.value === '—' ? 'sin dato' : item.value}${item.of ? `, ${item.of}` : ''}`} style={!stacked && styles.highlight} testID={`supplement-summary-${item.key}`}>
              <AppText numeric variant="title2">{item.value}</AppText>
              <AppText variant="footnote">{item.label}</AppText>
              {item.of ? <AppText muted numeric variant="caption">{item.of}</AppText> : null}
            </View>
          ))}
        </View>
        {/* They change how the figures above are read, so they are never behind the disclosure. */}
        {notes.map(note => <AppText key={note} muted variant="footnote">{note}</AppText>)}
      </FormCard>
      <FormCard>
        <LinkRow expanded={open} kind="disclosure" label="Detalles del registro" onPress={() => setOpen(!open)} testID="supplement-history-details" />
        {open ? details.map(row => <Figure key={row.key} row={row} />) : null}
      </FormCard>
    </View>
  );
}
const spoken = (row: SummaryRow) => `${row.label}: ${row.value === '—' ? 'sin dato' : row.value}${row.detail ? `. ${row.detail}` : ''}`;

function Figure({ row }: { row: SummaryRow }) {
  const stacked = useWindowDimensions().fontScale > 1.3;
  return (
    <View accessible accessibilityLabel={spoken(row)} style={styles.figure} testID={`supplement-detail-${row.key}`}>
      <View style={stacked ? styles.figureStacked : styles.figureLine}>
        <AppText style={stacked ? undefined : styles.figureLabel} variant="subheadline">{row.label}</AppText>
        <AppText numeric style={stacked ? undefined : styles.figureValue} variant="headline">{row.value}</AppText>
      </View>
      {row.detail ? <AppText muted numeric variant="footnote">{row.detail}</AppText> : null}
    </View>
  );
}

function SelectedDay({ day, history, onOpen }: { day: HistoryDay; history: SupplementHistory; onOpen: () => void }) {
  const { colors } = useOwnlevelTheme();
  const version = history.versions.find(v => v.id === day.versionId) ?? null;
  return (
    <View style={[styles.selected, { borderColor: colors.border }]} testID="supplement-history-selected">
      <AppText accessibilityRole="header" variant="headline">{dayTitle(day.date)}</AppText>
      <AppText muted variant="subheadline">{DAY_KINDS[dayKind(day)].label}</AppText>
      {dayFacts(day).map(line => <AppText key={line} numeric variant="subheadline">{line}</AppText>)}
      <AppText muted numeric variant="footnote" testID="supplement-history-version">{day.versionId === null ? versionText(null) : version ? `Pauta de ese día: ${versionText(version)}` : 'No pudimos leer la pauta de ese día.'}</AppText>
      <LinkRow label={day.events > 0 ? 'Ver y corregir las tomas' : 'Abrir el día'} onPress={onOpen} testID="supplement-history-open-day" />
    </View>
  );
}

/** The schedule as it stands today: in force, still to come, ended or archived, each said as what it is. Each take once, its dates last. */
function Schedule({ standing, today, fallback }: { standing: ScheduleStanding | null; today: string; fallback: string }) {
  const stacked = useWindowDimensions().fontScale > 1.3;
  if (!standing) return <SectionHeader subtitle={fallback} title="Pauta" />;
  const { title, lines } = standingText(standing, today);
  const version = standing.kind === 'current' || standing.kind === 'upcoming' ? standing.version : standing.last;
  const next = standing.kind === 'current' ? standing.next : null;
  return (
    <View style={styles.section}>
      <SectionHeader title={title} />
      <FormCard plain testID="supplement-history-schedule">
        {version ? <AppText numeric variant="headline">{scheduleSummary(version)}</AppText> : null}
        {version && version.slots.length > 0 ? (
          <View style={styles.takes}>
            {[...version.slots].sort((a, b) => a.position - b.position).map(slot => (
              <View key={slot.slotKey} accessible style={stacked ? styles.figureStacked : styles.take}>
                <AppText muted numeric style={!stacked && styles.flex} variant="subheadline">{[momentLabels[slot.moment], slot.localTime].filter(Boolean).join(' · ')}</AppText>
                <AppText numeric style={!stacked && styles.figureValue} variant="subheadline">{doseText(slot.dose, version.unit, version.customUnitLabel)}</AppText>
              </View>
            ))}
          </View>
        ) : null}
        {lines.map(line => <AppText key={line} muted numeric variant="footnote" testID="supplement-history-standing">{line}</AppText>)}
        {next ? (
          <View style={styles.next} testID="supplement-history-next-version">
            <AppText numeric variant="subheadline">{`Próxima pauta, desde el ${formatDisplayDate(next.effectiveFrom)}`}</AppText>
            <AppText muted numeric variant="footnote">{versionText(next)}</AppText>
          </View>
        ) : null}
      </FormCard>
    </View>
  );
}

/** One date with something recorded: the same mark as the calendar, its state and what was taken. */
function DateRow({ day, onPress }: { day: HistoryDay; onPress: () => void }) {
  const { colors } = useOwnlevelTheme();
  const stacked = useWindowDimensions().fontScale > 1.3;
  const { state, amounts } = dayRowParts(day);
  return (
    <PressFeedback accessibilityLabel={`${dayTitle(day.date)}. ${dayRowText(day)}`} accessibilityRole="button" onPress={onPress} style={styles.date} testID={`supplement-history-date-${day.date}`} variant="row">
      <DayMark kind={dayKind(day)} />
      <View style={[styles.flex, !stacked && styles.dateBody]}>
        <View style={!stacked && styles.flex}>
          <AppText numeric variant="body">{dayTitle(day.date)}</AppText>
          <AppText muted variant="footnote">{state}</AppText>
        </View>
        {amounts.length > 0 ? <AppText numeric style={!stacked && styles.dateAmount} variant="subheadline">{amounts.join('\n')}</AppText> : null}
      </View>
      <AppIcon color={colors.textMuted} name="chevronRight" size={appIconSize.inline} />
    </PressFeedback>
  );
}

function Dates({ days, onOpen }: { days: readonly HistoryDay[]; onOpen: (date: string) => void }) {
  const [shown, setShown] = useState(DATES_PAGE);
  const recorded = days.filter(day => day.events > 0).reverse();
  return (
    <View style={styles.section} testID="supplement-history-dates">
      <SectionHeader subtitle={recorded.length > 0 ? 'Cada toma, con su hora, se ve al abrir la fecha.' : undefined} title="Historial por fecha" />
      {recorded.length === 0 ? <AppText muted variant="subheadline">No hay fechas con registros en este período.</AppText> : (
        <FormCard>{recorded.slice(0, shown).map(day => <DateRow key={day.date} day={day} onPress={() => onOpen(day.date)} />)}</FormCard>
      )}
      {recorded.length > shown ? <LinkRow kind="disclosure" label={`Ver más fechas (${recorded.length - shown})`} onPress={() => setShown(shown + DATES_PAGE)} testID="supplement-history-more" /> : null}
    </View>
  );
}

/**
 * The record of one supplement (F1.3b, #791): schedule in force, period summary, calendar and dates, over one history read for the
 * period on screen. A date's takes are read only when that date is opened; correcting and Deshacer happen in the day sheet.
 */
export function SupplementHistoryScreen() {
  const router = useRouter();
  const { client } = useMobileApi();
  const { controller, state } = useSupplements();
  const param = useLocalSearchParams<{ id?: string | string[] }>().id;
  const id = (Array.isArray(param) ? param[0] : param) ?? '';
  const [months, setMonths] = useState<PeriodMonths>(1);
  // «Hoy» is the newest date the server has confirmed for this account; the phone's clock stands in only until one arrives.
  const [confirmed, setConfirmed] = useState<{ client: typeof client; today: string } | null>(null);
  const known = confirmed?.client === client ? confirmed.today : null;
  const catalogToday = state.catalog?.today ?? null;
  const today = newestDate(known, catalogToday) ?? nutritionToday();
  const [chosen, setChosen] = useState<Month | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  // Until a month is picked, the screen follows the current one (also across midnight of the last day). A longer window moves the
  // month as far as it needs to stay inside what the contract reads.
  const anchor = clampAnchor(chosen ?? monthOf(today), months, today);
  const { from, to } = periodRange(anchor, months);
  const window_ = `${from}|${to}`;
  const load = useCallback((c: NonNullable<typeof client>, signal: AbortSignal) => {
    const [first, last] = window_.split('|');
    return fetchSupplementHistory(c, id, { from: first, to: last }, signal);
  }, [id, window_]);
  const read = useCachedRead(client, 'supplements', historyReadKey(id, { from, to }), load);
  const answeredToday = read.data?.today ?? null;
  const newestToday = newestDate(known, catalogToday, answeredToday);
  if (newestToday && newestToday !== known) setConfirmed({ client, today: newestToday });
  useFocusEffect(useCallback(() => { void controller?.refresh(); }, [controller]));
  const close = () => setOpened(null);

  const catalogued = state.catalog?.supplements.find(s => s.id === id) ?? null;
  // A deleted supplement answers 404; what was read before is not shown as if it still existed. A denied session shows nothing protected.
  const gone = !isUuid(id) || (read.state.status === 'unavailable' && read.state.result.meta.httpStatus === 404)
    || (state.load === 'ready' && state.catalog !== null && !catalogued);
  const denied = isDeniedRead(read.state) || state.load === 'denied';
  const history = gone || denied ? undefined : read.data;
  // An open day does not outlive the authorization, nor come back on its own with it.
  if (denied && opened) setOpened(null);
  const identity = catalogued ?? history?.supplement ?? null;
  // The history contract carries the icon as free text: one this build does not know falls back to the generic glyph.
  const icon = SUPPLEMENT_ICON_KEYS.find(key => key === identity?.iconKey) ?? 'generic';
  const archived = Boolean(identity?.archivedAt);
  const standing = catalogued ? scheduleStanding(catalogued, today) : null;
  const move = (by: number) => { setChosen(shiftMonth(anchor, by)); setSelected(null); };
  const selectedDay = history?.days.find(day => day.date === selected) ?? null;
  const manage = () => router.push({ pathname: `${base}/[id]/manage`, params: { id } } as never);

  if (gone) {
    return (
      <ScrollHeaderScreen title="Suplemento" fallback={base as never}>
      <ScrollScreen contentContainerStyle={styles.screen} testID="supplement-history">
        <EmptyState title="Este suplemento ya no está" description="Se eliminó o cambió, así que no tiene ficha para mostrar."
          action={<LinkRow label="Volver a la lista" onPress={() => router.dismissTo(base as never)} />} />
      </ScrollScreen>
      </ScrollHeaderScreen>
    );
  }
  if (denied) {
    return (
      <ScrollHeaderScreen title="Suplemento" fallback={base as never}>
      <ScrollScreen contentContainerStyle={styles.screen} testID="supplement-history">
        <PendingWrite controller={controller} state={state} />
        <UnavailableState title="Necesitás iniciar sesión de nuevo" description="No mostramos tu historial hasta revalidar la sesión."
          action={<Button label="Reintentar" onPress={() => { void controller?.load(); void read.refresh(); }} />} />
      </ScrollScreen>
      </ScrollHeaderScreen>
    );
  }
  return (
    <ScrollHeaderScreen title={identity?.name ?? 'Suplemento'} icon={identity ? supplementIcon(icon) : undefined} fallback={base as never}
      action={{ icon: 'settings', label: 'Configuración', onPress: manage, testID: 'supplement-history-manage' }}>
    <ScrollScreen contentContainerStyle={styles.screen} testID="supplement-history">
      {archived ? <AppText muted variant="subheadline">Archivado. Su historial sigue acá.</AppText> : null}
      <PendingWrite controller={controller} state={state} />
      <Schedule fallback={state.load === 'error' ? 'No pudimos cargar la pauta actual.' : 'Cargando…'} standing={standing} today={today} />
      <View style={styles.section}>
        <SegmentedControl accessibilityLabel="Período" onChange={value => { setMonths(Number(value) as PeriodMonths); setSelected(null); }} options={PERIODS} value={String(months) as '1' | '3' | '12'} />
        <Stepper label={periodLabel(anchor, months)} previous={canGoBack(anchor, months) ? () => move(-1) : null} next={canGoForward(anchor, today) ? () => move(1) : null} />
      </View>
      {history ? (
        <>
          {read.state.status !== 'ready' ? <BlockError message="No pudimos actualizar. Mostramos lo último que cargamos." onRetry={() => void read.refresh()} /> : null}
          <Summary history={history} />
          <View style={styles.section}>
            <SectionHeader title={months === 1 ? 'Calendario' : `Calendario · ${monthLabel(anchor)}`} />
            <FormCard plain>
              <HistoryCalendar days={history.days} month={anchor} onSelect={setSelected} selected={selected} today={today} />
              {selectedDay ? <SelectedDay day={selectedDay} history={history} onOpen={() => setOpened(selectedDay.date)} /> : null}
            </FormCard>
          </View>
          <Dates key={window_} days={history.days} onOpen={setOpened} />
        </>
      ) : read.state.status === 'loading' ? (
        <Skeleton label="Cargando el historial" testID="supplement-history-loading">
          <SkeletonSection><SkeletonRows count={3} /></SkeletonSection>
          <SkeletonSection titleWidth="34%"><SkeletonBlock height={200} /></SkeletonSection>
        </Skeleton>
      ) : (
        <UnavailableState title="No pudimos cargar el historial" description="Lo que registraste sigue guardado. Revisá la conexión e intentá nuevamente." action={<Button label="Reintentar" onPress={() => void read.refresh()} testID="supplement-history-retry" />} />
      )}
      {opened ? <DaySheet date={opened} onClose={close} supplementId={id} /> : null}
    </ScrollScreen>
    </ScrollHeaderScreen>
  );
}

const styles = StyleSheet.create({
  screen: { gap: spacing.xl, padding: spacing.lg },
  flex: { flex: 1, minWidth: 0 },
  section: { gap: spacing.sm },
  next: { gap: 2 },
  takes: { gap: spacing.sm },
  take: { alignItems: 'baseline', flexDirection: 'row', gap: spacing.md },
  highlights: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: spacing.md, paddingTop: spacing.lg },
  highlightsStacked: { flexDirection: 'column', gap: spacing.lg },
  highlight: { flex: 1, gap: 2, minWidth: 0 },
  date: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm },
  dateBody: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  dateAmount: { flexShrink: 1, maxWidth: '45%', textAlign: 'right' },
  stepper: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  stepperLabel: { flex: 1, textAlign: 'center' },
  arrow: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  off: { opacity: 0.3 },
  figure: { gap: 2, paddingVertical: spacing.md },
  figureLine: { alignItems: 'baseline', flexDirection: 'row', gap: spacing.md },
  figureStacked: { gap: 2 },
  figureLabel: { flex: 1 },
  figureValue: { flexShrink: 1, textAlign: 'right' },
  selected: { borderTopWidth: StyleSheet.hairlineWidth, gap: spacing.xs, paddingTop: spacing.lg },
});
