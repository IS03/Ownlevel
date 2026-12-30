import { useEffect, useId, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import type { DaySupplement, SupplementEvent } from '@/api/supplements-day';
import type { SupplementCatalog } from '@/api/supplements';
import { AppIcon, AppSheet, AppSheetScrollView, AppText, brandTokens, Button, InlineNotice, ListRow, PressFeedback, SegmentedControl, SheetHeader, spacing, useOwnlevelTheme, Skeleton, SkeletonText } from '@/design-system';
import { triggerHaptic } from '@/platform/haptics';
import type { DayEntry, SupplementController, SupplementState } from './controller';
import {
  additionalOptions, contextChoices, contextText, dayRows, groupByMoment, groupPlan, manualChoice, occurrenceStatus, pendingOf, showContextSelector, skipItem, summaryView,
  eventNutritionText, eventTimeText, hasLink, findEvent, undoPlan, type DayRow, type ExplicitUnit, type SummaryView,
} from './day-model';
import { ActionsBody, AdditionalBody, ConsumeBody, CorrectBody, type ConsumeTarget, type RowAction } from './day-sheets';
import { doseText, formatDisplayDate, momentLabels, supplementIcon } from './model';
import { FormCard } from './form-card';
import { WriteStatus } from './shared';
import { TakeButton, TakeSlot } from './take-button';
import { takeKey, useTakeQueue, type TakeQueue, type TakeWrite } from './take-queue';

const RING = 44;

/** Registered share of the scheduled takes. A decoration of the figures next to it; a missing share draws no arc (never an empty 0). */
export function SupplementRing({ fraction, size = RING }: { fraction: number | null; size?: number }) {
  const { colors } = useOwnlevelTheme();
  const stroke = 5, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const share = fraction === null ? 0 : Math.min(Math.max(fraction, 0), 1);
  const id = useId();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: size, width: size }} testID="supplement-ring">
      <Svg height={size} width={size}>
        <Circle cx={size / 2} cy={size / 2} fill="none" r={r} stroke={colors.surfaceRaised} strokeWidth={stroke} />
        {share > 0 ? <Circle cx={size / 2} cy={size / 2} fill="none" key={id} r={r} rotation={-90} origin={`${size / 2}, ${size / 2}`} stroke={colors.primary}
          strokeDasharray={`${share * c} ${c}`} strokeLinecap="round" strokeWidth={stroke} testID="supplement-ring-arc" /> : null}
      </Svg>
    </View>
  );
}

function summaryLabel(view: SummaryView) {
  return [view.headline, ...view.details].join('. ');
}

/** Shared summary: ring + figures. Pending/uncertain writes stay visible here, even with the sheet closed. */
export function SupplementSummary({ view, stale, onPress, testID, title }: { view: SummaryView; stale: boolean; onPress: () => void; testID: string; title: string }) {
  const { colors } = useOwnlevelTheme();
  return (
    <PressFeedback variant="row" accessibilityHint="Abre el registro de tomas" accessibilityLabel={`${title}. ${summaryLabel(view)}${stale ? '. Datos sin actualizar' : ''}`} accessibilityRole="button"
      onPress={onPress} style={styles.summary} testID={testID}>
      <SupplementRing fraction={view.fraction} />
      <View style={styles.flex}>
        <AppText numeric variant="headline">{view.headline}</AppText>
        {view.details.length > 0 ? <AppText muted numeric variant="footnote">{view.details.join(' · ')}</AppText> : null}
        {stale ? <AppText muted variant="footnote">Sin actualizar</AppText> : null}
      </View>
      <AppIcon color={colors.textMuted} name="chevronRight" size={15} />
    </PressFeedback>
  );
}

/** Inicio's place while the first reading of the day is on its way: heading and summary row. */
export function SupplementsPlace() {
  return <Skeleton label="Cargando tus suplementos" style={{ gap: spacing.sm }} testID="supplements-loading">
    <View style={styles.compactHead}><SkeletonText variant="title2" width="44%" /></View>
    <View style={styles.summary}><View style={styles.flex}><SkeletonText variant="headline" width="56%" /><SkeletonText variant="footnote" width="40%" /></View></View>
  </Skeleton>;
}

