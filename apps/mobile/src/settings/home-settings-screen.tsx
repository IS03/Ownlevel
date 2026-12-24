import { useState } from 'react';
import { Alert, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';

import { useMobileApi } from '@/api';
import { useMobileAuth } from '@/auth';
import { AppText, Button, LinkRow, Skeleton, SkeletonRows, brandTokens } from '@/design-system';
import {
  orderHomeMetrics, orderHomeModules, placeHomeMetrics, resetHome, showHomeMetric, showHomeModule, type HomeDensity, type HomeModule, type HomePreferences,
} from '@/home/home-preferences';
import { useHomePreferences, type HomePreferencesSnapshot, type HomePreferencesStore } from '@/home/home-preferences-storage';
import { COMPACT_MAX_FONT_SCALE } from '@/home/home-view';
import { activeDefinitions } from '@/metrics/definitions-model';
import { useMetricPresentations } from '@/metrics/presentation-provider';
import { hasMetricPresentation } from '@/metrics/presentation-resource';
import { EditorialExpansion, EditorialMove, EditorialRow, EditorialScreen, ScreenTitle } from './editorial';
import { SettingsSegmented } from './native-segmented';
import { SettingOrderList } from './order-list';
import { SettingSection, SettingToggle } from './setting-rows';

const { space } = brandTokens;

const MODULE_TITLES: Record<HomeModule, string> = {
  training: 'Entrenamiento', nutrition: 'Nutrición', supplements: 'Suplementos', week: 'Esta semana', metrics: 'Métricas', progress: 'Progreso',
};

/** "6 módulos", "4 de 6 módulos": what the Ajustes row says. */
export function homeSummary({ status, preferences }: HomePreferencesSnapshot): string {
  if (status === 'loading') return 'Cargando preferencias';
  if (status === 'unreadable') return 'No disponible ahora';
  const total = preferences.order.length, visible = total - preferences.hidden.length;
  return visible === total ? `${total} módulos` : `${visible} de ${total} módulos`;
}

type Props = { preferences: HomePreferences; store: HomePreferencesStore };

/** Turns a list into its order (handles to drag) and back. */
function OrderButton({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return <Button accessibilityLabel={active ? `Terminar de ordenar ${label}` : `Ordenar ${label}`} label={active ? 'Listo' : 'Ordenar'} onPress={onPress} variant="quiet" />;
}

function Modules({ onDragging, preferences, store }: Props & { onDragging: (dragging: boolean) => void }) {
  const [ordering, setOrdering] = useState(false);
  const { hidden, order } = preferences;
  return (
    <SettingSection action={<OrderButton active={ordering} label="módulos" onPress={() => setOrdering(!ordering)} />} title="Módulos">
      {ordering ? (
        <SettingOrderList items={order.map(id => ({ id, title: MODULE_TITLES[id] }))} onChange={ids => void store.update(current => orderHomeModules(current, ids))} onDragging={onDragging} testID="home-settings-modules" />
      ) : (
        <View testID="home-settings-modules">
          {order.map(module => (
            <View key={module} testID={`home-module-${module}`}>
              <SettingToggle label={`Mostrar ${MODULE_TITLES[module]} en Inicio`} onChange={visible => void store.update(current => showHomeModule(current, module, visible))} title={MODULE_TITLES[module]} value={!hidden.includes(module)} />
              {module === 'metrics' && !hidden.includes('metrics') ? <Metrics onDragging={onDragging} preferences={preferences} store={store} /> : null}
            </View>
          ))}
        </View>
      )}
      {hidden.includes('training') ? <AppText muted variant="footnote">Una sesión en curso se sigue viendo en Inicio.</AppText> : null}
    </SettingSection>
  );
}

/** Which metrics, inside their module: their names on the row, the switches below when it opens. */
function Metrics({ onDragging, preferences, store }: Props & { onDragging: (dragging: boolean) => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [ordering, setOrdering] = useState(false);
  const active = activeDefinitions(useMetricPresentations());
  const { client } = useMobileApi(), { session } = useMobileAuth();
  const known = hasMetricPresentation(client, session?.user.id);
  const metrics = orderHomeMetrics(active, preferences.metrics);
  const isVisible = (id: string) => !preferences.metrics?.hidden.includes(id);
  const names = metrics.filter(metric => isVisible(metric.id)).map(metric => metric.name).join(', ');
  return (
    <EditorialMove>
      <EditorialRow arrow="right" expanded={open} onPress={() => { setOpen(!open); setOrdering(false); }} title="Qué métricas">
        {metrics.length ? names || 'Ninguna' : undefined}
      </EditorialRow>
      {open ? (
        <EditorialExpansion testID="home-settings-metrics">
          {ordering ? (
            <SettingOrderList items={metrics.map(({ id, name }) => ({ id, title: name }))} onChange={ids => void store.update(current => placeHomeMetrics(current, active, ids))} onDragging={onDragging} testID="home-settings-metrics-order" />
          ) : metrics.map(metric => (
            <View key={metric.id} testID={`home-metric-${metric.id}`}>
              <SettingToggle label={`Mostrar ${metric.name} en Inicio`} onChange={value => void store.update(current => showHomeMetric(current, active, metric.id, value))} title={metric.name} value={isVisible(metric.id)} />
            </View>
          ))}
          {metrics.length > 1 ? <View style={{ alignItems: 'flex-start' }}><OrderButton active={ordering} label="métricas" onPress={() => setOrdering(!ordering)} /></View> : null}
          {metrics.length ? null : <AppText muted>{known ? 'No hay métricas activas para mostrar.' : 'Todavía no pudimos cargar tus métricas.'}</AppText>}
          <LinkRow label="Crear o archivar métricas" onPress={() => router.push('/settings/metrics')} />
        </EditorialExpansion>
      ) : null}
    </EditorialMove>
  );
}

const densities: { value: HomeDensity; label: string }[] = [{ value: 'comfortable', label: 'Cómoda' }, { value: 'compact', label: 'Compacta' }];

function Look({ preferences, store }: Props) {
  const { fontScale } = useWindowDimensions();
  const { density, privateCalories, privateMode } = preferences;
  return (
    <View style={{ gap: space.lg }}>
      <SettingSection title="Densidad">
        <SettingsSegmented accessibilityLabel="Densidad de Inicio" onChange={value => void store.update(current => ({ ...current, density: value }))} options={densities} value={density} />
        {fontScale > COMPACT_MAX_FONT_SCALE ? <AppText muted variant="footnote">Con tu tamaño de letra, Inicio usa siempre Cómoda.</AppText> : null}
      </SettingSection>
      <View>
        <SettingToggle detail="Oculta peso y medidas en Inicio; los ves tocando el ojo." onChange={value => void store.update(current => ({ ...current, privateMode: value }))} title="Modo privado" value={privateMode} />
        {privateMode ? <SettingToggle detail="También los macros y el balance." onChange={value => void store.update(current => ({ ...current, privateCalories: value }))} title="Incluir calorías" value={privateCalories} /> : null}
      </View>
    </View>
  );
}

export function HomeSettingsScreen() {
  const { session } = useMobileAuth();
  const { snapshot, store } = useHomePreferences(session?.user.id);
  const [dragging, setDragging] = useState(false);
  if (!store) return null;
  const { persistenceFailed, preferences, status } = snapshot;
  if (status !== 'ready') return (
    <EditorialScreen>
      <ScreenTitle>Inicio</ScreenTitle>
      {status === 'loading' ? <Skeleton label="Cargando tus preferencias de Inicio"><SkeletonRows count={6} /></Skeleton> : (
        <View style={{ alignItems: 'flex-start', gap: space.sm }} testID="home-settings-unreadable">
          <AppText>No pudimos leer tus preferencias en este dispositivo. No cambiamos nada.</AppText>
          <Button label="Reintentar" onPress={() => void store.load()} variant="quiet" />
        </View>
      )}
    </EditorialScreen>
  );
  const reset = () => Alert.alert('¿Restablecer Inicio?', 'Vuelven los módulos y las métricas en su orden original, la densidad cómoda y el modo privado apagado. Tus datos no cambian.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Restablecer', style: 'destructive', onPress: () => void store.update(resetHome) },
  ]);
  return (
    <EditorialScreen scrollEnabled={!dragging}>
      <ScreenTitle>Inicio</ScreenTitle>
      <Modules onDragging={setDragging} preferences={preferences} store={store} />
      <EditorialMove><Look preferences={preferences} store={store} /></EditorialMove>
      <EditorialMove>
        <View style={{ alignItems: 'flex-start', gap: space.sm }}>
          {persistenceFailed ? <AppText accessibilityLiveRegion="polite" muted variant="footnote">El cambio se ve, pero no pudimos guardarlo en este dispositivo.</AppText> : null}
          <Button label="Restablecer Inicio" onPress={reset} variant="destructive" />
        </View>
      </EditorialMove>
    </EditorialScreen>
  );
}
