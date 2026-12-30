import type { MobileNutritionDayResponse, NutritionDayMetric } from '@/api/nutrition-day';
import { useIntegrationRequest } from '@/integrations/use-integration-request';
import { canEditDayMetric } from '@/nutrition/metric-entry-model';
import { MetricEntrySheet } from '@/nutrition/metric-entry-sheet';
import { metricDoneTicket, metricTicket, oneEach } from '@/nutrition/save-tickets';
import { useMetricEntry } from '@/nutrition/use-metric-entry';
import { ScrollHeaderScreen } from '@/navigation/scroll-header-screen';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { selectedRouteDate } from '@/history/navigation';
import { ReturnToHistoryDay } from '@/history/return-to-day';
import { metricsChartOrigin, ReturnToMetricChart } from '@/progress/metrics-chart-navigation';
import { useDomainDate } from '@/history/use-domain-date';
import { useMobileApi } from '@/api';
import { useMobileAuth } from '@/auth';
import { PullRefreshControl, LinkRow, AppText, BlockError, Button, Heading, InlineUnavailable, NoticeOutlet, ScrollScreen, Skeleton, SkeletonRows, Surface, spacing, useOwnlevelTheme } from '@/design-system';
import { NutritionDateSelector } from '@/nutrition/date-selector';
import { metricValue } from '@/nutrition/day-content';
import { displayNutritionDate, inputNutritionDate, nutritionToday, shiftNutritionDate } from '@/nutrition/day-format';
import { useNutritionDayResource } from '@/nutrition/day-resource';
import { DayWriteEditor } from '@/nutrition/day-write-editor';
import { canWriteDay } from '@/nutrition/day-write-model';
import { useDayWriteController } from '@/nutrition/use-day-write-controller';
import type { DayWriteController, DayWriteState } from '@/nutrition/day-write-controller';

/**
 * Progress → Métricas diarias (M5.2). A surface over the SAME exact-date read
 * (nutrition day → activity.metrics) and the SAME writer/editor as Nutrition.
 */
type OpenMetric = (data: MobileNutritionDayResponse, metric: NutritionDayMetric, initial?: number) => void;
const METRIC_REQUESTS = ['metric.log', 'water.log', 'steps.log', 'sleep.log'] as const;
const SYSTEM_KEYS = { 'water.log': 'water', 'steps.log': 'steps', 'sleep.log': 'sleep' } as const;