/**
 * A write that is not settled is shown wherever the supplements are, with its own recovery (the same journal, one queue). A settled
 * one that ended in a conflict or an error keeps its notice here too, with the day it refers to and a way to refresh: closing the
 * sheet or settling it from another surface never turns it into silence, and a confirmation never shows a notice.
 */
export function PendingWrite({ controller, state }: { controller: SupplementController | null; state: SupplementState }) {
  if (!controller) return null;
  if (state.write !== 'idle') return <WriteStatus controller={controller} state={state} />;
  const { notice } = state;
  if (!notice?.date) return null;
  const date = notice.date;
  return (
    <InlineNotice message={`${formatDisplayDate(date)} · ${notice.message}`} tone={notice.kind === 'error' ? 'error' : 'neutral'}>
      <View style={styles.noticeActions}>
        <Button label="Actualizar" onPress={() => void controller.loadDay(date)} testID="supplement-notice-refresh" variant="quiet" />
        <Button label="Entendido" onPress={() => controller.dismissNotice()} testID="supplement-notice-dismiss" variant="quiet" />
      </View>
    </InlineNotice>
  );
}

// ----------------------------------------------------------------------------------------------------------------

type View_ =
  | { k: 'list' }
  | { k: 'consume'; supplementId: string; slotKey: string | null; quantity: number; revision: string }
  | { k: 'correct'; supplementId: string; eventId: string; updatedAt: string }
  | { k: 'actions'; supplementId: string; slotKey: string | null }
  | { k: 'extra'; supplementId: string; eventId: string }
  | { k: 'additional' };

const dayText = (date: string, today: string | null) => `${date === today ? 'Hoy · ' : ''}${formatDisplayDate(date)}`;

/** The unit a supplement was last configured with: only a starting point for a take before its first schedule (never dose, equivalence or food). */
function suggestedUnit(catalog: SupplementCatalog | null, supplementId: string): ExplicitUnit | null {
  const versions = catalog?.supplements.find(s => s.id === supplementId)?.versions;
  const first = versions && versions.length > 0 ? [...versions].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))[0] : null;
  return first ? { unit: first.unit, customUnitLabel: first.customUnitLabel } : null;
}

/**
 * The one sheet where the day is logged: list by moment, quick actions, group, extras, context. Each step is a view inside it. The day is
 * fixed when the sheet opens: if the screen moves on to another day (midnight) this one keeps its own day, shown in the header, and never
 * sends a take to the new one from retained state.
 */
