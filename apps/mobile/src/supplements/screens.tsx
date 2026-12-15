import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, View } from 'react-native';

import {
  AppIcon, AppText, Button, EmptyState, Heading, LinkRow, ListGroup, ListRow, ScrollScreen, SectionHeader, SegmentedControl, spacing,
  TextField, useOwnlevelTheme,
} from '@/design-system';
import type { Supplement, SupplementOperation } from '@/api/supplements';
import type { SupplementController, SupplementState } from './controller';
import { IconPicker } from './icon-picker';
import {
  activeSupplements, archivedSupplements, currentVersion, doseText, dailyTotalText, equivalenceText, momentLabels, newSupplementDraft, scheduleDraftFrom,
  scheduleSummary, supplementIcon, upcomingVersion, validateScheduleDraft, validateSupplementDraft, type SupplementDraft,
} from './model';
import { useSupplements } from './provider';
import { ScheduleForm } from './schedule-form';
import { CatalogGate, WriteStatus } from './shared';

const base = '/nutrition/supplements';
const one = (v: string | string[] | undefined) => Array.isArray(v) ? v[0] : v;
const displayDate = (date: string) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00Z`));
const addDay = (date: string) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

/** Runs `onDone` once when a write of `operation` confirms after this screen mounted (never for an older confirmation). */
function useWhenConfirmed(state: SupplementState, operation: SupplementOperation, onDone: (supplementId: string | null) => void) {
  const seen = useRef(state.completed?.seq ?? 0);
  const callback = useRef(onDone);
  useEffect(() => { callback.current = onDone; });
  const completed = state.completed;
  useEffect(() => {
    if (completed && completed.seq > seen.current && completed.operation === operation) {
      seen.current = completed.seq;
      callback.current(completed.supplementId);
    }
  }, [completed, operation]);
}

// ------------------------------------------------------------------ «Mis suplementos»

export function SupplementsListScreen() {
  const { controller, state } = useSupplements();
  const router = useRouter();
  const [order, setOrder] = useState<string[] | null>(null);
  const busy = state.write !== 'idle';
  useWhenConfirmed(state, 'reorder', () => setOrder(null));
  const catalog = state.catalog;
  const active = catalog ? activeSupplements(catalog) : [];
  const archived = catalog ? archivedSupplements(catalog) : [];
  const shown = order ? order.map(id => active.find(s => s.id === id)).filter((s): s is Supplement => Boolean(s)) : active;
  const move = (index: number, delta: number) => {
    const ids = shown.map(s => s.id), target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setOrder(ids);
  };
  return (
    <ScrollScreen contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} testID="supplements-list">
      <Heading>Mis suplementos</Heading>
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      <CatalogGate controller={controller} state={state}>
        {catalog && catalog.supplements.length === 0 ? (
          <EmptyState title="Todavía no cargaste suplementos" description="Creá el primero con su pauta y después lo registrás desde el día."
            action={<Button icon="plus" label="Crear suplemento" onPress={() => router.push(`${base}/new` as never)} testID="supplement-create" />} />
        ) : catalog ? (
          <>
            <View style={{ gap: spacing.sm }}>
              <SectionHeader title="Activos" />
              {shown.length === 0 ? <AppText muted variant="subheadline">No tenés suplementos activos.</AppText> : (
                <ListGroup>
                  {shown.map((s, index) => {
                    const version = currentVersion(s, catalog.today);
                    return (
                      <ListRow key={s.id} icon={supplementIcon(s.iconKey)} onPress={order ? undefined : () => router.push({ pathname: `${base}/[id]`, params: { id: s.id } } as never)}
                        chevron={!order} subtitle={version ? scheduleSummary(version) : undefined} title={s.name}
                        trailing={order ? (
                          <View style={{ flexDirection: 'row' }}>
                            <Button disabled={index === 0 || busy} label="Subir" onPress={() => move(index, -1)} variant="quiet" accessibilityLabel={`Subir ${s.name}`} />
                            <Button disabled={index === shown.length - 1 || busy} label="Bajar" onPress={() => move(index, 1)} variant="quiet" accessibilityLabel={`Bajar ${s.name}`} />
                          </View>
                        ) : undefined} />
                    );
                  })}
                </ListGroup>
              )}
              {shown.length > 1 && !order ? <LinkRow disabled={busy} label="Cambiar el orden" onPress={() => setOrder(shown.map(s => s.id))} /> : null}
              {order ? (
                <View style={{ flexDirection: 'row', gap: spacing.md }}>
                  <Button disabled={busy} label="Cancelar" onPress={() => setOrder(null)} variant="secondary" />
                  <Button disabled={busy} label="Guardar orden" loading={state.write === 'pending'} testID="supplement-save-order"
                    onPress={() => {
                      // The order must list every supplement (archived ones keep their place after the active ones).
                      const all = [...order, ...catalog.supplements.filter(s => !order.includes(s.id)).sort((a, b) => a.sortOrder - b.sortOrder).map(s => s.id)];
                      void controller?.submit({ operation: 'reorder', order: all, expectedOrderRevision: catalog.orderRevision });
                    }} />
                </View>
              ) : null}
            </View>
            {archived.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader title="Archivados" subtitle="No aparecen en tu día. Conservan su historial." />
                <ListGroup>
                  {archived.map(s => <ListRow key={s.id} icon={supplementIcon(s.iconKey)} onPress={() => router.push({ pathname: `${base}/[id]`, params: { id: s.id } } as never)} title={s.name} />)}
                </ListGroup>
              </View>
            ) : null}
            {!order ? <Button disabled={busy} icon="plus" label="Crear suplemento" onPress={() => router.push(`${base}/new` as never)} testID="supplement-create" variant="secondary" /> : null}
          </>
        ) : null}
      </CatalogGate>
    </ScrollScreen>
  );
}

// ------------------------------------------------------------------ crear

const startOptions = [{ value: 'today' as const, label: 'Hoy' }, { value: 'tomorrow' as const, label: 'Mañana' }];

export function SupplementCreateScreen() {
  const { controller, state } = useSupplements();
  const router = useRouter();
  const today = state.catalog?.today ?? null;
  const initial = useMemo(() => today ? newSupplementDraft(today) : null, [today]);
  const [edited, setDraft] = useState<SupplementDraft | null>(null);
  const draft = edited ?? initial;
  const [start, setStart] = useState<'today' | 'tomorrow'>('today');
  const [submitted, setSubmitted] = useState(false);
  useWhenConfirmed(state, 'create', id => { if (id) router.replace({ pathname: `${base}/[id]`, params: { id } } as never); else router.back(); });
  const busy = state.write !== 'idle';
  const effectiveFrom = today ? (start === 'today' ? today : addDay(today)) : '';
  const result = draft && today ? validateSupplementDraft({ ...draft, effectiveFrom }, today) : null;
  return (
    <ScrollScreen contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} testID="supplement-create-screen">
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      <CatalogGate controller={controller} state={state}>
        {draft && today ? (
          <>
            <TextField disabled={busy} error={submitted ? result?.errors.name : undefined} label="Nombre" maxLength={80} onChangeText={name => setDraft({ ...draft, name })} placeholder="Ej.: Creatina" value={draft.name} />
            <View style={{ gap: spacing.sm }}>
              <SectionHeader title="Ícono" />
              <IconPicker disabled={busy} onChange={iconKey => setDraft({ ...draft, iconKey })} value={draft.iconKey} />
            </View>
            <View style={{ gap: spacing.sm }}>
              <SectionHeader title="Empieza" />
              <SegmentedControl accessibilityLabel="Empieza" disabled={busy} onChange={setStart} options={startOptions} value={start} />
            </View>
            <ScheduleForm disabled={busy} draft={draft.schedule} errors={submitted && result ? result.errors.schedule : { doses: {}, times: {} }} onChange={schedule => setDraft({ ...draft, schedule })} />
            <Button disabled={busy} label="Guardar suplemento" loading={state.write === 'pending'} testID="supplement-save"
              onPress={() => {
                setSubmitted(true);
                if (result?.fields) void controller?.submit({ operation: 'create', ...result.fields });
              }} />
          </>
        ) : null}
      </CatalogGate>
    </ScrollScreen>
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
  const { controller, state, supplement } = useSupplementParam();
  const router = useRouter();
  const { colors } = useOwnlevelTheme();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  useWhenConfirmed(state, 'delete', () => router.replace(base as never));
  const busy = state.write !== 'idle';
  const catalog = state.catalog;
  const version = supplement && catalog ? currentVersion(supplement, catalog.today) : null;
  const upcoming = supplement && catalog ? upcomingVersion(supplement, catalog.today) : null;
  const archived = Boolean(supplement?.archivedAt);
  const goto = (path: string) => router.push({ pathname: `${base}/[id]${path}`, params: { id: supplement!.id } } as never);
  return (
    <ScrollScreen contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} testID="supplement-detail">
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      <CatalogGate controller={controller} state={state}>
        {!supplement || !catalog ? (
          <EmptyState title="Este suplemento ya no está" description="Se eliminó o cambió. Tu lista está actualizada."
            action={<Button label="Volver a la lista" onPress={() => router.replace(base as never)} variant="secondary" />} />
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
                {version.nutrition ? <AppText muted variant="footnote">{`Suma ${version.nutrition.food.name} a tu día cuando lo registrás.`}</AppText> : null}
              </View>
            ) : null}
            {upcoming && upcoming.id !== version?.id ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader title="Pauta programada" subtitle={`Desde el ${displayDate(upcoming.effectiveFrom)}`} />
                <AppText muted variant="subheadline">{scheduleSummary(upcoming)}</AppText>
              </View>
            ) : null}
            <View>
              <LinkRow disabled={busy} label="Nombre e ícono" onPress={() => goto('/edit')} />
              {!archived ? <LinkRow disabled={busy} label="Cambiar pauta" onPress={() => goto('/schedule')} testID="supplement-change-schedule" /> : null}
            </View>
            <Button disabled={busy} icon="archive" label={archived ? 'Restaurar' : 'Archivar'} loading={state.write === 'pending'} testID="supplement-archive"
              onPress={() => void controller?.submit({ operation: archived ? 'restore' : 'archive', supplementId: supplement.id, expectedUpdatedAt: supplement.updatedAt })} variant="secondary" />
            {archived ? <AppText muted variant="footnote">Al restaurarlo vuelve con su última pauta, desde hoy.</AppText> : <AppText muted variant="footnote">Archivar lo saca de tu día y conserva todo su historial.</AppText>}
            <View style={{ gap: spacing.sm }}>
              <SectionHeader title="Eliminar definitivamente" subtitle="Borra el suplemento y su historial. Las comidas ya registradas se conservan." />
              {confirmingDelete ? (
                <View style={{ gap: spacing.sm }}>
                  <Button disabled={busy} label="Sí, eliminar definitivamente" onPress={() => Alert.alert(`¿Eliminar ${supplement.name}?`, 'No se puede deshacer. Tus comidas registradas se conservan.', [
                    { text: 'Cancelar', style: 'cancel' },
                    { text: 'Eliminar', style: 'destructive', onPress: () => void controller?.submit({ operation: 'delete', supplementId: supplement.id, expectedUpdatedAt: supplement.updatedAt, confirmation: supplement.name }) },
                  ])} testID="supplement-delete-confirm" variant="destructive" />
                  <Button disabled={busy} label="Cancelar" onPress={() => setConfirmingDelete(false)} variant="quiet" />
                </View>
              ) : <Button disabled={busy} label="Eliminar…" onPress={() => setConfirmingDelete(true)} testID="supplement-delete" variant="quiet" />}
            </View>
          </>
        )}
      </CatalogGate>
    </ScrollScreen>
  );
}

// ------------------------------------------------------------------ nombre e ícono

export function SupplementEditScreen() {
  const { controller, state, supplement } = useSupplementParam();
  const router = useRouter();
  const [edited, setForm] = useState<{ name: string; iconKey: Supplement['iconKey'] } | null>(null);
  const form = edited ?? (supplement ? { name: supplement.name, iconKey: supplement.iconKey } : null);
  const [submitted, setSubmitted] = useState(false);
  useWhenConfirmed(state, 'edit', () => router.back());
  const busy = state.write !== 'idle';
  const name = form ? form.name.replace(/\s+/g, ' ').trim() : '';
  const error = submitted && (name.length < 1 || name.length > 80) ? 'El nombre tiene que tener entre 1 y 80 caracteres.' : undefined;
  return (
    <ScrollScreen contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} testID="supplement-edit">
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      <CatalogGate controller={controller} state={state}>
        {!supplement ? <EmptyState title="Este suplemento ya no está" description="Se eliminó o cambió." action={<Button label="Volver a la lista" onPress={() => router.replace(base as never)} variant="secondary" />} /> : form ? (
          <>
            <TextField disabled={busy} error={error} label="Nombre" maxLength={80} onChangeText={n => setForm({ ...form, name: n })} value={form.name} />
            <View style={{ gap: spacing.sm }}>
              <SectionHeader title="Ícono" />
              <IconPicker disabled={busy} onChange={iconKey => setForm({ ...form, iconKey })} value={form.iconKey} />
            </View>
            <Button disabled={busy} label="Guardar" loading={state.write === 'pending'} testID="supplement-save"
              onPress={() => {
                setSubmitted(true);
                if (name.length >= 1 && name.length <= 80) void controller?.submit({ operation: 'edit', supplementId: supplement.id, expectedUpdatedAt: supplement.updatedAt, name, iconKey: form.iconKey });
              }} />
          </>
        ) : null}
      </CatalogGate>
    </ScrollScreen>
  );
}

// ------------------------------------------------------------------ cambiar pauta

export function SupplementScheduleScreen() {
  const { controller, state, supplement } = useSupplementParam();
  const router = useRouter();
  useWhenConfirmed(state, 'schedule', () => router.back());
  return (
    <ScrollScreen contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} testID="supplement-schedule">
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      <CatalogGate controller={controller} state={state}>
        {!supplement || supplement.archivedAt || !state.catalog ? (
          <EmptyState title="No se puede cambiar la pauta" description="Este suplemento ya no existe o está archivado. Restauralo primero." action={<Button label="Volver a la lista" onPress={() => router.replace(base as never)} variant="secondary" />} />
        ) : <ScheduleEditor controller={controller} state={state} supplement={supplement} today={state.catalog.today} />}
      </CatalogGate>
    </ScrollScreen>
  );
}

/** Mounted once the catalogue is confirmed: the draft starts from the schedule in force and a later refresh never overwrites it. */
function ScheduleEditor({ controller, state, supplement, today }: { controller: SupplementController | null; state: SupplementState; supplement: Supplement; today: string }) {
  const [draft, setDraft] = useState(() => scheduleDraftFrom(currentVersion(supplement, today)));
  const [chosenStart, setStart] = useState<'today' | 'tomorrow'>('tomorrow');
  const [submitted, setSubmitted] = useState(false);
  // The server said that today already has registered takes: the change can only start tomorrow.
  const start = state.notice?.code === 'SUPPLEMENT_SCHEDULE_DAY_OBSERVED' ? 'tomorrow' : chosenStart;
  const busy = state.write !== 'idle';
  const effectiveFrom = start === 'today' ? today : addDay(today);
  const result = validateScheduleDraft(draft);
  return (
    <>
      <Heading level={2}>{supplement.name}</Heading>
      <View style={{ gap: spacing.sm }}>
        <SectionHeader title="Empieza" subtitle="Lo ya registrado no cambia." />
        <SegmentedControl accessibilityLabel="Empieza" disabled={busy} onChange={setStart} options={startOptions} value={start} />
      </View>
      <ScheduleForm disabled={busy} draft={draft} errors={submitted ? result.errors : { doses: {}, times: {} }} onChange={setDraft} />
      <Button disabled={busy} label="Guardar pauta" loading={state.write === 'pending'} testID="supplement-save"
        onPress={() => {
          setSubmitted(true);
          if (result.schedule) void controller?.submit({ operation: 'schedule', supplementId: supplement.id, expectedUpdatedAt: supplement.updatedAt, effectiveFrom, schedule: result.schedule });
        }} />
    </>
  );
}