function MetricsDay({ autoEdit = false, date, today, onAutoEdit, onOpenMetric, onSelect, onServerToday, writes }: {
  onOpenMetric: OpenMetric;
  /** Home → Registrar: open today's metrics editor once it can be edited (M9.3A, B2). */
  autoEdit?: boolean; onAutoEdit?: () => void;
  date: string; today: string; onSelect: (date: string | null) => void; onServerToday: (today: string) => void;
  writes: { controller: DayWriteController; state: DayWriteState } | null;
}) {
  const { client } = useMobileApi();
  const { colors } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions();
  const origin = metricsChartOrigin(useLocalSearchParams());
  const router = useRouter();
  const { state, refresh } = useNutritionDayResource(client, date);
  const [selector, setSelector] = useState(false);
  const current = state.status === 'ready' ? state.current : state.status === 'unavailable' ? state.previous : undefined;
  const data = current?.data;
  const serverToday = data?.today ?? today;
  const reportedToday = data?.today;
  useEffect(() => { if (reportedToday) onServerToday(reportedToday); }, [reportedToday, onServerToday]);
  const previous = shiftNutritionDate(date, -1), next = shiftNutritionDate(date, 1);
  const future = date > serverToday;
  const editable = !!writes && writes.state.phase === 'idle' && !writes.state.intent && !writes.state.draft;
  const canAutoEdit = autoEdit && editable && !!data && date === serverToday && canWriteDay('metrics', data);
  useEffect(() => {
    if (!canAutoEdit || !data || !writes) return;
    onAutoEdit?.();
    writes.controller.open('metrics', data);
  }, [canAutoEdit, data, onAutoEdit, writes]);
  // From outside the app (F2.1). The metric is the one with that id or with that canonical system key, read for this day; a name is
  // never matched. Without exactly one editable match, the person picks in the day's editor.
  useIntegrationRequest(METRIC_REQUESTS, (request, stillOn) => {
    if (!stillOn(date, today)) return 'done';
    if (request.date !== date) { onSelect(request.date === serverToday ? null : request.date); return 'wait'; }
    if (!writes) return 'wait';
    const { phase, intent, draft } = writes.state;
    if (intent || draft || (phase !== 'idle' && phase !== 'loading')) return 'done';
    if (state.status === 'unavailable') return 'done';
    if (phase !== 'idle' || state.status !== 'ready' || !data || data.date !== date) return 'wait';
    if (data.activity.status !== 'ok' || !canWriteDay('metrics', data)) return 'done';
    const editableMetrics = data.activity.data.metrics.filter(m => canEditDayMetric(data, m));
    const matches = request.action === 'metric.log' ? editableMetrics.filter(m => m.id === request.params.metric)
      : editableMetrics.filter(m => m.systemKey === SYSTEM_KEYS[request.action] && (request.action !== 'sleep.log' || m.valueType === 'duration'));
    const metric = matches.length === 1 ? matches[0] : null;
    if (metric) onOpenMetric(data, metric, request.action === 'steps.log' ? request.params.total : request.action === 'sleep.log' ? request.params.minutes : undefined);
    else writes.controller.open('metrics', data);
    return 'done';
  });
  return <ScrollHeaderScreen title="Métricas diarias"><ScrollScreen testID="daily-metrics-screen" refreshControl={<PullRefreshControl
    onRefresh={() => refresh()} tintColor={colors.primary} />}>
    <View style={styles.header}>
      <ReturnToHistoryDay /><ReturnToMetricChart />
      {origin?.interval ? <AppText muted variant="caption">Recorrido del intervalo {inputNutritionDate(origin.interval.start)} – {inputNutritionDate(origin.interval.end)}. Consultá cada fecha; este día no representa el promedio.{date < origin.interval.start || date > origin.interval.end ? ' Estás fuera del intervalo del gráfico.' : ''}</AppText> : null}
      <AppText variant="footnote">{date === serverToday ? 'Hoy' : 'Métricas del día'}</AppText>
      <AppText accessibilityRole="header" variant="heading">{displayNutritionDate(date)}</AppText>
      <View style={styles.dates}>
        <Button accessibilityLabel="Día anterior" disabled={!previous} label="‹" onPress={() => { if (previous) onSelect(previous); }} variant="secondary" />
        <View style={styles.flex}><Button label="Elegir fecha" onPress={() => setSelector(true)} variant="secondary" /></View>
        <Button accessibilityLabel="Día siguiente" disabled={!next || date >= serverToday} label="›" onPress={() => { if (next) onSelect(next); }} variant="secondary" />
      </View>
      {date !== serverToday ? <Button label="Volver a hoy" onPress={() => onSelect(null)} variant="quiet" /> : null}
    </View>
    {writes?.state.intent && !writes.state.draft && !writes.state.background ? <Surface>
      <AppText variant="caption">{writes.state.message ?? 'Hay un cambio de métricas sin confirmar.'}</AppText>
      <Button label="Revisar intento guardado" onPress={() => writes.controller.showRecovery()} />
    </Surface> : null}
    {writes?.state.phase === 'blocked' && !writes.state.draft ? <Surface><AppText style={{ color: colors.danger }} variant="caption">{writes.state.message}</AppText></Surface> : null}
    {!data ? state.status === 'loading' ? <Skeleton label="Cargando las métricas de esta fecha" testID="daily-metrics-loading"><SkeletonRows count={3} card /></Skeleton>
      : <Surface><InlineUnavailable actionLabel="Reintentar" message="No pudimos cargar las métricas de esta fecha." onAction={() => void refresh()} /></Surface>
      : <>
        {state.status === 'unavailable' ? <BlockError message="No se pudo actualizar. Mostramos la última lectura confirmada." onRetry={() => void refresh()} /> : null}
        {future ? <Surface testID="daily-metrics-future"><AppText muted variant="caption">Sólo se pueden registrar métricas hasta hoy.</AppText></Surface> : null}
        {data.activity.status === 'unavailable' ? <BlockError message="Las métricas de esta fecha no están disponibles." onRetry={() => void refresh()} />
          : data.activity.data.metrics.length === 0 ? <Surface><AppText muted>No hay métricas disponibles para esta fecha.</AppText></Surface>
          : <Surface style={styles.list}>
            <Heading level={2}>Métricas</Heading>
            {origin && !data.activity.data.metrics.some(m => m.id === origin.metricId) ? <AppText muted>La métrica del gráfico no figura en la lectura de esta fecha. No se sustituye por otra.</AppText> : null}
            {data.activity.data.metrics.map(m => <View key={m.id} accessible={origin?.metricId === m.id} accessibilityState={{ selected: origin?.metricId === m.id }}
              accessibilityLabel={origin?.metricId === m.id ? `Métrica del gráfico, ${m.label}${m.isActive ? '' : ', archivada'}, ${metricValue(m, m.value)}${m.target !== null ? `. Objetivo actual: ${metricValue(m, m.target)}` : ''}` : undefined}
              style={[styles.metric, origin?.metricId === m.id && { borderLeftWidth: 2, borderColor: colors.primary, paddingLeft: spacing.sm }]} testID={`daily-metric-${m.id}`}>
              {origin?.metricId === m.id ? <AppText variant="caption" style={{ color: colors.primary }}>Métrica del gráfico</AppText> : null}
              <View style={[styles.row, fontScale > 1.3 && styles.stacked]}>
                <AppText style={styles.flex} variant="label">{m.label}{m.isActive ? '' : ' · archivada'}</AppText>
                <AppText numeric muted={m.value === null}>{metricValue(m, m.value)}</AppText>
              </View>
              {m.target !== null ? <AppText muted variant="caption">Objetivo actual: {metricValue(m, m.target)}</AppText> : null}
            </View>)}
            {!future && writes && canWriteDay('metrics', data) ? <Button label="Editar métricas" disabled={!editable}
              onPress={() => writes.controller.open('metrics', data)} /> : null}
          </Surface>}
      </>}
    {/* M5.3: the reusable definitions surface. This day re-reads on focus, so changes show on return. */}
    <LinkRow label="Administrar métricas" onPress={() => router.push('/settings/metrics')} />
    {selector ? <NutritionDateSelector date={date} onClose={() => setSelector(false)} onSelect={value => onSelect(value === serverToday ? null : value)} /> : null}
  </ScrollScreen></ScrollHeaderScreen>;
}