export function DayRegisterSheet({ date: surfaceDate, entry: surfaceEntry, controller, state, onClose, consume, supplementId }: {
  date: string; entry: DayEntry | undefined; controller: SupplementController | null; state: SupplementState; onClose: () => void;
  /** Opened on the step that registers one take (a linked one, which asks what happens with Nutrición). */
  consume?: { supplementId: string; slotKey: string; quantity: number; revision: string };
  /** Opened from a supplement's history: only that supplement is listed. The day itself stays whole, so Deshacer still reverts a whole operation. */
  supplementId?: string;
}) {
  const { colors } = useOwnlevelTheme();
  const origin = useId();
  // The one-tap takes have their own: a confirmation of theirs never closes a step opened meanwhile.
  const takesOrigin = useId();
  const [date] = useState(surfaceDate);
  const entry = date === surfaceDate ? surfaceEntry : state.days[date];
  useEffect(() => controller?.watchDay(date), [controller, date]);
  // Each step remembers the last confirmation it started after: a write of this sheet that settles later returns it to the list
  // (what the server answered), without any state set from an effect.
  const [step, setStep] = useState<{ view: View_; since: number }>({ view: consume ? { k: 'consume', ...consume } : { k: 'list' }, since: state.completed?.seq ?? 0 });
  // A day whose read was denied shows nothing of it, whatever is still retained.
  const day = entry?.load === 'denied' ? null : entry?.day ?? null;
  const completed = state.completed;
  const confirmedHere = completed !== null && completed.origin === origin && completed.seq > step.since;
  const view: View_ = confirmedHere ? { k: 'list' } : step.view;
  const setView = (next: View_) => setStep({ view: next, since: completed?.seq ?? 0 });
  const seen = useRef(completed?.seq ?? 0);
  useEffect(() => {
    if (!completed || completed.seq <= seen.current) return;
    seen.current = completed.seq;
    if (completed.origin === origin || completed.origin === takesOrigin) triggerHaptic('setComplete');
  }, [completed, origin, takesOrigin]);

  const takes = useTakeQueue({ controller, state, date, origin: takesOrigin });
  // Another write is open (not one of these takes): nothing starts until it settles.
  const busy = state.write !== 'idle' && !takes.running;
  const fresh = entry?.load === 'ready' && !entry.outdated && day !== null;
  // A day that has not arrived yet has no facts: it can be looked at, never written.
  const future = day !== null && date > day.today;
  const usable = fresh && !future;
  const scoped = day ? scopeDay(day, supplementId) : null;
  const rows = day ? dayRows(day) : [];
  const find = (supplementId: string, slotKey: string | null) => rows.find(r => r.supplement.id === supplementId && r.occurrence.slotKey === slotKey) ?? null;
  const dateText = dayText(date, day?.today ?? null);
  const moved = date !== surfaceDate;

  const register = (items: ReturnType<typeof groupPlan>['items']) => { if (usable && items.length > 0) void controller?.submit({ operation: 'register', date, items }, origin); };
  const back = () => setView({ k: 'list' });
  const past = day !== null && date < day.today;

  let body: React.ReactNode = null;
  if (view.k === 'consume') {
    const supplement = day?.supplements.find(s => s.id === view.supplementId);
    const row = view.slotKey === null ? null : find(view.supplementId, view.slotKey);
    const changed = !supplement || (view.slotKey === null ? supplement.scheduleRevision !== view.revision : !row || row.occurrence.revision !== view.revision);
    const target: ConsumeTarget | null = supplement ? { supplement, row, quantity: view.quantity } : null;
    body = supplement && target ? (
      <ConsumeBody changed={changed} controller={controller} date={date} dateText={dateText} onBack={back} onReview={back} origin={origin} past={past} row={row} state={state}
        suggestedUnit={supplement.version === null ? suggestedUnit(state.catalog, supplement.id) : null} supplement={supplement} target={target} />
    ) : null;
  } else if (view.k === 'correct' && day) {
    const supplement = day.supplements.find(s => s.id === view.supplementId);
    const event = findEvent(day, view.eventId);
    body = supplement && event ? (
      <CorrectBody changed={event.updatedAt !== view.updatedAt || event.voidedAt !== null} controller={controller} date={date} dateText={dateText} event={event} onBack={back} onReview={back} origin={origin} state={state} supplement={supplement} />
    ) : null;
  } else if (view.k === 'actions' && day) {
    const row = find(view.supplementId, view.slotKey);
    body = row ? (
      <ActionsBody actions={actionsFor(row, day, { setView, register, usable, date, controller, origin })} controller={controller} onBack={back} state={state}
        subtitle={`${dateText} · ${occurrenceStatus(row.occurrence)}`} title={row.supplement.name} />
    ) : null;
  } else if (view.k === 'extra' && day) {
    const supplement = day.supplements.find(s => s.id === view.supplementId);
    const event = findEvent(day, view.eventId);
    body = supplement && event && event.voidedAt === null ? (
      <ActionsBody actions={eventActions([event], supplement, day, { setView, register, usable, date, controller, origin })} controller={controller} onBack={back} state={state}
        subtitle={`${dateText} · ${doseText(event.quantity ?? 0, event.unit ?? 'serving', event.customUnitLabel)} · ${eventTimeText(event)}`} title={supplement.name} />
    ) : null;
  } else if (view.k === 'additional' && day) {
    body = <AdditionalBody dateText={dateText} onBack={back} supplements={additionalOptions(scoped ?? day, date)}
      onPick={s => setView({ k: 'consume', supplementId: s.id, slotKey: null, quantity: s.version?.slots[0]?.dose ?? 1, revision: s.scheduleRevision })} />;
  }

  // A step whose subject is gone (the day changed under it) shows the list, which holds the current truth.

  return (
    <AppSheet closeLabel="Cerrar suplementos" dismissKeyboardOnClose locked={state.write === 'pending' || takes.running} onClose={onClose} style={{ backgroundColor: colors.background, maxHeight: '92%' }} testID="supplement-day-sheet">
      {view.k === 'list' || !body ? (
        <ListBody busy={busy} controller={controller} date={date} dateText={dateText} day={scoped} scoped={supplementId !== undefined} entry={entry} future={future} fresh={fresh} moved={moved} onAdditional={() => setView({ k: 'additional' })} onClose={onClose}
          onExtra={(supplement, event) => setView({ k: 'extra', supplementId: supplement.id, eventId: event.id })}
          onMore={row => setView({ k: 'actions', supplementId: row.supplement.id, slotKey: row.occurrence.slotKey })}
          onConsume={(row, quantity) => setView({ k: 'consume', supplementId: row.supplement.id, slotKey: row.occurrence.slotKey, quantity, revision: row.occurrence.revision })}
          state={state} takes={takes} usable={usable} origin={origin} />
      ) : body}
    </AppSheet>
  );
}

