import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, RefreshControl, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { useMobileApi } from '@/api';
import { isDeniedRead } from '@/api/resource';
import { prefetchSessionSummary } from '@/api/session-summary';
import { useMobileAuth } from '@/auth';
import { markFirstData } from '@/entry/first-data';
import { useHomeMetricEntry } from './use-home-metric-entry';
import {
  AppText,
  Button,
  Heading,
  ScrollScreen,
  Skeleton,
  SkeletonRows,
  UnavailableState,
  useOwnlevelTheme,
  usePullRefresh,
} from '@/design-system';
import { useNutritionConfiguration } from '@/nutrition/config-provider';
import { newNutritionEntryRequest } from '@/nutrition/home-entry';
import { haptics } from '@/platform/haptics';
import { useNewSession } from '@/training/use-new-session';
import { useSessionStarter } from '@/training/use-session-starter';

import { useSupplementNutritionSync, useSupplementSurface } from '@/supplements/use-day';
import { HomeDashboard, type HomeNavigationTarget } from './home-dashboard';
import { useHomeResources } from './home-data';
import { homeDay } from './home-day';
import { homeLayout } from './home-layout';
import type { HomePreferences } from './home-preferences';
import { useHomePreferences } from './home-preferences-storage';
import { HomePullProvider, type PullReads } from './home-previous-week';
import type { HomeMealEntry } from './home-nutrition';
import type { HomeProgressTarget } from './home-progress';
import type { HomeRegisterTarget } from './home-register';
import { homeResource } from './home-resource';

const HOME_ROUTES = {
  nutrition: '/(tabs)/nutrition',
  progress: '/(tabs)/progress',
  settings: '/settings',
  'home-settings': '/settings/home',
} as const;

function HomeUnavailable({ onRetry }: { onRetry: () => void }) {
  return (
    <ScrollScreen safeAreaEdges={['top', 'left', 'right', 'bottom']} testID="home-unavailable">
      <View style={styles.unavailableHeader}>
        <View>
          <AppText muted variant="footnote">OWNLEVEL</AppText>
          <Heading>Inicio</Heading>
        </View>
      </View>
      <UnavailableState
        action={<Button accessibilityHint="Vuelve a consultar el resumen de Inicio" label="Reintentar" onPress={onRetry} />}
        description="Tus datos siguen seguros. Revisá la conexión e intentá nuevamente."
        title="No pudimos cargar Inicio"
      />
    </ScrollScreen>
  );
}

/** Google account photo carried by the Supabase session (no upload/storage in M9). */
function sessionAvatarUrl(metadata: Record<string, unknown> | undefined): string | null {
  const url = metadata?.avatar_url ?? metadata?.picture;
  return typeof url === 'string' && /^https:\/\//u.test(url) ? url : null;
}

/** The device is still saying how this account's Inicio is (milliseconds, and already read behind the splash): nothing is drawn or asked for yet. */
export function HomeScreen({ now }: { now?: () => Date }) {
  const { session } = useMobileAuth();
  const { snapshot, store } = useHomePreferences(session?.user.id);
  // A failed read is tried again each time Inicio is on screen (reading once is enough: it does nothing once ready).
  useFocusEffect(useCallback(() => { void store?.load(); }, [store]));
  if (snapshot.status === 'loading') return (
    <ScrollScreen safeAreaEdges={['top', 'left', 'right', 'bottom']} testID="home-hydrating">
      <Skeleton label="Cargando Inicio"><SkeletonRows count={4} /></Skeleton>
    </ScrollScreen>
  );
  // Unreadable: whether private mode was on is unknown, so Inicio opens covered; one tap shows it.
  const preferences = snapshot.status === 'unreadable' ? { ...snapshot.preferences, privateMode: true, privateCalories: true } : snapshot.preferences;
  // Keyed by account: neither its reads nor what it revealed outlive it.
  return <HydratedHome key={session?.user.id} now={now} preferences={preferences} />;
}

