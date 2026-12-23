import { useState } from 'react';
import { AccessibilityInfo, Alert, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';

import { useMobileApi } from '@/api';
import { useMobileAuth } from '@/auth';
import { AppText, Button, LinkRow, Skeleton, SkeletonRows, brandTokens } from '@/design-system';
import {
  moveHomeMetric, moveHomeModule, orderHomeMetrics, showHomeMetric, showHomeModule, type HomeDensity, type HomeModule, type HomePreferences,
} from '@/home/home-preferences';
import { useHomePreferences, type HomePreferencesSnapshot, type HomePreferencesStore } from '@/home/home-preferences-storage';
import { COMPACT_MAX_FONT_SCALE } from '@/home/home-view';
import { activeDefinitions } from '@/metrics/definitions-model';
import { useMetricPresentations } from '@/metrics/presentation-provider';
import { hasMetricPresentation } from '@/metrics/presentation-resource';
import { EditorialExpansion, EditorialMove, EditorialRow, EditorialScreen, ScreenTitle } from './editorial';
import { SettingsSegmented } from './native-segmented';
import { OrderedLine, SettingSection, SettingToggle } from './setting-rows';

const { space } = brandTokens;

const MODULE_COPY: Record<HomeModule, { title: string; detail: string }> = {
  training: { title: 'Entrenamiento', detail: 'Arrancar o ver lo de hoy' },
  nutrition: { title: 'Nutrición', detail: 'Calorías, proteína, agua y macros' },
  supplements: { title: 'Suplementos', detail: 'Aparece cuando cargás alguno' },
  week: { title: 'Esta semana', detail: 'Entrenos, nutrición y hábitos' },
  metrics: { title: 'Métricas', detail: 'Carga rápida del día' },
  progress: { title: 'Progreso', detail: 'Récords, peso y medidas' },
};

/** "6 módulos", "4 de 6 módulos": what the Ajustes row says. */
export function homeSummary({ status, preferences }: HomePreferencesSnapshot): string {
  if (status === 'loading') return 'Cargando preferencias';
  if (status === 'unreadable') return 'No disponible ahora';
  const total = preferences.order.length, visible = total - preferences.hidden.length;
  return visible === total ? `${total} módulos` : `${visible} de ${total} módulos`;
}

const announce = (title: string, position: number, total: number) => AccessibilityInfo.announceForAccessibility(`${title}, ${position} de ${total}`);

function Modules({ preferences, store }: { preferences: HomePreferences; store: HomePreferencesStore }) {
  const { hidden, nowRow, order } = preferences;
  const training = !hidden.includes('training');
  return (
    <SettingSection title="Módulos">
      <AppText muted>Elegí qué ves en Inicio y en qué orden.</AppText>
      <View testID="home-settings-modules">
        {order.map((module, index) => {
          const { detail, title } = MODULE_COPY[module];
          return (
            <OrderedLine key={module} detail={detail} first={index === 0} last={index === order.length - 1} testID={`home-module-${module}`} title={title} showLabel={`Mostrar ${title} en Inicio`} visible={!hidden.includes(module)}
              onMove={offset => { void store.update(current => moveHomeModule(current, module, offset)); announce(title, index + 1 + offset, order.length); }}
              onShow={visible => void store.update(current => showHomeModule(current, module, visible))} />
          );
        })}
      </View>
      <AppText muted variant="footnote">Si tenés una sesión en curso, siempre vas a poder volver a ella desde Inicio.</AppText>
      <SettingToggle title="Ahora" value={nowRow} disabled={!training} onChange={value => void store.update(current => ({ ...current, nowRow: value }))}
        detail={training ? 'Entrenamiento cambia según tu día: la sesión en curso, lo que ya hiciste o qué arrancar.' : 'Es parte de Entrenamiento, que está oculto.'} />
    </SettingSection>
  );
}

function Metrics({ preferences, store }: { preferences: HomePreferences; store: HomePreferencesStore }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const active = activeDefinitions(useMetricPresentations());
  const { client } = useMobileApi(), { session } = useMobileAuth();
  const known = hasMetricPresentation(client, session?.user.id);
  const metrics = orderHomeMetrics(active, preferences.metrics);
  const isVisible = (id: string) => !preferences.metrics?.hidden.includes(id);
  const visible = metrics.filter(metric => isVisible(metric.id)).length;
  return (
    <EditorialMove>
      <EditorialRow arrow="right" expanded={open} hint="Solo para Inicio. En Nutrición no cambia nada." onPress={() => setOpen(!open)} title="Métricas de Inicio">
        {metrics.length ? `${visible} de ${metrics.length}` : undefined}
      </EditorialRow>
      {open ? (
        <EditorialExpansion testID="home-settings-metrics">
          {metrics.map((metric, index) => (
            <OrderedLine key={metric.id} first={index === 0} last={index === metrics.length - 1} testID={`home-metric-${metric.id}`} title={metric.name} showLabel={`Mostrar ${metric.name} en Inicio`} visible={isVisible(metric.id)}
              onMove={offset => { void store.update(current => moveHomeMetric(current, active, metric.id, offset)); announce(metric.name, index + 1 + offset, metrics.length); }}
              onShow={value => void store.update(current => showHomeMetric(current, active, metric.id, value))} />
          ))}
          {metrics.length ? null : <AppText muted>{known ? 'No hay métricas activas para mostrar.' : 'Todavía no pudimos cargar tus métricas.'}</AppText>}
          <LinkRow label="Crear o archivar métricas" onPress={() => router.push('/settings/metrics')} />
        </EditorialExpansion>
      ) : null}
    </EditorialMove>
  );
}

const densities: { value: HomeDensity; label: string }[] = [{ value: 'comfortable', label: 'Cómoda' }, { value: 'compact', label: 'Compacta' }];

function Look({ preferences, store }: { preferences: HomePreferences; store: HomePreferencesStore }) {
  const { fontScale } = useWindowDimensions();
  const { density, privateCalories, privateMode } = preferences;
  return (
    <View style={{ gap: space.lg }}>
      <SettingSection title="Densidad">
        <SettingsSegmented accessibilityLabel="Densidad de Inicio" onChange={value => void store.update(current => ({ ...current, density: value }))} options={densities} value={density} />
        <AppText muted variant="footnote">
          {fontScale > COMPACT_MAX_FONT_SCALE ? 'Con tu tamaño de letra, Inicio usa siempre Cómoda para que nada se corte.' : 'Compacta deja menos espacio entre los datos. La letra y los botones no cambian.'}
        </AppText>
      </SettingSection>
      <SettingSection title="Modo privado">
        <SettingToggle title="Ocultar peso y medidas" value={privateMode} onChange={value => void store.update(current => ({ ...current, privateMode: value }))}
          detail="Se muestran con el ojo de Inicio y se vuelven a ocultar al salir." />
        <SettingToggle title="Ocultar también calorías" value={privateCalories} disabled={!privateMode} onChange={value => void store.update(current => ({ ...current, privateCalories: value }))}
          detail="Incluye macros y balance, que permiten calcularlas." />
        <AppText muted variant="footnote">Solo cubre lo que se ve en Inicio. Tus métricas las reconoce por el nombre y la unidad: revisá que no quede ninguna a la vista. Las otras pantallas no cambian y no reemplaza el bloqueo del teléfono.</AppText>
      </SettingSection>
    </View>
  );
}

export function HomeSettingsScreen() {
  const { session } = useMobileAuth();
  const { snapshot, store } = useHomePreferences(session?.user.id);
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
  const reset = () => Alert.alert('¿Restablecer Inicio?', 'Vuelve a como viene: todos los módulos y métricas en su orden original, «Ahora» prendido, densidad cómoda, y modo privado y balance apagados. Tus datos no cambian.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Restablecer', onPress: () => void store.reset() },
  ]);
  return (
    <EditorialScreen>
      <ScreenTitle>Inicio</ScreenTitle>
      <AppText muted>Se guarda en este dispositivo, solo para tu cuenta.</AppText>
      <Modules preferences={preferences} store={store} />
      <Metrics preferences={preferences} store={store} />
      <EditorialMove><Look preferences={preferences} store={store} /></EditorialMove>
      <EditorialMove>
        <SettingToggle title="Balance estimado" value={preferences.balance} onChange={value => void store.update(current => ({ ...current, balance: value }))}
          detail="En Nutrición, lo que comiste menos tu gasto estimado. Es una estimación." />
      </EditorialMove>
      <EditorialMove>
        <View style={{ alignItems: 'flex-start', gap: space.sm }}>
          {persistenceFailed ? <AppText accessibilityLiveRegion="polite" muted variant="footnote">El cambio se ve, pero no pudimos guardarlo en este dispositivo.</AppText> : null}
          <Button label="Restablecer Inicio" onPress={reset} variant="quiet" />
        </View>
      </EditorialMove>
    </EditorialScreen>
  );
}
