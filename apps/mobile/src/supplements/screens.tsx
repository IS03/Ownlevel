import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Alert, Switch, View } from 'react-native';

import {
  AppIcon, AppText, Button, EmptyState, Heading, InlineNotice, LinkRow, ListGroup, ListRow, ScrollScreen, SectionHeader, Separator, spacing,
  useOwnlevelTheme, type SaveButtonState,
} from '@/design-system';
import { ScrollHeaderScreen } from '@/navigation/scroll-header-screen';
import { FixedSave } from '@/navigation/fixed-save';
import type { Supplement, SupplementOperation } from '@/api/supplements';
import type { SupplementController, SupplementState } from './controller';
import { NameIconField } from './name-icon-field';
import {
  activeSupplements, addDays, archivedSupplements, currentVersion, draftBaseFor, doseText, dailyTotalText, equivalenceText, formatDisplayDate, momentLabels,
  newSupplementDraft, replacedVersions, sameSchedule, scheduleSummary, supplementIcon, unitText, upcomingVersion, validateScheduleDraft,
  validateSupplementDraft, type SupplementDraft,
} from './model';
import { useSupplements } from './provider';
import { EffectiveDateField, ScheduleForm } from './schedule-form';
import { canSave, CatalogGate, useOrigin, WriteStatus } from './shared';
import { useMobileAuth } from '@/auth';
import { useNoticePreferences } from '@/notices/notice-preferences';
import { useRestAlertPermission } from '@/training/session-rest-alert-option';