const currentTime = () => new Date();
/**
 * Private mode (D5): what the user asked to see is covered again as soon as Inicio stops being in front of them: another screen or
 * tab, the app switcher or the background (iOS passes through `inactive` before it takes the switcher's picture), or another
 * account. It covers what is drawn; it is not a lock.
 */
function useReveal() {
  const [revealed, setRevealed] = useState(false);
  const cover = useCallback(() => setRevealed(false), []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => { if (state !== 'active') cover(); });
    return () => subscription.remove();
  }, [cover]);
  useFocusEffect(useCallback(() => cover, [cover]));
  return { revealed, toggle: useCallback(() => { haptics.selection(); setRevealed(current => !current); }, []) };
}

function HydratedHome({ now = currentTime, preferences }: { now?: () => Date; preferences: HomePreferences }) {
  const { client } = useMobileApi();
  const { session } = useMobileAuth();
  const { colors } = useOwnlevelTheme();
  const router = useRouter();
  const resources = useHomeResources(client, now, preferences.hidden);
  const { refresh } = resources;
  const reveal = useReveal();
  // The week before, while it is the one on screen, is asked for again with the rest.
  const [pullReads] = useState<PullReads>(() => new Set());
  const pull = usePullRefresh(useCallback(() => Promise.all([refresh(), ...[...pullReads].map(read => read())]), [pullReads, refresh]));
  const configuration = useNutritionConfiguration(resources.invalidate);
  // Quick load of a daily metric right here (same sheet as Nutrición › Tu día).
  const metricEntry = useHomeMetricEntry(resources.invalidate);
  const openMetric = metricEntry.open;
  const { error: metricError, clearError: clearMetricError } = metricEntry;
  useEffect(() => { if (metricError) { Alert.alert('Métricas', metricError); clearMetricError(); } }, [metricError, clearMetricError]);

  const home = homeResource(resources.home.state);
  // Inicio's priority reads (summary and today) settled once: the native splash may go (#536).
  const firstSettled = resources.home.state.status !== 'loading' && resources.today.state.status !== 'loading';
  useEffect(() => { if (firstSettled) markFirstData(); }, [firstSettled]);
  const day = homeDay(now());
  // The supplements of today come from the one shared controller; a write that touched a meal makes Inicio read again.
  const supplements = useSupplementSurface(day.today);
  useSupplementNutritionSync(resources.invalidate);

  const navigate = useCallback((target: HomeNavigationTarget) => {
    haptics.selection();
    if (target === 'settings' || target === 'home-settings') router.push(HOME_ROUTES[target]);
    else router.navigate(HOME_ROUTES[target]);
  }, [router]);

  // "Arrancar rutina" / "+ Nueva sesión": the shared native sheet (same as Training). The start
  // flow owns verification, idempotency and conflicts; Home only follows the session it reports: its card comes from
  // /home. What else the session moves is read when Inicio is on screen again.
  const starter = useSessionStarter({ onSession: id => { resources.followSession(); router.push(`/(tabs)/train/session/${id}`); } });
  const newSession = useNewSession({ client, home, onCreateRoutine: () => router.push('/(tabs)/train/routines'), onRetryRoutines: () => { void refresh(); }, start: starter.start, today: day.today });

  const actions = useMemo(() => ({
    onConfigureNutrition: () => { if (configuration) configuration.controller.open(); },
    // Existing Nutrition flows, same as its "Agregar comida": a mano, rápido, alimento por cantidad.
    onMealEntry: (entry: HomeMealEntry) => {
      haptics.selection();
      router.navigate({ pathname: '/(tabs)/nutrition', params: entry === 'quick' ? { quick: 'all', entry: newNutritionEntryRequest() } : { add: entry, entry: newNutritionEntryRequest() } });
    },
    onOpenHabit: (metricId: string) => {
      haptics.selection();
      router.push({ pathname: '/(tabs)/progress/trends/metrics', params: { metric: metricId } });
    },
    onOpenCalories: (range?: { from: string; to: string }) => {
      haptics.selection();
      router.push({ pathname: '/(tabs)/progress/trends/nutrition', params: range ?? { from: day.weekStart, to: day.today } });
    },
    onOpenCompletedSession: (id: string) => { haptics.selection(); if (client) void prefetchSessionSummary(client, id); router.push({ pathname: '/(tabs)/train/history/[id]', params: { id } }); },
    onOpenDay: (date: string) => { haptics.selection(); router.push({ pathname: '/(tabs)/train/history', params: { date } }); },
    onOpenProgress: (target: HomeProgressTarget) => {
      haptics.selection();
      if (target.kind === 'body') {
        // A measure link carries the explicit range that contains its record (the Body route reads `from`/`to`, never `period`); every other body link is unchanged.
        const params = target.metric && target.from && target.to ? { metric: target.metric, from: target.from, to: target.to }
          : target.metric ? { metric: target.metric, period: target.period } : { period: target.period };
        router.push({ pathname: '/(tabs)/progress/trends/body', params });
      }
      else if (target.kind === 'training') router.push({ pathname: '/(tabs)/progress/trends/training', params: { period: target.period } });
      else router.push({ pathname: '/(tabs)/progress/trends/exercise/[id]', params: { id: target.exerciseId, period: target.period } });
    },
    onOpenSession: (id: string) => { haptics.selection(); router.push(`/(tabs)/train/session/${id}`); },
    onRegister: (target: HomeRegisterTarget) => {
      if(target.kind!=='metric'||!target.quick)haptics.selection();
      if (target.kind === 'metric') void openMetric(target.metric, target.date, target.quick);
      else router.push('/settings/metrics');
    },
  }), [client, configuration, day.today, day.weekStart, router, openMetric]);

  // A failed summary takes only its own blocks with it. The whole screen gives way when no other read has or may still get
  // something to show, and always after a denied read: nothing protected stays on screen behind a 401/403.
  if (!home.data && home.status === 'unavailable') {
    const others = resources.active.filter(read => read !== 'home').map(read => resources[read].state);
    const denied = [resources.home.state, ...others].some(isDeniedRead);
    if (denied || !others.some(state => state.status === 'loading' || homeResource<unknown>(state).data !== undefined)) return <HomeUnavailable onRetry={refresh} />;
  }

  return (
    <>
      <ScrollScreen
        refreshControl={
          <RefreshControl
            colors={[colors.primary]}
            onRefresh={pull.onRefresh}
            progressBackgroundColor={colors.surface}
            refreshing={pull.refreshing}
            testID="home-refresh-control"
            tintColor={colors.primary}
          />
        }
        // Blocks apply their own gutter (with the side insets) so the Nutrition band is full-bleed;
        // the bottom keeps the tab bar inset plus homeLayout.bottomExtra.
        contentContainerStyle={styles.content}
        safeAreaEdges={['bottom']}
        scrollEdge
        testID={home.data ? 'home-screen' : home.status === 'unavailable' ? 'home-partial' : 'home-loading'}
      >
        <HomePullProvider value={pullReads}><HomeDashboard
          {...actions}
          avatarUrl={sessionAvatarUrl(session?.user.user_metadata)}
          calories={homeResource(resources.calories.state)}
          habits={homeResource(resources.habits.state)}
          day={day}
          supplements={supplements}
          home={home}
          now={() => now().getTime()}
          onNavigate={navigate}
          onRefresh={refresh}
          onStartWorkout={newSession.open}
          preferences={preferences}
          revealed={reveal.revealed} onReveal={reveal.toggle}
          progressBody={homeResource(resources.progressBody.state)}
          progressRecords={homeResource(resources.progressRecords.state)}
          today={homeResource(resources.today.state)}
          metricDefinitions={metricEntry.definitions} metricBusyId={metricEntry.loading} metricsLocked={metricEntry.locked}
          training={homeResource(resources.training.state)}
        /></HomePullProvider>
      </ScrollScreen>
      {newSession.element}
      {starter.element}
      {metricEntry.element}
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: homeLayout.bottomExtra, paddingHorizontal: 0 },
  unavailableHeader: { justifyContent: 'center', minHeight: 64 },
});
