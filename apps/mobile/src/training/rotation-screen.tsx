import { AccessibilityInfo, View } from 'react-native';

import { useMobileApi } from '@/api';
import { useCachedRead } from '@/api/use-cached-read';
import { useMobileAuth } from '@/auth';
import { AppText, Button, InlineUnavailable, Skeleton, SkeletonRows, spacing } from '@/design-system';
import { homeResource } from '@/home/home-resource';
import { EditorialScreen, ScreenTitle } from '@/settings/editorial';
import { OrderedLine, SettingToggle } from '@/settings/setting-rows';

import { enableRotation, moveInRotation, rotationRoutines, skipInRotation } from './rotation';
import { useRotation, type RotationSnapshot } from './rotation-storage';
import { loadRoutines } from './routines-read';

/** "Apagada", "4 rutinas", "3 de 4 rutinas": what the row of Rutinas says. */
export function rotationSummary({ preferences, status }: RotationSnapshot, active: readonly { id: string }[]): string {
  if (status === 'loading') return '';
  if (status === 'unreadable') return 'No disponible ahora';
  if (!preferences.enabled) return 'Apagada';
  const included = active.filter(routine => !preferences.skipped.includes(routine.id)).length;
  const total = `${active.length} ${active.length === 1 ? 'rutina' : 'rutinas'}`;
  return included === active.length ? total : `${included} de ${total}`;
}

/** Entrenar › Rutinas › Rotación. Same reading as Rutinas (no request of its own) and one line per routine. */
export function RotationScreen() {
  const { client } = useMobileApi();
  const { session } = useMobileAuth();
  const { snapshot, store } = useRotation(session?.user.id);
  const { refresh, state } = useCachedRead(client, 'training', 'routines', loadRoutines);
  if (!store) return null;
  const read = homeResource(state);
  const routines = read.data?.routines;
  const active = routines?.status === 'ok' ? routines.data.filter(routine => routine.isActive) : null;
  const { persistenceFailed, preferences: rotation, status } = snapshot;
  const loading = status === 'loading' || (!active && read.status === 'loading');
  const ordered = rotationRoutines(active ?? [], rotation);

  return (
    <EditorialScreen>
      <ScreenTitle>Rotación</ScreenTitle>
      <AppText muted>Poné tus rutinas en orden y te mostramos cuál sigue. Se guarda en este dispositivo, solo para tu cuenta.</AppText>
      {loading ? <Skeleton label="Cargando tu rotación"><SkeletonRows count={4} /></Skeleton>
        : status === 'unreadable' ? (
          <View style={{ alignItems: 'flex-start', gap: spacing.md }} testID="rotation-unreadable">
            <AppText>No pudimos leer tu rotación en este dispositivo. No cambiamos nada.</AppText>
            <Button label="Reintentar" onPress={() => void store.load()} variant="quiet" />
          </View>
        ) : !active ? <InlineUnavailable actionLabel="Reintentar" message="No pudimos cargar tus rutinas." onAction={() => void refresh()} />
          : (
            <View style={{ gap: spacing.md }}>
              {read.status === 'unavailable' ? <InlineUnavailable actionLabel="Reintentar" message="No se pudo actualizar. Mostramos la última lectura confirmada." onAction={() => void refresh()} /> : null}
              <View>
                <SettingToggle title="Usar rotación" value={rotation.enabled} onChange={value => void store.update(current => enableRotation(current, active, value))}
                  detail="Al terminar una de estas rutinas, te mostramos cuál sigue. Siempre podés hacer otra." />
                {rotation.enabled ? ordered.map((routine, index) => (
                  <OrderedLine key={routine.id} first={index === 0} last={index === ordered.length - 1} title={routine.name} testID={`rotation-routine-${routine.id}`}
                    showLabel={`Incluir ${routine.name} en la rotación`} visible={!rotation.skipped.includes(routine.id)}
                    onMove={offset => {
                      void store.update(current => moveInRotation(current, active, routine.id, offset));
                      AccessibilityInfo.announceForAccessibility(`${routine.name}, ${index + 1 + offset} de ${ordered.length}`);
                    }}
                    onShow={included => void store.update(current => skipInRotation(current, routine.id, !included))} />
                )) : null}
              </View>
              {rotation.enabled ? <AppText muted variant="footnote">{!ordered.length ? 'No tenés rutinas activas para rotar.'
                : ordered.every(routine => rotation.skipped.includes(routine.id)) ? 'Están todas salteadas, así que no hay una que siga.'
                  : 'Seguimos desde la última rutina que terminaste. Las apagadas se saltean y una sesión libre no mueve el orden.'}</AppText> : null}
              {persistenceFailed ? <AppText accessibilityLiveRegion="polite" muted variant="footnote">El cambio se ve, pero no pudimos guardarlo en este dispositivo.</AppText> : null}
            </View>
          )}
    </EditorialScreen>
  );
}
