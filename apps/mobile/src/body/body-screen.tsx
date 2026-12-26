import { ScrollHeaderScreen } from '@/navigation/scroll-header-screen';
import { useIntegrationRequest } from '@/integrations/use-integration-request';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { selectedRouteDate } from '@/history/navigation';
import { ReturnToHistoryDay } from '@/history/return-to-day';
import { ReturnToBodyChart } from '@/progress/body-chart-navigation';
import { useMobileApi } from '@/api';
import { useMobileAuth } from '@/auth';
import type { BodyMeasurement, BodyMeasurementField, BodyWeightEntry } from '@/api/body';
import { PullRefreshControl, LinkRow, AppIcon, AppText, Button, Heading, PressFeedback, ScrollScreen, UnavailableState, brandTokens, spacing, useOwnlevelTheme, Skeleton, SkeletonRows, SkeletonSection, BlockError } from '@/design-system';
import type { BodyController, BodyState } from './body-controller';
import type { WeightEditor } from './body-storage';
import { MeasurementEditorSheet, WeightEditorSheet } from './body-editor';
import { formatBodyDate, formatCm, formatKg, measurementBadges, measurementValues } from './body-model';
import { useBodyController } from './use-body-controller';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** "3 oct", with the year only when it is not this year's. */
function shortDate(date: string, today: string) {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${date.slice(0, 4) === today.slice(0, 4) ? '' : ` ${y}`}`;
}
const decimals = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
/** A change as a neutral arrow and its size, never a color (IDENTIDAD.md: no good/bad on personal data). */
function change(delta: number, unit: string) {
  return Math.abs(delta) < 1e-9 ? '=' : `${delta > 0 ? '↗' : '↘'} ${decimals.format(Math.abs(delta))} ${unit}`;
}

function Row({ title, detail, value, onPress, label, divided, testID }: {
  title: string; detail?: string; value?: string; onPress?: () => void; label: string; divided: boolean; testID?: string;
}) {
  const { colors } = useOwnlevelTheme();
  return <PressFeedback variant="row" radius={brandTokens.radius.inner} accessibilityRole="button" accessibilityLabel={label} disabled={!onPress} onPress={onPress} testID={testID}
    style={[styles.row, divided && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
    <View style={styles.flex}>
      <AppText numeric variant="body">{title}</AppText>
      {detail ? <AppText muted numeric numberOfLines={2} variant="footnote">{detail}</AppText> : null}
    </View>
    {value ? <AppText numeric variant="headline">{value}</AppText> : null}
    {onPress ? <AppIcon color={colors.textMuted} name="chevronRight" size={15} /> : null}
  </PressFeedback>;
}

/** Weight entries, newest first, each against the one before it; tapping one edits it. */
export function WeightRecords({ state, controller, editable, limit, onOpenOriginal }: { state: BodyState; controller: BodyController; editable: boolean; limit?: number; onOpenOriginal?: (date: string) => void }) {
  const { colors } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions();
  const { read } = state, today = read.overview!.today, weights = read.weights;
  const shown = limit ? weights.slice(0, limit) : weights;
  return <View style={styles.section} testID="body-weight-records">
    {shown.length ? <View>
      {shown.map((entry: BodyWeightEntry, index) => {
        // A stored 0 kg is not a weight (#367): it stays to correct or delete, and never measures a change.
        const valid = Number.isFinite(entry.weightKg) && entry.weightKg > 0;
        const before = weights.slice(index + 1).find(row => Number.isFinite(row.weightKg) && row.weightKg > 0);
        const delta = valid && before ? entry.weightKg - before.weightKg : null;
        const detail = !valid ? 'No cuenta: no es un peso' : delta === null ? null : change(delta, 'kg');
        const spoken = delta === null ? detail : detail === '=' ? 'Igual que en el pesaje anterior'
          : `${formatKg(Math.abs(delta))} ${delta > 0 ? 'más' : 'menos'} que en el pesaje anterior`;
        const date = formatBodyDate(entry.date);
        const label = `Peso del ${date}: ${formatKg(entry.weightKg)}${spoken ? `. ${spoken}` : ''}`;
        return <View key={entry.date} style={[styles.weightRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
          <PressFeedback variant="row" radius={brandTokens.radius.inner} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={editable ? 'Editá este pesaje' : undefined}
            disabled={!editable} onPress={() => controller.openWeight(entry)}
            style={styles.weightEdit}>
            <View style={[styles.weightValues, fontScale > 1.3 && styles.weightValuesStacked]}>
              <View style={styles.weightDate}>
                <AppText numeric variant="subheadline">{shortDate(entry.date, today)}</AppText>
                {detail ? <AppText muted numeric variant="caption">{detail}</AppText> : null}
              </View>
              <AppText numeric variant="headline">{formatKg(entry.weightKg)}</AppText>
            </View>
            {editable ? <AppIcon color={colors.textMuted} name="chevronRight" size={15} /> : null}
          </PressFeedback>
          {onOpenOriginal ? <PressFeedback variant="control" radius={brandTokens.radius.full} accessibilityRole="button" accessibilityLabel={`Ver original del ${date}`}
            onPress={() => onOpenOriginal(entry.date)} style={styles.originalAction}>
            <AppIcon color={colors.textMuted} name="book" size={17} />
          </PressFeedback> : null}
        </View>;
      })}
    </View> : <AppText muted>Todavía no registraste peso.</AppText>}
    {limit && weights.length > limit ? null : read.weightsCursor ? <LinkRow kind="disclosure" label={read.loadingMore === 'weights' ? 'Cargando…' : 'Ver más pesajes'}
      disabled={read.loadingMore !== null} onPress={() => void controller.loadMore('weights')} /> : null}
  </View>;
}

function measurementSummary(m: BodyMeasurement) {
  const n = measurementValues(m).length;
  const badges = measurementBadges(m).map(b => b.short);
  return [n === 1 ? '1 medida' : `${n} medidas`, ...badges].join(' · ');
}
/**
 * Measurement records, newest first; with `field`, only those that include it, showing its value and change.
 * Tapping one edits the whole measurement (one record holds every measure of that day).
 */
export function MeasurementRecords({ state, controller, editable, field }: { state: BodyState; controller: BodyController; editable: boolean; field?: BodyMeasurementField }) {
  const { read } = state, today = read.overview!.today;
  const items = field ? read.measurements.filter(m => m[field] !== null) : read.measurements;
  return <View style={styles.section} testID="body-measurement-records">
    {items.length ? <View>
      {items.map((m, index) => {
        const value = field ? m[field] : null, before = field ? items[index + 1]?.[field] ?? null : null;
        const badges = measurementBadges(m).map(b => b.short).join(' · ');
        return <Row key={m.id} divided={index > 0} title={shortDate(m.measuredOn, today)}
          detail={field ? [value !== null && before !== null ? change(value - before, 'cm') : null, badges || null].filter(Boolean).join(' · ') || undefined : measurementSummary(m)}
          value={field ? formatCm(value) : undefined} label={`Medición del ${formatBodyDate(m.measuredOn)}`} onPress={editable ? () => controller.openMeasurement(m) : undefined} />;
      })}
    </View> : <AppText muted>Todavía no registraste medidas.</AppText>}
    {read.measurementsCursor ? <LinkRow kind="disclosure" label={read.loadingMore === 'measurements' ? 'Cargando…' : 'Ver más mediciones'}
      disabled={read.loadingMore !== null} onPress={() => void controller.loadMore('measurements')} /> : null}
  </View>;
}

/** Save confirmations, pending changes and blocked writes, above the content of any Body screen. */
export function BodyStatus({ state, controller }: { state: BodyState; controller: BodyController }) {
  const { colors } = useOwnlevelTheme();
  const { read, editor } = state;
  useEffect(() => {
    const undo = state.measurementUndo;
    if (!undo) return;
    const timer = setTimeout(() => { if (controller.getSnapshot().measurementUndo === undo) controller.dismissNotice(); }, 10_000);
    return () => clearTimeout(timer);
  }, [controller, state.measurementUndo]);
  return <>
    {/* Only failures a retry can fix reach here: a 401/403 drops the reading, and the screen closes instead. */}
    {read.stale ? <BlockError message="No se pudo actualizar. Mostramos la última lectura confirmada." onRetry={() => void controller.load()} testID="body-stale-error" /> : null}
    {state.notice ? <View accessibilityRole="alert" style={styles.notice}>
      <AppIcon name="check" color={colors.primary} size={17} />
      <AppText numeric variant="footnote" style={styles.flex}>{state.notice}</AppText>
      <PressFeedback variant="text" accessibilityRole="button" accessibilityLabel={state.measurementUndo ? 'Deshacer medición' : 'Entendido'} hitSlop={8}
        onPress={() => state.measurementUndo ? void controller.undoMeasurement() : controller.dismissNotice()}>
        <AppText variant="footnote" style={{ color: colors.primary, fontWeight: '600' }}>{state.measurementUndo ? 'Deshacer' : 'Entendido'}</AppText>
      </PressFeedback>
    </View> : null}
    {state.intent && !editor ? <View style={styles.section}><AppText variant="footnote">{state.message ?? 'Hay un cambio pendiente de confirmar.'}</AppText>
      <Button label="Comprobar" onPress={() => void controller.recover()} /></View> : null}
    {state.phase === 'blocked' && !editor ? <AppText style={{ color: colors.danger }} variant="footnote">{state.message}</AppText> : null}
    {read.moreError ? <AppText style={{ color: colors.danger }} variant="footnote">No pudimos cargar más registros. Probá de nuevo.</AppText> : null}
  </>;
}
/** The open weight or measurement sheet, if any. */
export function BodyEditors({ state, controller, initialField }: { state: BodyState; controller: BodyController; initialField?: BodyMeasurementField }) {
  const editor = state.editor;
  const weight = editor?.kind === 'weight' ? editor : null;
  const confirmed = !editor && state.phase === 'idle' && !state.intent && !!state.notice;
  const [presented, setPresented] = useState<{ controller: BodyController; editor: WeightEditor | null }>({ controller, editor: weight });
  // The controller clears its draft after receipt + readback. Keep only the visible weight form until
  // AppSheet completes its native exit, as other retained editor presentations do. Never retain another owner.
  if (presented.controller !== controller || (editor && presented.editor !== weight) || (!editor && !confirmed && presented.editor)) {
    setPresented({ controller, editor: weight });
  }
  const closingWeight = confirmed && presented.controller === controller ? presented.editor : null;
  const shownWeight = weight ?? closingWeight;
  return <>
    {shownWeight ? <WeightEditorSheet editor={shownWeight} state={state} controller={controller} closing={!!closingWeight} onDismissed={() => {
      if (controller.getSnapshot().editor === shownWeight) controller.close();
      setPresented({ controller, editor: null });
    }} /> : null}
    {editor?.kind === 'measurement' ? <MeasurementEditorSheet editor={editor} state={state} controller={controller} initialField={initialField} /> : null}
  </>;
}
/** Today's weight opens in edit mode, so a second entry for the same day is never created. */
export const openTodayWeight = (state: BodyState, controller: BodyController) =>
  controller.openWeight(state.read.weights.find(e => e.date === state.read.overview?.today));

/** A single day of Body (from Historial): its weight and its measurement, each one tap from its sheet. */
export function BodyView({ state, controller, date }: { state: BodyState; controller: BodyController; date: string }) {
  const { colors } = useOwnlevelTheme();
  const { read, editor } = state;
  if (!read.overview) {
    return <ScrollHeaderScreen title="Cuerpo"><ScrollScreen testID={read.status === 'loading' ? 'body-loading' : 'body-unavailable'}>
      <ReturnToHistoryDay /><ReturnToBodyChart />
      {read.status === 'loading' ? <Skeleton label="Cargando Cuerpo"><SkeletonSection titleWidth="30%"><SkeletonRows count={2} card /></SkeletonSection><SkeletonSection titleWidth="36%"><SkeletonRows count={3} card /></SkeletonSection></Skeleton>
        : <UnavailableState title="No pudimos cargar Cuerpo" description="Tus datos siguen seguros. Revisá la conexión e intentá nuevamente."
          action={<Button label="Reintentar" onPress={() => void controller.load()} />} />}
    </ScrollScreen></ScrollHeaderScreen>;
  }
  const editable = state.phase === 'idle' && !state.intent && !editor;
  return <>
    <ScrollHeaderScreen title="Cuerpo"><ScrollScreen testID="body-screen" refreshControl={<PullRefreshControl onRefresh={() => controller.load()} tintColor={colors.primary} />}>
      <ReturnToHistoryDay /><ReturnToBodyChart />
      <BodyStatus state={state} controller={controller} />
      <BodyDate state={state} controller={controller} date={date} editable={editable} />
    </ScrollScreen></ScrollHeaderScreen>
    <BodyEditors state={state} controller={controller} />
  </>;
}

export function BodyScreen() {
  const { session } = useMobileAuth();
  const userId = session?.user.id ?? 'anonymous';
  return <BodyUserScreen key={userId} userId={userId} />;
}
function BodyUserScreen({ userId }: { userId: string }) {
  const { client } = useMobileApi();
  const params = useLocalSearchParams();
  const date = selectedRouteDate(params);
  const body = useBodyController(client, userId, date);
  // Cuerpo is one screen, Progreso › Cuerpo; this route stays for a single day (Historial) and for old links.
  if (!date) {
    const registrar = params.registrar === 'peso' || params.registrar === 'medidas' ? params.registrar : undefined;
    return <Redirect href={{ pathname: '/(tabs)/progress/trends/body', params: registrar ? { registrar } : {} }} />;
  }
  if (!body) return <ScrollHeaderScreen title="Cuerpo"><ScrollScreen testID="body-loading"><Skeleton label="Cargando Cuerpo"><SkeletonSection titleWidth="30%"><SkeletonRows count={2} card /></SkeletonSection></Skeleton></ScrollScreen></ScrollHeaderScreen>;
  return <BodyView state={body.state} controller={body.controller} date={date} />;
}
/**
 * Home → Registrar → Peso (M9.3A): opens the existing weight editor for today once the
 * screen can edit; today's entry opens in edit mode so it is never duplicated.
 */
export function useWeightEntry(requested: boolean, body: { state: BodyState; controller: BodyController } | null) {
  const router = useRouter();
  // Consumed once per screen: closing the editor must never reopen it.
  const used = useRef(false);
  const today = body?.state.read.overview?.today;
  const ready = requested && !!body && !!today && body.state.read.status === 'ready' && body.state.phase === 'idle'
    && !body.state.intent && !body.state.editor;
  useEffect(() => {
    if (!ready || !body || !today || used.current) return;
    used.current = true;
    router.setParams({ registrar: undefined });
    body.controller.openWeight(body.state.read.weights.find(entry => entry.date === today));
  }, [body, ready, router, today]);
}
/**
 * `weight.log` from outside the app (F2.1): the same weight sheet, on the requested day. A value that came with the request is
 * typed into a new entry, so a day that already has a weight goes through the existing "Guardá de nuevo para reemplazarlo".
 */
export function useWeightRequest(body: { state: BodyState; controller: BodyController } | null) {
  useIntegrationRequest(['weight.log'], ({ date, params }) => {
    if (!body) return 'wait';
    const { read, phase, intent, editor } = body.state;
    if (intent || editor || phase === 'blocked') return 'done';
    if (read.status !== 'ready' || !read.overview || phase !== 'idle') return 'wait';
    if (date > read.overview.today) return 'done';
    if (params.kg === undefined) body.controller.openWeight(read.weights.find(entry => entry.date === date), date);
    else {
      body.controller.openWeight(undefined, date);
      body.controller.change('weight', String(params.kg).replace('.', ','));
    }
    return 'done';
  });
}
/** Progreso › Cuerpo › "+" › Registrar medidas: opens a new measurement once, like useWeightEntry. */
export function useMeasurementEntry(requested: boolean, body: { state: BodyState; controller: BodyController } | null) {
  const router = useRouter();
  const used = useRef(false);
  const ready = requested && !!body && body.state.read.status === 'ready' && body.state.phase === 'idle' && !body.state.intent && !body.state.editor;
  useEffect(() => {
    if (!ready || !body || used.current) return;
    used.current = true;
    router.setParams({ registrar: undefined });
    body.controller.openMeasurement();
  }, [body, ready, router]);
}
function BodyDate({ state, controller, date, editable }: { state: BodyState; controller: BodyController; date: string; editable: boolean }) {
  const day = state.read.day?.date === date ? state.read.day : null;
  if (!day && state.read.refreshing) return <Skeleton label="Cargando ese día"><SkeletonSection titleWidth="44%"><SkeletonRows count={2} card /></SkeletonSection></Skeleton>;
  if (!day) return <View style={styles.section}><Heading level={2}>{formatBodyDate(date)}</Heading><BlockError message="No hay una lectura confirmada de esta fecha." onRetry={() => void controller.load()} testID="body-day-error" /></View>;
  const can = editable && !state.read.stale;
  const m = day.measurement.status === 'ok' ? day.measurement.data : null;
  return <View style={styles.section}>
    <Heading level={2}>{formatBodyDate(date)}</Heading>
    {day.weight.status === 'unavailable' ? <AppText muted>No pudimos cargar el peso de esta fecha.</AppText>
      : <Row divided={false} title="Peso" value={day.weight.data ? formatKg(day.weight.data.weightKg) : undefined} detail={day.weight.data ? day.weight.data.weightKg <= 0 ? 'No válido como peso corporal · corregilo o borralo' : undefined : 'Sin registro · tocá para cargar'}
        label={day.weight.data ? `Editar peso: ${formatKg(day.weight.data.weightKg)}${day.weight.data.weightKg <= 0 ? '. No válido como peso corporal' : ''}` : 'Registrar peso'}
        onPress={can ? () => { if (day.weight.status === 'ok') controller.openWeight(day.weight.data ?? undefined, date); } : undefined} />}
    {day.measurement.status === 'unavailable' ? <AppText muted>No pudimos cargar la medición de esta fecha.</AppText>
      : <Row divided title="Medidas" detail={m ? measurementValues(m).map(v => `${v.label} ${v.value}`).join(' · ') : 'Sin medición · tocá para cargar'}
        label={m ? 'Editar medición' : 'Registrar medidas'}
        onPress={can ? () => { if (day.measurement.status === 'ok') controller.openMeasurement(m ?? undefined, date); } : undefined} />}
    {m ? measurementBadges(m).map(b => <AppText key={b.text} muted variant="footnote">{b.text}</AppText>) : null}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  hero: { gap: 2, paddingBottom: spacing.xs },
  list: { paddingTop: spacing.sm },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  weightRow: { flexDirection: 'row', alignItems: 'center' },
  weightEdit: { minHeight: brandTokens.layout.minTouch, flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  weightValues: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: spacing.sm },
  weightValuesStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  weightDate: { flexShrink: 1 },
  originalAction: { width: brandTokens.layout.minTouch, minHeight: brandTokens.layout.minTouch, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  cell: { width: '50%', gap: 2, paddingRight: spacing.md },
  cellValue: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs, flexWrap: 'wrap' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  fabRoom: { height: 72 },
});
