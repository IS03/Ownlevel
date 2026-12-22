import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { useMobileApi } from '@/api';
import { isDeniedRead } from '@/api/resource';
import { isUuid, SUPPLEMENT_ICON_KEYS } from '@/api/supplements';
import { fetchSupplementHistory, historyReadKey, type HistoryDay, type SupplementHistory } from '@/api/supplements-history';
import { useCachedRead } from '@/api/use-cached-read';
import {
  AppIcon, AppText, BlockError, Button, EmptyState, Heading, LinkRow, ListGroup, ListRow, PressFeedback, radius, ScrollScreen, SectionHeader,
  SegmentedControl, Skeleton, SkeletonBlock, SkeletonRows, SkeletonSection, spacing, UnavailableState, useOwnlevelTheme,
} from '@/design-system';
import { ScrollHeaderScreen } from '@/navigation/scroll-header-screen';
import { nutritionToday } from '@/nutrition/day-format';
import { triggerHaptic } from '@/platform/haptics';
import { DayRegisterSheet, PendingWrite } from './day-section';
import { HistoryCalendar } from './history-calendar';
import {
  canGoBack, canGoForward, clampAnchor, dayFacts, dayKind, DAY_KINDS, dayRowText, dayTitle, monthLabel, monthOf, newestDate, periodLabel, periodNotes, periodRange,
  scheduleStanding, shiftMonth, standingText, summaryRows, versionText, type Month, type PeriodMonths, type ScheduleStanding, type SummaryRow,
} from './history-model';
import { formatDisplayDate, scheduleSummary, supplementIcon } from './model';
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

function Figure({ row }: { row: SummaryRow }) {
  const stacked = useWindowDimensions().fontScale > 1.3;
  return (
    <View accessible accessibilityLabel={`${row.label}: ${row.value === '—' ? 'sin dato' : row.value}${row.detail ? `. ${row.detail}` : ''}`}
      style={styles.figure} testID={`supplement-summary-${row.key}`}>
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

/** The schedule as it stands today: in force, still to come, ended or archived, each said as what it is, with its dates. */
function Schedule({ standing, today, fallback }: { standing: ScheduleStanding | null; today: string; fallback: string }) {
  if (!standing) return <SectionHeader subtitle={fallback} title="Pauta" />;
  const { title, lines } = standingText(standing, today);
  const version = standing.kind === 'current' || standing.kind === 'upcoming' ? standing.version : standing.last;
  const next = standing.kind === 'current' ? standing.next : null;
  return (
    <>
      <SectionHeader subtitle={version && standing.kind !== 'none' ? scheduleSummary(version) : undefined} title={title} />
      {lines.map(line => <AppText key={line} muted numeric variant="footnote" testID="supplement-history-standing">{line}</AppText>)}
      {version ? <AppText muted numeric variant="footnote">{versionText(version)}</AppText> : null}
      {next ? (
        <View style={styles.next} testID="supplement-history-next-version">
          <AppText numeric variant="subheadline">{`Próxima pauta, desde el ${formatDisplayDate(next.effectiveFrom)}`}</AppText>
          <AppText muted numeric variant="footnote">{versionText(next)}</AppText>
        </View>
      ) : null}
    </>
  );
}

function Dates({ days, onOpen }: { days: readonly HistoryDay[]; onOpen: (date: string) => void }) {
  const [shown, setShown] = useState(DATES_PAGE);
  const recorded = days.filter(day => day.events > 0).reverse();
  return (
    <View style={styles.section} testID="supplement-history-dates">
      <SectionHeader subtitle={recorded.length > 0 ? 'Cada toma, con su hora, se ve al abrir la fecha.' : undefined} title="Historial por fecha" />
      {recorded.length === 0 ? <AppText muted variant="subheadline">No hay fechas con registros en este período.</AppText> : (
        <ListGroup>
          {recorded.slice(0, shown).map(day => (
            <ListRow key={day.date} onPress={() => onOpen(day.date)} subtitle={dayRowText(day)} testID={`supplement-history-date-${day.date}`} title={dayTitle(day.date)}
              accessibilityLabel={`${dayTitle(day.date)}. ${dayRowText(day)}`} />
          ))}
        </ListGroup>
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
  const { colors } = useOwnlevelTheme();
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
    <ScrollHeaderScreen title="Suplemento" fallback={base as never}>
    <ScrollScreen contentContainerStyle={styles.screen} testID="supplement-history">
      {identity ? (
        <View style={styles.identity}>
          <AppIcon color={colors.textMuted} name={supplementIcon(icon)} size={24} />
          <View style={styles.flex}>
            <Heading>{identity.name}</Heading>
            {archived ? <AppText muted variant="subheadline">Archivado. Su historial sigue acá.</AppText> : null}
          </View>
        </View>
      ) : null}
      <PendingWrite controller={controller} state={state} />
      <View style={styles.section}>
        <Schedule fallback={state.load === 'error' ? 'No pudimos cargar la pauta actual.' : 'Cargando…'} standing={standing} today={today} />
        <LinkRow label="Configuración" onPress={manage} testID="supplement-history-manage" />
      </View>
      <View style={styles.section}>
        <SegmentedControl accessibilityLabel="Período" onChange={value => { setMonths(Number(value) as PeriodMonths); setSelected(null); }} options={PERIODS} value={String(months) as '1' | '3' | '12'} />
        <Stepper label={periodLabel(anchor, months)} previous={canGoBack(anchor, months) ? () => move(-1) : null} next={canGoForward(anchor, today) ? () => move(1) : null} />
      </View>
      {history ? (
        <>
          {read.state.status !== 'ready' ? <BlockError message="No pudimos actualizar. Mostramos lo último que cargamos." onRetry={() => void read.refresh()} /> : null}
          <View style={styles.section} testID="supplement-history-summary">
            <SectionHeader subtitle="Cuenta solo lo que registraste. Lo que no anotaste queda sin dato." title="Resumen" />
            <View>{summaryRows(history.metrics).map(row => <Figure key={row.key} row={row} />)}</View>
            {periodNotes(history).map(note => <AppText key={note} muted variant="footnote">{note}</AppText>)}
          </View>
          <View style={styles.section}>
            <SectionHeader title={months === 1 ? 'Calendario' : `Calendario · ${monthLabel(anchor)}`} />
            <HistoryCalendar days={history.days} month={anchor} onSelect={setSelected} selected={selected} today={today} />
            {selectedDay ? <SelectedDay day={selectedDay} history={history} onOpen={() => setOpened(selectedDay.date)} /> : null}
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
  identity: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  section: { gap: spacing.sm },
  next: { gap: 2, paddingTop: spacing.xs },
  stepper: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  stepperLabel: { flex: 1, textAlign: 'center' },
  arrow: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
  off: { opacity: 0.3 },
  figure: { gap: 2, paddingVertical: spacing.md },
  figureLine: { alignItems: 'baseline', flexDirection: 'row', gap: spacing.md },
  figureStacked: { gap: 2 },
  figureLabel: { flex: 1 },
  figureValue: { flexShrink: 1, textAlign: 'right' },
  selected: { borderTopWidth: StyleSheet.hairlineWidth, gap: spacing.xs, marginTop: spacing.sm, paddingTop: spacing.md },
});
