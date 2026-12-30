import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMobileApi } from '@/api';
import { confirmedReads } from '@/api/confirmed-read-cache';
import type { MobileNutritionDayResponse, NutritionDayMetric } from '@/api/nutrition-day';
import { useMobileAuth } from '@/auth';
import { nutritionToday } from '@/nutrition/day-format';
import { nutritionDayRead } from '@/nutrition/day-resource';
import type { DayWriteController } from '@/nutrition/day-write-controller';
import { MetricEntrySheet } from '@/nutrition/metric-entry-sheet';
import {
  canEditDayMetric,
  findDayMetric,
  sameMetricTimestamp,
} from '@/nutrition/metric-entry-model';
import { metricDoneTicket, metricTicket, oneEach, plainTicket } from '@/nutrition/save-tickets';
import { useDayWriteController } from '@/nutrition/use-day-write-controller';
import { METRIC_NOTICE_MS, NOTICE_SCREEN_READER_MS, dayWriteInFlight, useMetricEntry, useScreenReader } from '@/nutrition/use-metric-entry';
import { useMetricPresentations } from '@/metrics/presentation-provider';
import { triggerMetricHaptic } from '@/platform/haptics';
import { NutritionToast } from '@/nutrition/nutrition-toast';
import { NoticeOutlet } from '@/design-system';
import { subscribeMetricDefinitionsChanged } from '@/metrics/presentation-resource';
import { homeMetricIcon } from './home-metric-icons';
export type QuickMetricTap = {
  value: number | null;
  updatedAt: string | null;
  definitionUpdatedAt?: string;
  portion: number;
  date: string;
};

type Opening = { date: string; metric: NutritionDayMetric; controller: DayWriteController };