const base = '/nutrition/supplements';
const one = (v: string | string[] | undefined) => Array.isArray(v) ? v[0] : v;
const displayDate = (date: string) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00Z`));

/**
 * Runs `onDone` once, when the write THIS screen asked for (same origin, same operation and, when known, same supplement)
 * settles after the screen mounted. A confirmation caused by another screen or an older attempt never navigates.
 */
function useWhenConfirmed(state: SupplementState, origin: string, operation: SupplementOperation, onDone: (supplementId: string | null) => void, supplementId?: string) {
  const seen = useRef(state.completed?.seq ?? 0);
  const callback = useRef(onDone);
  useEffect(() => { callback.current = onDone; });
  const completed = state.completed;
  useEffect(() => {
    if (!completed || completed.seq <= seen.current) return;
    seen.current = completed.seq;
    if (completed.origin === origin && completed.operation === operation && (supplementId === undefined || completed.supplementId === supplementId)) callback.current(completed.supplementId);
  }, [completed, origin, operation, supplementId]);
}

/** Where «volver» goes when the screen was opened cold, without a stack behind it. */
const listFallback = base as never, dayFallback = '/(tabs)/nutrition' as never;

/**
 * What the save button of this screen shows. Only the write this screen sent: saving while it runs, done once the server
 * confirmed it, error when it came back refused. An unknown result keeps its own «Comprobar» and is neither.
 */
function useSaveState(state: SupplementState, origin: string, operation: SupplementOperation) {
  const [sent, setSent] = useState(false);
  const done = state.completed?.origin === origin && state.completed.operation === operation;
  const value: SaveButtonState = done ? 'done'
    : sent && state.write === 'pending' ? 'saving'
    : sent && state.write === 'idle' && state.notice?.kind === 'error' ? 'error' : 'idle';
  return { value, error: state.notice?.message, markSent: () => setSent(true) };
}

const startError = (date: string, today: string) => date === '' ? 'Elegí una fecha válida.' : date < today ? 'La pauta puede empezar hoy o más adelante.' : undefined;

// ------------------------------------------------------------------ «Mis suplementos»

/** Order being edited: the precondition (revision and ids) is frozen when the user starts, never taken from a later read. */
type Reorder = { order: string[]; all: string[]; revision: string };

export function SupplementsListScreen() {
  const { controller, state } = useSupplements();
  const router = useRouter();
  const origin = useOrigin();
  const [reorder, setReorder] = useState<Reorder | null>(null);
  const writable = canSave(state);
  useWhenConfirmed(state, origin, 'reorder', () => setReorder(null));
  const catalog = state.catalog;
  const active = catalog ? activeSupplements(catalog) : [];
  const archived = catalog ? archivedSupplements(catalog) : [];
  const changed = Boolean(reorder && catalog && catalog.orderRevision !== reorder.revision);
  const shown = reorder ? reorder.order.map(id => catalog?.supplements.find(s => s.id === id)).filter((s): s is Supplement => Boolean(s)) : active;
  const move = (index: number, delta: number) => {
    if (!reorder) return;
    const ids = [...reorder.order], target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setReorder({ ...reorder, order: ids });
  };
  return (
    <ScrollHeaderScreen title="Mis suplementos" fallback={dayFallback}>
    <ScrollScreen contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} testID="supplements-list">
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      <CatalogGate controller={controller} state={state}>
        {catalog && catalog.supplements.length === 0 ? (
          <EmptyState title="Tus suplementos" description="Agregá uno para empezar."
            action={<Button disabled={!writable} icon="plus" label="Crear suplemento" onPress={() => router.push(`${base}/new` as never)} testID="supplement-create" />} />
        ) : catalog ? (
          <>
            {changed ? (
              <InlineNotice message="La lista cambió mientras la ordenabas. Revisala antes de guardar el orden.">
                <Button label="Revisar lista actual" onPress={() => setReorder(null)} testID="supplement-review-order" variant="quiet" />
              </InlineNotice>
            ) : null}
            <View style={{ gap: spacing.sm }}>
              <SectionHeader title="Activos" />
              {shown.length === 0 ? <AppText muted variant="subheadline">No tenés suplementos activos.</AppText> : (
                <Rows>
                  {shown.map((s, index) => {
                    const version = currentVersion(s, catalog.today);
                    return (
                      <ListRow key={s.id} icon={supplementIcon(s.iconKey)} onPress={reorder ? undefined : () => router.push({ pathname: `${base}/[id]`, params: { id: s.id } } as never)}
                        chevron={!reorder} subtitle={version ? scheduleSummary(version) : undefined} title={s.name}
                        trailing={reorder ? (
                          <View style={{ flexDirection: 'row' }}>
                            <Button disabled={index === 0 || !writable} label="Subir" onPress={() => move(index, -1)} variant="quiet" accessibilityLabel={`Subir ${s.name}`} />
                            <Button disabled={index === shown.length - 1 || !writable} label="Bajar" onPress={() => move(index, 1)} variant="quiet" accessibilityLabel={`Bajar ${s.name}`} />
                          </View>
                        ) : undefined} />
                    );
                  })}
                </Rows>
              )}
              {shown.length > 1 && !reorder ? (
                <LinkRow disabled={!writable} label="Cambiar el orden"
                  onPress={() => setReorder({ order: active.map(s => s.id), all: [...catalog.supplements].sort((a, b) => a.sortOrder - b.sortOrder).map(s => s.id), revision: catalog.orderRevision })} />
              ) : null}
              {reorder ? (
                <View style={{ flexDirection: 'row', gap: spacing.md }}>
                  <Button disabled={state.write === 'pending'} label="Cancelar" onPress={() => setReorder(null)} variant="secondary" />
                  <Button disabled={!writable || changed} label="Guardar orden" loading={state.write === 'pending'} testID="supplement-save-order"
                    onPress={() => {
                      // The order lists every supplement of the frozen list (archived ones keep their place after the active ones).
                      const order = [...reorder.order, ...reorder.all.filter(id => !reorder.order.includes(id))];
                      void controller?.submit({ operation: 'reorder', order, expectedOrderRevision: reorder.revision }, origin);
                    }} />
                </View>
              ) : null}
            </View>
            {/* The add action stays with the active list it grows; archived ones are a separate group at the end. */}
            {!reorder ? <Button disabled={!writable} icon="plus" label="Crear suplemento" onPress={() => router.push(`${base}/new` as never)} testID="supplement-create" variant="secondary" /> : null}
            {archived.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <Separator />
                <SectionHeader title="Archivados" subtitle="No aparecen en tu día. Conservan su historial." />
                <Rows>
                  {archived.map(s => <ListRow key={s.id} icon={supplementIcon(s.iconKey)} onPress={() => router.push({ pathname: `${base}/[id]`, params: { id: s.id } } as never)} title={s.name} />)}
                </Rows>
              </View>
            ) : null}
          </>
        ) : null}
      </CatalogGate>
    </ScrollScreen>
    </ScrollHeaderScreen>
  );
}

/** Editorial rows: straight on the background, separated by hairlines (Nutrición uses no cards, IDENTIDAD.md § Vidrio). */
function Rows({ children }: { children: React.ReactElement[] }) {
  return <View>{children.map((row, index) => <Fragment key={row.key}>{index > 0 ? <Separator /> : null}{row}</Fragment>)}</View>;
}

// ------------------------------------------------------------------ crear

export function SupplementCreateScreen() {
  const { controller, state } = useSupplements();
  const router = useRouter();
  const origin = useOrigin();
  const today = state.catalog?.today ?? null;
  const [edited, setDraft] = useState<SupplementDraft | null>(null);
  // The initial draft is created once for the first confirmed day; a later midnight never rewrites what is being typed.
  const [initial, setInitial] = useState<SupplementDraft | null>(null);
  if (today && !initial) setInitial(newSupplementDraft(today));
  const draft = edited ?? initial;
  const [submitted, setSubmitted] = useState(false);
  const save = useSaveState(state, origin, 'create');
  useWhenConfirmed(state, origin, 'create', id => { if (id) router.replace({ pathname: `${base}/[id]`, params: { id } } as never); else router.back(); });
  const fieldsBusy = state.write !== 'idle';
  const result = draft && today ? validateSupplementDraft(draft, today) : null;
  return (
    <ScrollHeaderScreen title="Nuevo suplemento" fallback={listFallback}>
    <ScrollScreen automaticallyAdjustKeyboardInsets contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} keyboardDismissMode="interactive" testID="supplement-create-screen">
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      <CatalogGate controller={controller} state={state}>
        {draft && today ? (
          <>
            <NameIconField disabled={fieldsBusy} error={submitted ? result?.errors.name : undefined} name={draft.name} iconKey={draft.iconKey}
              onName={name => setDraft({ ...draft, name })} onIcon={iconKey => setDraft({ ...draft, iconKey })} />
            <ScheduleForm disabled={fieldsBusy} draft={draft.schedule} errors={submitted && result ? result.errors.schedule : { doses: {}, times: {} }} onChange={schedule => setDraft({ ...draft, schedule })}
              start={<EffectiveDateField disabled={fieldsBusy} error={submitted ? result?.errors.effectiveFrom : undefined} onChange={effectiveFrom => setDraft({ ...draft, effectiveFrom })} today={today} value={draft.effectiveFrom} />} />
            <FixedSave disabled={!canSave(state)} label="Guardar suplemento" state={save.value} error={save.error} testID="supplement-save"
              onPress={() => {
                setSubmitted(true);
                if (!result?.fields) return;
                save.markSent();
                void controller?.submit({ operation: 'create', ...result.fields }, origin);
              }} />
          </>
        ) : null}
      </CatalogGate>
    </ScrollScreen>
    </ScrollHeaderScreen>
  );
}

// ------------------------------------------------------------------ detalle

function useSupplementParam() {
  const { controller, state } = useSupplements();
  const id = one(useLocalSearchParams<{ id?: string | string[] }>().id);
  const supplement = state.catalog?.supplements.find(s => s.id === id) ?? null;
  return { controller, state, id, supplement };
}

export function SupplementDetailScreen() {
  const { controller, state, id, supplement } = useSupplementParam();
  const router = useRouter();
  const origin = useOrigin();
  const { colors } = useOwnlevelTheme();
  const { session } = useMobileAuth();
  const alertSettings = useNoticePreferences(session?.user.id);
  const permission = useRestAlertPermission();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  useWhenConfirmed(state, origin, 'delete', () => router.dismissTo(base as never), id);
  const writable = canSave(state);
  const catalog = state.catalog;
  const version = supplement && catalog ? currentVersion(supplement, catalog.today) : null;
  const upcoming = supplement && catalog ? upcomingVersion(supplement, catalog.today) : null;
  const archived = Boolean(supplement?.archivedAt);
  const goto = (path: string) => router.push({ pathname: `${base}/[id]${path}`, params: { id: supplement!.id } } as never);
  return (
    <ScrollHeaderScreen title="Configuración" fallback={listFallback}>
    <ScrollScreen contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} testID="supplement-detail">
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      <CatalogGate controller={controller} state={state}>
        {!supplement || !catalog ? (
          <EmptyState title="Este suplemento ya no está" description="Se eliminó o cambió. Tu lista está actualizada."
            action={<Button label="Volver a la lista" onPress={() => router.dismissTo(base as never)} variant="secondary" />} />
        ) : (
          <>
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: spacing.md }}>
              <AppIcon color={colors.textMuted} name={supplementIcon(supplement.iconKey)} size={24} />
              <View style={{ flex: 1 }}>
                <Heading>{supplement.name}</Heading>
                {archived ? <AppText muted variant="subheadline">Archivado</AppText> : null}
              </View>
            </View>
            {version ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader title={archived ? 'Última pauta' : 'Pauta actual'} subtitle={scheduleSummary(version)} />
                {version.slots.length === 0 ? <AppText muted variant="subheadline">Sin tomas fijas: lo registrás cuando lo tomás.</AppText> : (
                  <ListGroup>
                    {[...version.slots].sort((a, b) => a.position - b.position).map(slot => (
                      <ListRow key={slot.slotKey} title={doseText(slot.dose, version.unit, version.customUnitLabel)}
                        subtitle={[momentLabels[slot.moment], slot.localTime].filter(Boolean).join(' · ')} />
                    ))}
                  </ListGroup>
                )}
                {dailyTotalText(version) ? <AppText muted numeric variant="footnote">{dailyTotalText(version)}</AppText> : null}
                {version.equivalence ? <AppText muted variant="footnote">{equivalenceText(version.equivalence, version.unit, version.customUnitLabel)}</AppText> : null}
                {version.nutrition ? (
                  <AppText muted variant="footnote">{`Alimento vinculado: ${version.nutrition.food.name}, ${version.nutrition.quantityPerUnit} ${version.nutrition.food.servingUnit} por 1 ${unitText(version.unit, version.customUnitLabel, 1)}. Al registrar una toma elegís si aporta a tu día.`}</AppText>
                ) : null}
              </View>
            ) : null}
            {upcoming && upcoming.id !== version?.id ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader title="Pauta programada" subtitle={`Desde el ${displayDate(upcoming.effectiveFrom)}`} />
                <AppText muted variant="subheadline">{scheduleSummary(upcoming)}</AppText>
                {upcoming.nutrition ? <AppText muted variant="footnote">{`Alimento vinculado: ${upcoming.nutrition.food.name}.`}</AppText> : null}
              </View>
            ) : null}
            {!archived ? <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ flex: 1 }}><AppText variant="headline">Avisarme</AppText><AppText muted variant="footnote">Solo tomas con hora.</AppText></View>
              <Switch accessibilityLabel="Avisarme" disabled={!alertSettings.ready || !writable} value={!!alertSettings.preferences.supplementAlerts[supplement.id]}
                trackColor={{ true: colors.primary }} onValueChange={enabled => {
                  const first = !Object.values(alertSettings.preferences.supplementAlerts).some(Boolean);
                  void alertSettings.store?.setSupplementAlert(supplement.id, enabled);
                  if (enabled && first && permission.status !== 'enabled') permission.request();
                }} />
            </View> : null}
            <View>
              <LinkRow disabled={!writable} label="Nombre e ícono" onPress={() => goto('/edit')} />
              {!archived ? <LinkRow disabled={!writable} label="Cambiar pauta" onPress={() => goto('/schedule')} testID="supplement-change-schedule" /> : null}
            </View>
            <Button disabled={!writable} icon="archive" label={archived ? 'Restaurar' : 'Archivar'} loading={state.write === 'pending'} testID="supplement-archive"
              onPress={() => void controller?.submit({ operation: archived ? 'restore' : 'archive', supplementId: supplement.id, expectedUpdatedAt: supplement.updatedAt }, origin)} variant="secondary" />
            {archived ? <AppText muted variant="footnote">Al restaurarlo vuelve con su última pauta, desde hoy.</AppText> : <AppText muted variant="footnote">Archivar lo saca de tu día y conserva todo su historial.</AppText>}
            <View style={{ gap: spacing.sm }}>
              <SectionHeader title="Eliminar definitivamente" subtitle="Borra el suplemento y su historial. Las comidas ya registradas se conservan." />
              {confirmingDelete ? (
                <View style={{ gap: spacing.sm }}>
                  <Button disabled={!writable} label="Sí, eliminar definitivamente" onPress={() => {
                    // The confirmation freezes what the user is looking at: a rename or edit in between makes the server refuse it (CAS).
                    const target = { id: supplement.id, name: supplement.name, updatedAt: supplement.updatedAt };
                    Alert.alert(`¿Eliminar ${target.name}?`, 'No se puede deshacer. Tus comidas registradas se conservan.', [
                      { text: 'Cancelar', style: 'cancel' },
                      { text: 'Eliminar', style: 'destructive', onPress: () => void controller?.submit({ operation: 'delete', supplementId: target.id, expectedUpdatedAt: target.updatedAt, confirmation: target.name }, origin) },
                    ]);
                  }} testID="supplement-delete-confirm" variant="destructive" />
                  <Button disabled={state.write === 'pending'} label="Cancelar" onPress={() => setConfirmingDelete(false)} variant="quiet" />
                </View>
              ) : <Button disabled={!writable} label="Eliminar…" onPress={() => setConfirmingDelete(true)} testID="supplement-delete" variant="quiet" />}
            </View>
          </>
        )}
      </CatalogGate>
    </ScrollScreen>
    </ScrollHeaderScreen>
  );
}

// ------------------------------------------------------------------ nombre e ícono

export function SupplementEditScreen() {
  const { controller, state, supplement } = useSupplementParam();
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<Supplement | null>(null);
  if (supplement && !snapshot) setSnapshot(supplement);
  const changed = Boolean(supplement && snapshot && supplement.updatedAt !== snapshot.updatedAt);
  return (
    <ScrollHeaderScreen title="Nombre e ícono" fallback={listFallback}>
    <ScrollScreen automaticallyAdjustKeyboardInsets contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} keyboardDismissMode="interactive" testID="supplement-edit">
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      <CatalogGate controller={controller} state={state}>
        {!supplement ? <EmptyState title="Este suplemento ya no está" description="Se eliminó o cambió." action={<Button label="Volver a la lista" onPress={() => router.dismissTo(base as never)} variant="secondary" />} /> : snapshot ? (
          <>
            {changed ? (
              <InlineNotice message="Este suplemento cambió mientras lo editabas. Revisá los datos actuales antes de guardar.">
                <Button label="Revisar datos actuales" onPress={() => setSnapshot(supplement)} testID="supplement-review" variant="quiet" />
              </InlineNotice>
            ) : null}
            <EditForm key={snapshot.updatedAt} blocked={changed} controller={controller} snapshot={snapshot} state={state} />
          </>
        ) : null}
      </CatalogGate>
    </ScrollScreen>
    </ScrollHeaderScreen>
  );
}

/** Starts from the snapshot the user saw and saves against ITS revision, never against a later read. */
function EditForm({ snapshot, controller, state, blocked }: { snapshot: Supplement; controller: SupplementController | null; state: SupplementState; blocked: boolean }) {
  const router = useRouter();
  const origin = useOrigin();
  const [form, setForm] = useState({ name: snapshot.name, iconKey: snapshot.iconKey });
  const [submitted, setSubmitted] = useState(false);
  const save = useSaveState(state, origin, 'edit');
  useWhenConfirmed(state, origin, 'edit', () => router.back(), snapshot.id);
  const name = form.name.replace(/\s+/g, ' ').trim();
  const error = submitted && (name.length < 1 || name.length > 80) ? 'El nombre tiene que tener entre 1 y 80 caracteres.' : undefined;
  return (
    <>
      <NameIconField disabled={state.write !== 'idle'} error={error} name={form.name} iconKey={form.iconKey}
        onName={n => setForm({ ...form, name: n })} onIcon={iconKey => setForm({ ...form, iconKey })} />
      <FixedSave disabled={!canSave(state) || blocked} label="Guardar" state={save.value} error={save.error} testID="supplement-save"
        onPress={() => {
          setSubmitted(true);
          if (name.length < 1 || name.length > 80) return;
          save.markSent();
          void controller?.submit({ operation: 'edit', supplementId: snapshot.id, expectedUpdatedAt: snapshot.updatedAt, name, iconKey: form.iconKey }, origin);
        }} />
    </>
  );
}

// ------------------------------------------------------------------ cambiar pauta

export function SupplementScheduleScreen() {
  const { controller, state, supplement } = useSupplementParam();
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<{ supplement: Supplement; today: string } | null>(null);
  const today = state.catalog?.today ?? null;
  if (supplement && today && !supplement.archivedAt && !snapshot) setSnapshot({ supplement, today });
  const changed = Boolean(supplement && snapshot && supplement.updatedAt !== snapshot.supplement.updatedAt);
  return (
    <ScrollHeaderScreen title="Cambiar pauta" fallback={listFallback}>
    <ScrollScreen automaticallyAdjustKeyboardInsets contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} keyboardDismissMode="interactive" testID="supplement-schedule">
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      <CatalogGate controller={controller} state={state}>
        {!supplement || supplement.archivedAt || !today ? (
          <EmptyState title="No se puede cambiar la pauta" description="Este suplemento ya no existe o está archivado. Restauralo primero." action={<Button label="Volver a la lista" onPress={() => router.dismissTo(base as never)} variant="secondary" />} />
        ) : snapshot ? (
          <>
            {changed ? (
              <InlineNotice message="Este suplemento cambió mientras editabas la pauta. Para guardar tenés que revisar los datos actuales; se descarta este borrador.">
                <Button label="Revisar datos actuales" onPress={() => setSnapshot({ supplement, today })} testID="supplement-review" variant="quiet" />
              </InlineNotice>
            ) : null}
            <ScheduleEditor key={snapshot.supplement.updatedAt} blocked={changed} controller={controller} liveToday={today} snapshot={snapshot} state={state} />
          </>
        ) : null}
      </CatalogGate>
    </ScrollScreen>
    </ScrollHeaderScreen>
  );
}

/**
 * The draft starts from the version in force on the chosen effective date (the one «Conservar» refers to) and saves against
 * the revision of the snapshot the user saw. Changing the date to one with another base asks before discarding edits.
 */
function ScheduleEditor({ controller, state, snapshot, liveToday, blocked }: {
  controller: SupplementController | null; state: SupplementState; snapshot: { supplement: Supplement; today: string }; liveToday: string; blocked: boolean;
}) {
  const router = useRouter();
  const origin = useOrigin();
  const { supplement } = snapshot;
  const firstDate = addDays(snapshot.today, 1);
  const [date, setDate] = useState(firstDate);
  const [base, setBase] = useState(() => draftBaseFor(supplement, firstDate, snapshot.today));
  const [draft, setDraft] = useState(base.draft);
  const [submitted, setSubmitted] = useState(false);
  const save = useSaveState(state, origin, 'schedule');
  useWhenConfirmed(state, origin, 'schedule', () => router.back(), supplement.id);
  const changeDate = (next: string) => {
    if (next === '' || next < liveToday) { setDate(next); return; }
    const nextBase = draftBaseFor(supplement, next, snapshot.today);
    if (nextBase.version?.id === base.version?.id && nextBase.effective === base.effective) { setDate(next); return; }
    const apply = () => { setDate(next); setBase(nextBase); setDraft(nextBase.draft); };
    if (sameSchedule(draft, base.draft)) { apply(); return; }
    Alert.alert('¿Cambiar la fecha?', 'Ese día está vigente otra pauta, con otras tomas y otro alimento. Si seguís, el borrador se reinicia con esa pauta.', [
      { text: 'Seguir editando', style: 'cancel' }, { text: 'Reiniciar borrador', style: 'destructive', onPress: apply },
    ]);
  };
  const observed = state.notice?.code === 'SUPPLEMENT_SCHEDULE_DAY_OBSERVED';
  const dateError = observed && date === liveToday ? 'Hoy ya tiene tomas registradas: elegí mañana o una fecha posterior.' : startError(date, liveToday);
  const result = validateScheduleDraft(draft);
  const replaced = replacedVersions(supplement, date).find(v => v.nutrition);
  const noBaseNote = base.effective || !base.version?.nutrition ? null : 'Ese día todavía no hay una pauta vigente: partís de la actual y el alimento vinculado hay que elegirlo de nuevo.';
  const replacedNote = noBaseNote ?? (replaced?.nutrition ? `La pauta programada desde el ${formatDisplayDate(replaced.effectiveFrom)} tiene ${replaced.nutrition.food.name}: al guardar la reemplazás.` : null);
  return (
    <>
      <Heading level={2}>{supplement.name}</Heading>
      <ScheduleForm disabled={state.write !== 'idle'} draft={draft} errors={submitted ? result.errors : { doses: {}, times: {} }} onChange={setDraft} replacedNote={replacedNote}
        start={<EffectiveDateField disabled={state.write !== 'idle'} error={dateError} onChange={changeDate} today={liveToday} value={date} />} />
      <FixedSave disabled={!canSave(state) || blocked} label="Guardar pauta" state={save.value} error={save.error} testID="supplement-save"
        onPress={() => {
          setSubmitted(true);
          if (!result.schedule || dateError) return;
          save.markSent();
          void controller?.submit({ operation: 'schedule', supplementId: supplement.id, expectedUpdatedAt: supplement.updatedAt, effectiveFrom: date, schedule: result.schedule }, origin);
        }} />
    </>
  );
}