export function DailyMetricsScreen() {
  const { session } = useMobileAuth();
  const userId = session?.user.id ?? 'anonymous';
  return <DailyMetricsUserScreen key={userId} userId={userId} />;
}
function DailyMetricsUserScreen({ userId }: { userId: string }) {
  const params = useLocalSearchParams();
  const routeDate = selectedRouteDate(params);
  const router = useRouter();
  // Consumed once per screen: closing the editor must never reopen it.
  const [autoEditUsed, setAutoEditUsed] = useState(false);
  const autoEdit = params.editar === 'metricas' && !autoEditUsed;
  const consumeAutoEdit = useCallback(() => { setAutoEditUsed(true); router.setParams({ editar: undefined }); }, [router]);
  const { client } = useMobileApi();
  const [revision, setRevision] = useState(0);
  const invalidate = useCallback(() => setRevision(v => v + 1), []);
  const writes = useDayWriteController(client, userId, invalidate);
  const [today, setToday] = useState(() => nutritionToday()); // initial guess only; replaced by the server's today
  const [selected, setSelected] = useDomainDate(routeDate);
  const writeController = writes?.controller;
  // Entering the surface re-reads the shared persisted intent (Nutrition may have changed it).
  useFocusEffect(useCallback(() => { if (writeController) void writeController.resync(); }, [writeController]));
  const date = selected ?? today;
  const metricEntry = useMetricEntry(writeController, date);
  const [initial, setInitial] = useState<number>();
  const openEntry = metricEntry.open;
  const openMetric = useCallback<OpenMetric>((data, metric, value) => { setInitial(value); openEntry(data, metric); }, [openEntry]);
  const tickets = oneEach([writes && metricTicket(writes.controller, writes.state),
    metricEntry.notice && metricDoneTicket(metricEntry.notice, { disabled: !writes || !!writes.state.draft || writes.state.phase !== 'idle', onUndo: () => metricEntry.undoNotice(metricEntry.notice?.id), onClose: () => metricEntry.dismissNotice(metricEntry.notice?.id) })]);
  return <>
    <MetricsDay autoEdit={autoEdit && selected === null} key={`${userId}:${date}:${revision}`} onAutoEdit={consumeAutoEdit} onOpenMetric={openMetric} date={date} today={today} onSelect={setSelected} onServerToday={setToday} writes={writes} />
    <NoticeOutlet placement="tab" tickets={tickets} />
    {!writes?.state.draft || writes.state.background ? null : metricEntry.entry
      ? <MetricEntrySheet id={metricEntry.entry.id} initial={initial} controller={writes.controller} state={writes.state} onClose={metricEntry.close} />
      : <DayWriteEditor controller={writes.controller} state={writes.state} />}
  </>;
}
const styles = StyleSheet.create({
  header: { gap: spacing.sm },
  dates: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  list: { gap: spacing.md },
  metric: { gap: 2 },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
});
