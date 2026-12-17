import { ScrollHeaderScreen } from '@/navigation/scroll-header-screen';
import { useCallback } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { fetchHistoryRange, historyHasActivity } from '@/api/history';
import type { MobileApiClient } from '@/api/client';
import { PullRefreshControl, LinkRow, AppText, BlockError, EmptyState, InlineUnavailable, ListRow, ScrollScreen, Separator, Skeleton, SkeletonRows, useOwnlevelTheme } from '@/design-system';
import { formatBodyDate } from '@/body/body-model';
import { useHistoryResource } from './use-history-resource';
import { historyDayHref } from './navigation';
import { displayNutritionDate } from '@/nutrition/day-format';
import { historyAreaLabels, historyStyles } from './history-presentation';

export function HistoryScreen() {
  const router = useRouter(), { colors } = useOwnlevelTheme();
  const read = useCallback((client: MobileApiClient, signal: AbortSignal) => fetchHistoryRange(client, undefined, signal), []);
  const { data, state, stale, refresh } = useHistoryResource('recent', read);
  const days = data?.days.filter(d => historyHasActivity(d) === true).reverse() ?? [];
  const partial = data && Object.values(data.availability).some(s => s === 'unavailable');
  return <ScrollHeaderScreen title="Historial"><ScrollScreen testID="global-history" refreshControl={<PullRefreshControl
    onRefresh={() => refresh()} tintColor={colors.primary} />}>
    <View style={historyStyles.caption}>
      <AppText muted variant="caption">RECORRIDO POR FECHA</AppText>

      <AppText muted>Los registros de cada día, juntos.</AppText>
      <AppText muted variant="footnote">Últimos 30 días{data ? ` · ${formatBodyDate(data.effectiveRange.from)} — ${formatBodyDate(data.effectiveRange.to)}` : ''}</AppText>
    </View>
    <View style={historyStyles.controls}>
      <LinkRow label="Calendario" onPress={() => router.push('/history/calendar')} />
      {data ? <LinkRow label="Abrir hoy" onPress={() => router.push(historyDayHref(data.today))} /> : null}
    </View>
    {!data ? state.status === 'loading' ? <Skeleton label="Cargando tu historial" testID="history-loading"><SkeletonRows count={4} /></Skeleton> : <InlineUnavailable message="No pudimos cargar el historial." actionLabel="Reintentar" onAction={() => void refresh()} /> : <>
      {stale ? <BlockError message="Mostramos la última lectura confirmada. No se pudo actualizar." onRetry={() => void refresh()} /> : null}
      {partial ? <BlockError message="Cobertura parcial: algunos dominios no están disponibles." onRetry={() => void refresh()} /> : null}
      {!days.length ? partial ? <AppText muted>No hay actividad confirmada en las fuentes disponibles.</AppText>
        : <EmptyState title="Sin actividad reciente" description="Podés explorar fechas anteriores en el calendario." /> : <View>{days.map(d =>
        <View key={d.date}>
          <Separator />
          <ListRow title={d.date === data.today ? 'Hoy · en curso' : displayNutritionDate(d.date)}
            subtitle={historyAreaLabels(d).join(' · ')}
            accessibilityLabel={`${formatBodyDate(d.date)}. ${historyAreaLabels(d).join(', ')}`}
            accessibilityHint="Abre los registros de esta fecha exacta."
            onPress={() => router.push(historyDayHref(d.date))} />
        </View>)}</View>}
    </>}
  </ScrollScreen></ScrollHeaderScreen>;
}
