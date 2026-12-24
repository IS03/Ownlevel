import { useCallback, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchRoutineDetail, useApiResource, useMobileApi } from '@/api';
import type { RoutineDetail } from '@/api/routine-editor';
import { isDeniedRead } from '@/api/resource';
import { AppText, BlockError, Button, InlineUnavailable, LinkRow, LoadedFade, Separator, Skeleton, SkeletonRows, brandTokens, spacing, useOwnlevelTheme } from '@/design-system';
import { ScrollBottomBackdrop } from '@/design-system/scroll-bottom-backdrop';
import { formatDuration } from '@/home/format';
import { homeResource } from '@/home/home-resource';
import { ScreenTitle } from '@/settings/editorial';

import { estimatedDuration, handedRoutine, preparedExercise } from './prepare-session';
import { recentSessions } from './recent-sessions';
import { useSessionStarter } from './use-session-starter';

/**
 * Optional look at a routine before starting it (Entrenamiento 2.0, idea 5). «Empezar» never waits for the reading: loading, failed or
 * without targets it is there. Only a routine confirmed as archived or gone cannot be started.
 */
export function PrepareSessionScreen() {
  const params = useLocalSearchParams<{ id: string; name?: string; from?: string }>(), id = typeof params.id === 'string' ? params.id : '';
  const fromRoutine = params.from === 'routine';
  const { client } = useMobileApi(), { colors } = useOwnlevelTheme(), router = useRouter(), insets = useSafeAreaInsets();
  const [handed] = useState(() => fromRoutine ? handedRoutine(client, id) : null);
  // Read once, when it opens: the estimate does not move under the reader.
  const [duration] = useState(() => estimatedDuration(recentSessions(client) ?? [], id));
  const [footer, setFooter] = useState<number>(brandTokens.layout.buttonHeight);
  const load = useCallback((signal: AbortSignal) => client && id ? fetchRoutineDetail(client, id, signal)
    : Promise.resolve({ status: 'unavailable' as const, reason: 'invalid_response' as const, meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' as const } }), [client, id]);
  const { state, refresh } = useApiResource(load, { enabled: !handed });
  const starter = useSessionStarter({ onSession: sessionId => router.replace(`/(tabs)/train/session/${sessionId}`) });

  const read = homeResource(state), denied = isDeniedRead(state);
  const loaded = denied ? undefined : read.data;
  const detail = handed ?? (loaded?.kind === 'detail' ? loaded.detail : null);
  const gone = loaded?.kind === 'not_found', archived = detail?.routine.isActive === false;
  const name = detail?.routine.name ?? params.name;
  // As in the routine: NativeTabs already counts its bar in the iOS safe area.
  const bottom = Platform.OS === 'ios' ? insets.bottom + spacing.sm : insets.bottom + brandTokens.layout.tabBarHeight + spacing.lg;
  return <>
    <ScrollView contentInsetAdjustmentBehavior="automatic" showsVerticalScrollIndicator={false} style={{ flex: 1, backgroundColor: colors.background }} testID="prepare-session"
      contentContainerStyle={[styles.content, { paddingBottom: footer + spacing.xxl + (Platform.OS === 'ios' ? spacing.sm : bottom) }]}>
      <ScreenTitle>Preparar sesión</ScreenTitle>
      {name ? <AppText accessibilityRole="header" variant="title2">{name}</AppText> : null}
      {duration ? <Duration {...duration} /> : null}
      {gone || archived ? <AppText testID="prepare-gone">{gone ? 'Esta rutina ya no está disponible.' : 'Esta rutina está archivada. Restaurala para volver a empezarla.'}</AppText> : null}
      {!detail && !gone && read.status !== 'loading' ? denied ? <InlineUnavailable message="Necesitás iniciar sesión de nuevo para ver los ejercicios." />
        : <BlockError message="No pudimos cargar los ejercicios. Podés empezar igual." onRetry={() => void refresh()} testID="prepare-unavailable" /> : null}
      <LoadedFade loading={!detail && !gone && read.status === 'loading'} placeholder={<Skeleton label="Cargando los ejercicios"><SkeletonRows count={5} /></Skeleton>}>
        {detail ? <Exercises items={detail.items} /> : null}
      </LoadedFade>
      {detail && !fromRoutine ? <LinkRow label="Ver la rutina" onPress={() => router.push(`/(tabs)/train/routines/${id}`)} /> : null}
    </ScrollView>
    {gone || archived ? null : <><ScrollBottomBackdrop inset={bottom + footer} /><View onLayout={event => setFooter(event.nativeEvent.layout.height)} style={[styles.footer, { bottom }]}>
      <Button icon="play" label="Empezar" accessibilityHint={name ? `Empieza ${name}` : undefined} onPress={() => starter.start({ routineId: id })} />
    </View></>}
    {starter.element}
  </>;
}

function Duration({ milliseconds, sessions }: { milliseconds: number; sessions: number }) {
  const stacked = useWindowDimensions().fontScale > 1.3;
  const value = formatDuration(milliseconds)!, basis = `Mediana de tus últimas ${sessions} sesiones de esta rutina`;
  return <View accessible accessibilityLabel={`Duración estimada: ${value}. ${basis}`} testID="prepare-duration" style={styles.group}>
    <View style={stacked ? null : styles.pair}><AppText variant="headline">Duración estimada</AppText><AppText numeric variant="headline">{value}</AppText></View>
    <AppText muted numeric variant="footnote">{basis}</AppText>
  </View>;
}

function Exercises({ items }: { items: RoutineDetail['items'] }) {
  if (!items.length) return <AppText muted>Esta rutina todavía no tiene ejercicios. Podés sumarlos durante la sesión.</AppText>;
  return <View>
    <AppText accessibilityRole="header" variant="title2">Ejercicios</AppText>
    {items.map((item, index) => {
      const { goal, identity, sets, spoken } = preparedExercise(item);
      return <View key={item.routineExerciseId}>
        {index ? <Separator /> : null}
        <View accessible accessibilityLabel={`${index + 1}. ${spoken}${item.exercise.isActive ? '' : '. Ejercicio archivado'}`} style={styles.exercise} testID={`prepare-exercise-${item.routineExerciseId}`}>
          <AppText variant="headline">{item.exercise.name}</AppText>
          {identity ? <AppText muted variant="footnote">{identity}</AppText> : null}
          <AppText numeric variant="subheadline">{sets}</AppText>
          <AppText muted numeric variant="subheadline">{goal === 'Sin objetivo' ? goal : `Objetivo: ${goal}`}</AppText>
          {item.exercise.isActive ? null : <AppText muted variant="footnote">Ejercicio archivado</AppText>}
        </View>
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  content: { gap: spacing.xl, padding: spacing.lg },
  exercise: { gap: spacing.xs, paddingVertical: spacing.md },
  footer: { left: spacing.lg, position: 'absolute', right: spacing.lg },
  group: { gap: spacing.xs },
  pair: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' },
});