export function useHomeMetricEntry(onSaved: () => void) {
  const definitions = useMetricPresentations();
  const { client } = useMobileApi();
  const { session } = useMobileAuth();
  // Keep the controller and any open draft when the Home refresh callback changes.
  const saved = useRef(onSaved);
  useEffect(() => {
    saved.current = onSaved;
  }, [onSaved]);
  const invalidate = useCallback(() => saved.current(), []);
  const writes = useDayWriteController(
    client,
    session?.user.id ?? 'anonymous',
    invalidate,
  );
  useEffect(() => {
    if (client && session?.user.id)
      return subscribeMetricDefinitionsChanged(
        client,
        session.user.id,
        invalidate,
      );
  }, [client, session?.user.id, invalidate]);
  const [today, setToday] = useState(() => nutritionToday());
  const entry = useMetricEntry(writes?.controller, today);
  const opening = useRef<Opening | null>(null);
  const [preparing, setPreparing] = useState<{ opening: Opening; error?: string; changed?: boolean } | null>(null);
  const quickFlight = useRef<Opening | null>(null);
  const [quickPending, setQuickPending] = useState<Opening | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quickNotice, setQuickNotice] = useState<string | null>(null);
  const screenReader = useScreenReader();
  const controller = writes?.controller;
  useLayoutEffect(() => () => {
    opening.current = null;
    quickFlight.current = null;
  }, [controller]);
  useEffect(() => {
    if (quickNotice) {
      const t = setTimeout(() => setQuickNotice(null), screenReader ? NOTICE_SCREEN_READER_MS : METRIC_NOTICE_MS);
      return () => clearTimeout(t);
    }
  }, [quickNotice, screenReader]);

  const prepare = (request: Opening, retry = false) => {
    if (!client || opening.current !== request) return;
    const { date, metric: shown } = request;
    const cache = confirmedReads(client);
    const day = nutritionDayRead(client, date);
    const cached = cache.freshConfirmation(day)?.data;
    const cachedMetric = cached && findDayMetric(cached, shown.id);
    const eligible = cached && cached.date === date && cachedMetric && canEditDayMetric(cached, cachedMetric) &&
      cachedMetric.valueType === shown.valueType && cachedMetric.unit === shown.unit && cachedMetric.value === shown.value &&
      sameMetricTimestamp(shown.updatedAt, cachedMetric.updatedAt) && sameMetricTimestamp(shown.definitionUpdatedAt, cachedMetric.definitionUpdatedAt);
    const finish = (data: MobileNutritionDayResponse | undefined) => {
      if (opening.current !== request) return;
      if (date !== nutritionToday()) {
        opening.current = null;
        setPreparing(null);
        return;
      }
      const metric = data && findDayMetric(data, shown.id);
      let problem: string | undefined;
      if (!data || data.date !== date || data.activity.status !== 'ok') problem = 'No pudimos confirmar el valor. Probá de nuevo.';
      else if (!metric || metric.valueType !== shown.valueType || metric.unit !== shown.unit) {
        setPreparing({ opening: request, error: 'Esta métrica cambió. Cerrá la carga y volvé a abrirla desde Inicio.', changed: true });
        invalidate();
        return;
      } else if (!canEditDayMetric(data, metric)) problem = 'Este día no se puede editar desde acá.';
      else {
        entry.open(data, metric);
        if (request.controller.getSnapshot().draft?.baseline === data) {
          opening.current = null;
          setPreparing(null);
          return;
        }
        problem = 'No pudimos abrir esta métrica. Probá de nuevo.';
      }
      setPreparing({ opening: request, error: problem });
    };
    if (eligible && !retry) {
      finish(cached);
      return;
    }
    setPreparing({ opening: request });
    void cache.ensure(day, retry || cached ? 'manual' : 'initial')
      .then(() => finish(cache.freshConfirmation(day)?.data));
  };

  const open = async (shown: NutritionDayMetric, date: string, quick?: QuickMetricTap) => {
    const state = controller?.getSnapshot();
    if (!client || !controller || quickFlight.current || state?.phase !== 'idle' || state.intent || state.draft) return;
    if (date !== nutritionToday()) {
      setError('Cambió el día. Volvé a tocar la métrica.');
      invalidate();
      return;
    }
    const request = { date, metric: shown, controller };
    if (quick && opening.current?.date === date) return;
    setToday(date);
    setError(null);
    setQuickNotice(null);
    if (!quick) {
      opening.current = request;
      prepare(request);
      return;
    }

    quickFlight.current = request;
    setQuickPending(request);
    try {
      const cache = confirmedReads(client);
      const day = nutritionDayRead(client, date);
      const cached = cache.freshConfirmation(day)?.data;
      const cachedMetric = cached && findDayMetric(cached, shown.id);
      if (!cached || !cachedMetric || !canEditDayMetric(cached, cachedMetric) || day.resource.isRefreshing()) await cache.ensure(day, 'manual');
      if (quickFlight.current !== request || date !== nutritionToday()) return;
      const data = cache.freshConfirmation(day)?.data;
      const metric = data && findDayMetric(data, shown.id);
      if (!data || data.date !== date || !metric) {
        setError('No pudimos abrir esta métrica. Probá de nuevo.');
        return;
      }
      if (!canEditDayMetric(data, metric)) {
        setError('Este día no se puede editar desde acá.');
        return;
      }
      const definition = definitions.find(d => d.id === shown.id);
      if (
        quick.date !== date ||
        quick.value !== metric.value ||
        !sameMetricTimestamp(quick.updatedAt, metric.updatedAt) ||
        (quick.definitionUpdatedAt && !sameMetricTimestamp(quick.definitionUpdatedAt, metric.definitionUpdatedAt)) ||
        definition?.quickValue !== quick.portion ||
        definition.valueType !== metric.valueType ||
        definition.unit !== metric.unit
      ) {
        setQuickNotice('El valor cambió en otro lado. Actualizamos lo que llevás hoy; volvé a tocar para sumar.');
        if (data === cached) void cache.ensure(day, 'manual');
        invalidate();
        return;
      }
      triggerMetricHaptic();
      const accepted = await entry.quick(data, metric, quick.portion);
      if (quickFlight.current !== request) return;
      if (!accepted) setQuickNotice('No pudimos sumar esa porción. Mantené apretado para cargar otro valor.');
      if (controller.getSnapshot().phase === 'conflict') {
        controller.close();
        invalidate();
        setQuickNotice('El valor cambió en otro lado. Actualizamos lo que llevás hoy; no volvimos a sumar.');
      }
    } finally {
      if (quickFlight.current === request) {
        quickFlight.current = null;
        setQuickPending(null);
      }
    }
  };
  const state = writes?.state;
  const waiting = preparing && preparing.opening.controller === controller && preparing.opening.date === nutritionToday() ? preparing : null;
  const selection = waiting?.opening;
  const activeId = entry.entry && state?.draft && !state.background ? entry.entry.id : selection?.metric.id;
  const tickets = oneEach([
    entry.undoing && dayWriteInFlight(state) ? plainTicket('metric', 'pending', 'Deshaciendo…', { testID: 'nutrition-metric-notice' })
      : writes && metricTicket(writes.controller, writes.state),
    entry.notice && metricDoneTicket(entry.notice, {
      disabled: !!state?.draft || state?.phase !== 'idle',
      onUndo: () => entry.undoNotice(entry.notice?.id),
      onClose: () => entry.dismissNotice(entry.notice?.id),
    }),
  ]);
  const element = (
    <>
      {writes && activeId ? (
        <MetricEntrySheet
          key={entry.entry?.date ?? selection?.date}
          id={activeId}
          controller={writes.controller}
          state={writes.state}
          reserveBody
          preparation={waiting && selection ? {
            date: selection.date,
            metric: { ...selection.metric, icon: homeMetricIcon(selection.metric.systemKey, definitions.find(d => d.id === activeId)?.icon) },
            error: waiting.error,
            onRetry: waiting.changed ? undefined : () => prepare(selection, true),
            onDismissStart: () => {
              if (opening.current === selection) opening.current = null;
            },
          } : undefined}
          onClose={selection ? () => setPreparing(current => current?.opening === selection ? null : current) : entry.close}
        />
      ) : null}
      <NoticeOutlet placement="tab" tickets={tickets}>
        {quickNotice ? (
          <NutritionToast
            message={quickNotice}
            onClose={() => setQuickNotice(null)}
          />
        ) : null}
        {/* Kept from before, or left by an undo: what this screen sent itself is told by the capsule. */}
        {!entry.entry &&
        state &&
        !state.background &&
        ['uncertain', 'confirmed', 'blocked', 'conflict'].includes(state.phase) &&
        !dayWriteInFlight(state) &&
        writes ? (
          <NutritionToast
            message={
              state.phase === 'conflict'
                ? 'El valor cambió. Revisá cómo quedó antes de seguir.'
                : 'Tu cambio sigue acá. Comprobá si se guardó.'
            }
            action={{
              label: state.phase === 'conflict' ? 'Revisar' : 'Comprobar',
              accessibilityLabel: 'Comprobar cambio de métrica',
              onPress: () => {
                if (state.phase === 'conflict') {
                  writes.controller.close();
                  invalidate();
                } else void writes.controller.recover();
              },
            }}
          />
        ) : null}
      </NoticeOutlet>
    </>
  );
  const clearError = useCallback(() => setError(null), []);
  const intent = state?.intent?.intent;
  const pendingId =
    (quickPending && quickPending.controller === controller ? quickPending.metric.id : null) ??
    (intent?.operation === 'metrics' && intent.changes.length === 1
      ? intent.changes[0].metricId
      : null);
  return {
    open,
    loading: pendingId,
    locked:
      !writes ||
      !!pendingId ||
      !!waiting ||
      (!!state && (state.phase !== 'idle' || !!state.draft || !!state.intent)),
    definitions,
    error,
    clearError,
    element,
  };
}