/** What the list shows. Rows, extras and pickers come from here; event lookups and Deshacer plans always use the whole day. */
function scopeDay(day: NonNullable<DayEntry['day']>, supplementId: string | undefined) {
  return supplementId === undefined ? day : { ...day, supplements: day.supplements.filter(s => s.id === supplementId) };
}

type ActionContext = {
  setView: (view: View_) => void; register: (items: ReturnType<typeof groupPlan>['items']) => void; usable: boolean; date: string; controller: SupplementController | null; origin: string;
};

/** Correct and Deshacer of the events a take (or an extra take) holds: each Deshacer reverts its whole operation, with its nutritional effects. */
function eventActions(events: SupplementEvent[], supplement: DaySupplement, day: NonNullable<DayEntry['day']>, ctx: ActionContext): RowAction[] {
  const actions: RowAction[] = [];
  const unitOf = (e: SupplementEvent) => doseText(e.quantity ?? 0, e.unit ?? 'serving', e.customUnitLabel);
  for (const event of events.filter(e => e.kind === 'consume')) {
    actions.push({ key: `correct-${event.id}`, label: `Corregir ${unitOf(event)}`, subtitle: eventTimeText(event),
      onPress: () => ctx.setView({ k: 'correct', supplementId: supplement.id, eventId: event.id, updatedAt: event.updatedAt }) });
  }
  const undoable = new Map<string, SupplementEvent>();
  for (const event of events) undoable.set(event.operationId, event);
  for (const [operationId, event] of undoable) {
    const plan = undoPlan(day, operationId);
    const together = plan.events.length > 1;
    actions.push({ key: `undo-${operationId}`, label: event.kind === 'consume' ? 'Deshacer este registro' : 'Deshacer', disabled: !ctx.usable || plan.events.length === 0 || plan.mealChanged,
      subtitle: plan.mealChanged ? 'La comida que creó cambió en Nutrición: no se puede deshacer desde acá.'
        : together ? `Deshace las ${plan.events.length} tomas que registraste juntas.` : (eventNutritionText(event.nutrition) ?? undefined),
      onPress: () => { void ctx.controller?.submit({ operation: 'undo', date: ctx.date, operationId, events: plan.events, mealIds: plan.mealIds }, ctx.origin); } });
  }
  return actions;
}

/** What can be done to one take. A take with consumption never offers «Hoy no» over it: only the remainder can be skipped. */
function actionsFor(row: DayRow, day: NonNullable<DayEntry['day']>, ctx: ActionContext): RowAction[] {
  const { occurrence, supplement } = row;
  const actions: RowAction[] = [];
  const events = occurrence.events.filter(e => e.voidedAt === null);
  const skip = skipItem(row);
  const doseOf = (q: number) => doseText(q, occurrence.unit, occurrence.customUnitLabel);
  const consume = (quantity: number) => ctx.setView({ k: 'consume', supplementId: supplement.id, slotKey: occurrence.slotKey, quantity, revision: occurrence.revision });
  if (occurrence.state === 'partial') actions.push({ key: 'complete', label: 'Completar lo que falta', subtitle: doseOf(occurrence.remaining), onPress: () => consume(occurrence.remaining) });
  if (occurrence.state === 'unregistered' || occurrence.state === 'partial') actions.push({ key: 'other', label: 'Registrar otra cantidad', onPress: () => consume(occurrence.dose) });
  if (skip) actions.push({ key: 'skip', label: skip.kind === 'skip_slot' ? 'Hoy no' : 'Omitir el resto', subtitle: skip.kind === 'skip_slot' ? 'Queda como omitida, no como pendiente.' : 'Lo que ya tomaste queda registrado.', disabled: !ctx.usable, onPress: () => ctx.register([skip]) });
  return [...actions, ...eventActions(events, supplement, day, ctx)];
}

function ListBody({ busy, controller, date, dateText, day, scoped, entry, future, fresh, moved, onAdditional, onClose, onExtra, onMore, onConsume, state, takes, usable, origin }: {
  busy: boolean; controller: SupplementController | null; date: string; dateText: string; day: NonNullable<DayEntry['day']> | null; scoped: boolean; entry: DayEntry | undefined; future: boolean; fresh: boolean; moved: boolean;
  onAdditional: () => void; onClose: () => void; onExtra: (supplement: DaySupplement, event: SupplementEvent) => void;
  onMore: (row: DayRow) => void; onConsume: (row: DayRow, quantity: number) => void; takes: TakeQueue;
  state: SupplementState; usable: boolean; origin: string;
}) {
  // The day's summary counts every supplement: it is not shown as if it were about the one this sheet is scoped to.
  const view = day && !scoped ? summaryView(day.summary) : null;
  const only = scoped ? day?.supplements[0] ?? null : null;
  const rows = day ? dayRows(day) : [];
  const moments = groupByMoment(rows);
  const insets = useSafeAreaInsets();
  const large = useWindowDimensions().fontScale > 1.3;
  const canAdd = day ? additionalOptions(day, date).length > 0 : false;
  return (
    <View style={styles.list}>
      <View style={styles.listHeader}><SheetHeader closeLabel="Cerrar suplementos" inset={false} onClose={onClose} subtitle={view ? `${dateText} · ${view.headline}` : dateText} title={only?.name ?? 'Suplementos'} /></View>
      <AppSheetScrollView contentContainerStyle={[styles.listContent, { paddingBottom: spacing.xl + insets.bottom }]} showsVerticalScrollIndicator={false} style={styles.listScroll} testID="supplement-day-scroll">
      {/* What went wrong with a take is said on that take; here only what no take of the list can say. */}
      {controller && !takes.tells(rows) ? <WriteStatus controller={controller} state={state} /> : null}
      {moved ? <AppText muted variant="footnote">La pantalla ya cambió de día. Esta hoja sigue en el {dateText}: cerrala para ver el día nuevo.</AppText> : null}
      {!day ? (
        entry?.load === 'loading' || !entry ? <AppText muted variant="subheadline">Cargando tus tomas…</AppText> : (
          <InlineNotice message={entry.load === 'denied' ? 'Necesitás iniciar sesión de nuevo para ver tus tomas.' : 'No pudimos cargar tus tomas. Lo que registraste sigue guardado.'} tone={entry.load === 'denied' ? 'neutral' : 'error'}>
            <Button label="Reintentar" onPress={() => void controller?.loadDay(date)} testID="supplement-day-retry" variant="quiet" />
          </InlineNotice>
        )
      ) : (
        <>
          {future ? <AppText muted variant="subheadline">Este día todavía no llegó: no se pueden registrar tomas.</AppText> : null}
          {!fresh ? (
            <InlineNotice message="No pudimos actualizar tus tomas, así que por ahora no registramos nada nuevo.">
              <Button label="Reintentar" onPress={() => void controller?.loadDay(date)} testID="supplement-day-retry" variant="quiet" />
            </InlineNotice>
          ) : null}
          {showContextSelector(day) ? (
            <View style={{ gap: spacing.sm }}>
              <AppText variant="subheadline">{`Tu día · ${contextText(day.context)}`}</AppText>
              <SegmentedControl accessibilityLabel="Tipo de día" disabled={busy || !usable}
                onChange={value => { const next = value === 'training' || value === 'rest' ? value : null; void controller?.submit({ operation: 'context', date, context: next, expectedUpdatedAt: day.context.manual?.updatedAt ?? null }, origin); }}
                options={contextChoices(day)} value={manualChoice(day)} />
            </View>
          ) : day.context.value !== null ? <AppText muted variant="footnote">{contextText(day.context)}</AppText> : null}
          {moments.length === 0 ? <AppText muted variant="subheadline">{scoped && !only ? 'Ese día no tiene tomas ni pauta de este suplemento.' : 'No tenés tomas previstas para este día.'}</AppText> : null}
          {moments.map(group => {
            // Takes on their way are no longer pending; a group on its way keeps its button, with the spinner.
            const sending = takes.sendingGroup === group.moment;
            const waiting = sending ? group.rows : group.rows.filter(row => takes.of(row)?.status !== 'sending' && takes.of(row)?.status !== 'queued');
            const plan = groupPlan(waiting);
            return (
              <View key={group.moment} style={{ gap: spacing.sm }}>
                <View style={[large ? styles.momentLarge : styles.momentHeader, group.rows.length > 1 && styles.momentAction]}>
                  <AppText accessibilityRole="header" style={!large && styles.flex} variant="headline">{momentLabels[group.moment]}</AppText>
                  {plan.total >= 2 ? (
                    <TakeButton busy={sending} disabled={busy || !usable} label={plan.remaining > 0 ? `Registrar ${plan.items.length} de ${plan.total} pendientes` : `Registrar ${plan.items.length} pendientes`} numeric
                      onPress={() => takes.group(group.moment, waiting)} testID={`supplement-group-${group.moment}`} />
                  ) : null}
                </View>
                {plan.remaining > 0 ? <AppText muted numeric variant="footnote">{`Se registran ${plan.items.length} juntas; las otras ${plan.remaining} quedan pendientes para un segundo registro.`}</AppText> : null}
                {plan.total >= 2 && pendingOf(waiting).some(hasLink) ? <AppText muted variant="footnote">En grupo se registra solo el suplemento: no suma comidas ni macros.</AppText> : null}
                <FormCard>
                  {group.rows.map(row => <OccurrenceRow disabled={busy || !usable} key={takeKey(row)} onConsume={onConsume} onMore={onMore} onRecover={takes.recover} onTake={takes.take} row={row} write={takes.of(row)} />)}
                </FormCard>
              </View>
            );
          })}
          <AdditionalRows day={day} onPress={onExtra} />
          {canAdd ? <Button disabled={busy || !usable} icon="plus" label="Registrar otra toma" onPress={onAdditional} testID="supplement-additional" variant="quiet" /> : null}
        </>
      )}
      </AppSheetScrollView>
    </View>
  );
}

/** The takes outside the schedule: each one can be corrected or undone, like any other. */
function AdditionalRows({ day, onPress }: { day: NonNullable<DayEntry['day']>; onPress: (supplement: DaySupplement, event: SupplementEvent) => void }) {
  const extras = day.supplements.flatMap(s => s.additional.filter(e => e.voidedAt === null).map(e => ({ supplement: s, event: e })));
  if (extras.length === 0) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText accessibilityRole="header" variant="headline">Otras tomas</AppText>
      <FormCard>
        {extras.map(({ supplement, event }) => (
          <ListRow key={event.id} accessibilityHint="Corregir o deshacer esta toma" icon={supplementIcon(supplement.iconKey)} onPress={() => onPress(supplement, event)} testID={`supplement-extra-${event.id}`}
            subtitle={[eventTimeText(event), eventNutritionText(event.nutrition)].filter(Boolean).join(' · ')}
            title={`${supplement.name} · ${doseText(event.quantity ?? 0, event.unit ?? 'serving', event.customUnitLabel)}`} />
        ))}
      </FormCard>
    </View>
  );
}

/**
 * One take: what it is, where it stands (text + symbol, never color alone) and its action. The button that was pressed carries the
 * whole registration: spinner, then the check in the same place. What could not be confirmed is said here, on the take itself.
 */
function OccurrenceRow({ row, disabled, write, onTake, onConsume, onMore, onRecover }: {
  row: DayRow; disabled: boolean; write: TakeWrite | null; onTake: (row: DayRow) => void; onConsume: (row: DayRow, quantity: number) => void; onMore: (row: DayRow) => void; onRecover: () => void;
}) {
  const { colors } = useOwnlevelTheme();
  const large = useWindowDimensions().fontScale > 1.3;
  const { occurrence, supplement } = row;
  const linked = hasLink(row);
  const partial = occurrence.state === 'partial';
  const open = occurrence.state === 'unregistered' || partial;
  const status = occurrenceStatus(occurrence);
  const settled = occurrence.state === 'registered' || occurrence.state === 'partial_remainder_skipped';
  const action = partial ? 'Completar' : 'Registrar';
  const working = write?.status === 'sending' || write?.status === 'queued';
  const message = write?.status === 'uncertain' ? 'No sabemos si se guardó. Comprobar no lo duplica.' : write?.status === 'failed' ? write.message : null;
  return (
    <View testID={`supplement-row-${supplement.id}-${occurrence.slotKey}`}>
      <View style={large ? styles.occurrenceLarge : styles.occurrence}>
        <PressFeedback variant="row" accessibilityHint="Más opciones de esta toma" accessibilityLabel={`${supplement.name}. ${status}`} accessibilityRole="button" onPress={() => onMore(row)} style={[styles.occurrenceMain, !large && styles.flex]} testID={`supplement-more-${supplement.id}-${occurrence.slotKey}`}>
          <AppIcon color={colors.textMuted} name={supplementIcon(supplement.iconKey)} size={20} />
          <View style={styles.flex}>
            <AppText variant="body">{supplement.name}</AppText>
            <AppText muted numeric variant="footnote">{status}</AppText>
          </View>
        </PressFeedback>
        {settled || (open && occurrence.eligible) ? (
          <TakeSlot done={settled} label="Registrar">
            {write?.status === 'uncertain' ? <TakeButton accessibilityLabel={`Comprobar ${supplement.name}`} label="Comprobar" onPress={onRecover} testID="supplement-recover" /> : (
              <TakeButton accessibilityLabel={working ? `Registrando ${supplement.name}` : `${action} ${supplement.name}${linked ? ', eligiendo qué pasa con Nutrición' : ''}`} busy={working}
                disabled={disabled} label={action} onPress={() => (linked ? onConsume(row, partial ? occurrence.remaining : occurrence.dose) : onTake(row))}
                testID={`supplement-quick-${supplement.id}-${occurrence.slotKey}`} />
            )}
          </TakeSlot>
        ) : null}
      </View>
      {message ? <AppText accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.message} variant="footnote">{message}</AppText> : null}
    </View>
  );
}

export type { DaySupplement };

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  noticeActions: { flexDirection: 'row', gap: spacing.sm },
  momentHeader: { alignItems: 'center', flexDirection: 'row', gap: spacing.md },
  momentLarge: { alignItems: 'flex-start', gap: spacing.sm },
  momentAction: { minHeight: brandTokens.layout.chipHeight },
  occurrence: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, minHeight: 60 },
  occurrenceLarge: { alignItems: 'flex-start', gap: spacing.xs, paddingBottom: spacing.md },
  message: { paddingBottom: spacing.md, paddingLeft: 20 + spacing.md },
  occurrenceMain: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, minHeight: 56, minWidth: 0, paddingVertical: spacing.sm },
  list: { flexShrink: 1 },
  listHeader: { padding: spacing.lg, paddingBottom: spacing.sm },
  listScroll: { flexGrow: 0, flexShrink: 1 },
  listContent: { gap: spacing.xl, padding: spacing.lg, paddingTop: spacing.sm },
  compactHead: { justifyContent: 'center', minHeight: 44 },
  summary: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, minHeight: 56 },
});
