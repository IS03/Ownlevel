import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { Alert, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { historyReturnParams } from '@/history/navigation';
import { ReturnToHistoryDay } from '@/history/return-to-day';
import { ReturnToExerciseChart, exerciseChartReturnHref } from '@/progress/exercise-navigation';
import { useMobileApi } from '@/api';
import type { MobileApiClient } from '@/api/client';
import { fetchSessionDetail, type SessionDetailDto, type SessionFinishedDto } from '@/api/active-session';
import { discardSession, type SessionDiscardedDto } from '@/api/training-history';
import type { MobileApiRequestResult } from '@/api/results';
import { AppText, BlockError, Button, ScrollScreen, SkeletonRows, SkeletonSection, SkeletonText, Surface, UnavailableState, brandTokens, spacing, useOwnlevelTheme } from '@/design-system';
import { compactHistoryDate } from './active-session-model';
import { readSessionSummary, type SessionSummaryLoader } from '@/api/session-summary';
import { loadSessionPresentation, peekHistorySession, readHistorySession, type SessionPresentation } from '@/api/history-session';
import { completedSessionModel } from './completed-session-model';
import { CompletedSessionView } from './completed-session-view';
import { ReadStateScreen } from './history-components';
import { useRead } from './use-read';
import { TrainingContextMenu } from './routine-context-menu';
import { RoutineSheetButton } from './routine-sheet-button';
import { trainingFeelingsApi } from '@/api/training-feelings';
import type { FeelingsPort } from '../../../../src/lib/mobile-api/training-feelings-journal';
import { RecordedTrainingFeelings } from './recorded-training-feelings';
import { useMobileAuth } from '@/auth';
import type { ExerciseConfigurationJournal } from '@/api/training-exercise-configuration';
import { useExerciseConfigurations } from './exercise-variant';

export type CompletedSessionApi = {
  presentation?: () => Promise<MobileApiRequestResult<SessionPresentation>>;
  feelings?: FeelingsPort['read'];
  summary?: SessionSummaryLoader;
  detail: (signal?: AbortSignal) => Promise<MobileApiRequestResult<SessionDetailDto>>;
  discard: (idempotencyKey: string) => Promise<MobileApiRequestResult<SessionDiscardedDto>>;
};
export function completedSessionApi(client: MobileApiClient, sessionId: string): CompletedSessionApi {
  return { presentation: () => readHistorySession(client, sessionId), feelings: trainingFeelingsApi(client, sessionId).read, summary: () => readSessionSummary(client, sessionId), detail: signal => fetchSessionDetail(client, sessionId, signal), discard: key => discardSession(client, sessionId, key) };
}
const newKey = () => typeof globalThis.crypto?.randomUUID === 'function' ? globalThis.crypto.randomUUID()
  : `discard-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/**
 * A closed session from server truth, with the Web historical actions:
 * correct (completed only) and discard (confirmed, idempotent, never a hard delete).
 */
export function CompletedSessionScreen({ api, sessionId, initialDetail, initialPresentation, finished = null, onHome, onTraining, configurations }: {
  api: CompletedSessionApi; sessionId: string; initialDetail?: SessionDetailDto; initialPresentation?: SessionPresentation; finished?: SessionFinishedDto | null;
  onHome: () => void; onTraining?: () => void;
  /** #367: optional variant answers, editable while the session is completed. */
  configurations?: ExerciseConfigurationJournal;
}) {
  const router = useRouter();
  const params = useLocalSearchParams();
  const origin = historyReturnParams(params);
  const sourceExerciseId = exerciseChartReturnHref(params)?.params.id;
  const navigation = useNavigation();
  const { colors } = useOwnlevelTheme();
  const { width, fontScale } = useWindowDimensions();
  const load = useCallback((signal: AbortSignal) => api.presentation ? api.presentation() : loadSessionPresentation(api, signal), [api]);
  // One coordinated presentation per focus; production reuses the bounded confirmed cache, invalidated by training writes.
  const { state, reload } = useRead(load, initialPresentation ?? (initialDetail ? { detail: initialDetail } : undefined), { loadOnMount: false });
  // D9: a long press on a row preloads this screen behind the preview. There, setting options throws (it would take the app down),
  // so the header is only set once the screen has been in front.
  const [shown, setShown] = useState(false);
  useFocusEffect(useCallback(() => { setShown(true); void reload(); }, [reload]));
  const [discarding, setDiscarding] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'danger' | 'warning' } | null>(null);
  // An unconfirmed discard is retried with the same key (exact replay, no second effect).
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [compactTitle, setCompactTitle] = useState(false);
  const headerSession = state.status === 'ready' ? state.data.detail.session : undefined;
  useLayoutEffect(() => {
    if (!shown) return;
    navigation.setOptions({ title: headerSession?.status === 'discarded' ? 'Sesión eliminada' : '', headerLargeTitleEnabled: false,
      headerTitle: () => headerSession?.status === 'discarded' ? <AppText variant="headline">Sesión eliminada</AppText> : compactTitle && headerSession ? <View accessible accessibilityLabel={`${headerSession.name}, ${headerSession.logDate.slice(8)}/${headerSession.logDate.slice(5, 7)}`} style={[styles.headerTitle, { maxWidth: width - 2 * (brandTokens.layout.minTouch + brandTokens.layout.screenPadding) }]}>
        <AppText variant="headline" numberOfLines={fontScale > 1.3 ? undefined : 1}>{headerSession.name}</AppText>
        <AppText muted numeric variant="caption">{headerSession.logDate.slice(8)}/{headerSession.logDate.slice(5, 7)}</AppText>
      </View> : null });
  }, [navigation, shown, compactTitle, headerSession, width, fontScale]);
  const returnHeader = <><ReturnToHistoryDay /><ReturnToExerciseChart /></>;
  if (state.status !== 'ready') return <ReadStateScreen header={returnHeader} state={state} onRetry={() => void reload()} testID="history-session" notFoundTitle="Sesión no disponible"
    loading={<><View><SkeletonText variant="largeTitle" width="64%" /><SkeletonText variant="subheadline" width="42%" /></View><SkeletonSection><SkeletonRows count={4} card /></SkeletonSection></>} />;
  const presentation = state.data, detail = presentation.detail;
  if (detail.session.status === 'in_progress') {
    return <ScrollScreen testID="history-session-in-progress">{returnHeader}<UnavailableState title="La sesión está en curso" description="Abrila para seguir entrenando o finalizarla."
      action={<Button label="Abrir sesión" onPress={() => router.replace(`/(tabs)/train/session/${sessionId}`)} />} /></ScrollScreen>;
  }
  const leave = () => { if (router.canGoBack()) router.back(); else router.replace('/(tabs)/train/history'); };
  const runDiscard = async () => {
    const idempotencyKey = pendingKey ?? newKey();
    setPendingKey(idempotencyKey);
    setDiscarding(true); setNotice(null);
    const result = await api.discard(idempotencyKey);
    setDiscarding(false);
    if (result.status === 'ok') { setPendingKey(null); leave(); return; }
    if (result.status === 'unavailable') {
      setNotice({ tone: 'warning', text: 'No pudimos confirmar si la sesión se eliminó. Volvé a intentarlo: no se elimina dos veces.' });
      void reload();
      return;
    }
    setPendingKey(null);
    if (result.status === 'conflict' && result.code === 'SESSION_DISCARDED') { leave(); return; }
    setNotice({ tone: 'danger', text: result.status === 'conflict' || result.status === 'validation' || result.status === 'not_found'
      ? result.message : 'Tu sesión expiró. Volvé a iniciar sesión.' });
    void reload();
  };
  const confirmDiscard = () => {
    const model = completedSessionModel(detail);
    Alert.alert('¿Eliminar esta sesión?', `${model.name}\n${[compactHistoryDate(model.logDate), model.duration].filter(Boolean).join(' · ')}\n` +
      `${model.completedSetCount} ${model.completedSetCount === 1 ? 'serie' : 'series'}. La sesión dejará de aparecer en historial, progreso, volumen, ` +
      'calendario y reportes. Tu rutina actual no se modificará.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar sesión', style: 'destructive', onPress: () => void runDiscard() },
    ]);
  };
  const correct = () => router.push(origin ? { pathname: '/(tabs)/train/correct/[id]', params: { id: sessionId, ...origin } } : `/(tabs)/train/correct/${sessionId}`);
  const completed = detail.session.status === 'completed';
  // HI5: Corregir and Eliminar live in the glass ••• (Eliminar destructive, same confirmation and idempotent discard).
  const menu = completed ? <>
    {Platform.OS === 'ios' ? <Stack.Toolbar placement="right"><Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="Opciones de la sesión" separateBackground disabled={discarding}>
      <Stack.Toolbar.MenuAction icon="pencil" onPress={correct}>Corregir sesión</Stack.Toolbar.MenuAction>
      <Stack.Toolbar.MenuAction icon="trash" destructive onPress={pendingKey ? () => void runDiscard() : confirmDiscard}>{pendingKey ? 'Reintentar eliminación' : 'Eliminar sesión'}</Stack.Toolbar.MenuAction>
    </Stack.Toolbar.Menu></Stack.Toolbar> : <Stack.Screen options={{ headerRight: () => <TrainingContextMenu width={44} name={completedSessionModel(detail).name} onOpen={() => undefined} disabled={discarding} openOnTap actions={[
      { label: 'Corregir sesión', symbol: 'pencil', onPress: correct }, { label: pendingKey ? 'Reintentar eliminación' : 'Eliminar sesión', onPress: pendingKey ? () => void runDiscard() : confirmDiscard, separated: true }]}>
      <RoutineSheetButton label="Opciones de la sesión" icon="more" disabled={discarding} onPress={() => undefined} />
    </TrainingContextMenu> }} />}
  </> : null;
  const actions = completed && (notice || pendingKey || discarding) ? <View style={styles.actions}>
    {notice ? <Surface accessibilityRole="alert"><AppText style={{ color: notice.tone === 'danger' ? colors.danger : colors.text }} variant="caption">{notice.text}</AppText></Surface> : null}
    {pendingKey || discarding ? <Button label={discarding ? 'Eliminando…' : 'Reintentar eliminación'} variant="quiet" disabled={discarding} onPress={() => void runDiscard()} /> : null}
  </View> : null;
  // #475: recorded feelings stay in the summary; variants move after the exercises, folded, through the same journal.
  return <>{menu}<CompletedSessionView onTitleVisibilityChange={setCompactTitle} initialExerciseId={sourceExerciseId} detail={detail} finished={finished} readSummary={api.summary} summaryRead={presentation.summary ?? null} onHome={onHome} onTraining={onTraining} actions={actions}
    extraSummary={<>
      {presentation.summary && presentation.summary.status !== 'ok' ? <BlockError message="La comparación con la última sesión no está disponible." onRetry={() => void reload()} testID="history-session-comparison-error" /> : null}
      {api.feelings ? <RecordedTrainingFeelings key={sessionId} result={presentation.feelings ?? { status: 'loading' }} read={api.feelings} session={detail.session} onRetry={() => void reload()} /> : null}
    </>}
    variants={configurations ? { journal: configurations, editable: completed && !discarding } : undefined}
    banner={<>{returnHeader}{state.stale ? <Surface><AppText muted variant="caption">No se pudo actualizar. Mostramos la última lectura confirmada.</AppText></Surface> : null}</>}
    onOpenExercise={exerciseId => router.push(`/(tabs)/train/history/exercise/${exerciseId}${detail.session.routineId ? `?routineId=${encodeURIComponent(detail.session.routineId)}` : ''}`)} /></>;
}

/** Route entry: /train/history/[id]. */
export function HistorySessionRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  const { client } = useMobileApi();
  const { session } = useMobileAuth();
  const router = useRouter();
  const id = typeof params.id === 'string' ? params.id : '';
  if (!client || !id) return <ReadStateScreen state={{ status: 'unavailable' }} onRetry={() => router.back()} testID="history-session" />;
  return <HistorySessionContent key={`${session?.user.id ?? 'signed-out'}:${id}`} client={client} sessionId={id} onHome={() => router.replace('/(tabs)/home')} />;
}
function HistorySessionContent({ client, sessionId, onHome }: { client: MobileApiClient; sessionId: string; onHome: () => void }) {
  // The comparison starts with the detail read, not after it.
  const api = useMemo(() => completedSessionApi(client, sessionId), [client, sessionId]);
  const initialPresentation = peekHistorySession(client, sessionId);
  const { session } = useMobileAuth();
  return session ? <HistorySessionWithVariants client={client} userId={session.user.id} api={api} sessionId={sessionId} onHome={onHome} initialPresentation={initialPresentation} />
    : <CompletedSessionScreen api={api} sessionId={sessionId} onHome={onHome} initialPresentation={initialPresentation} />;
}
function HistorySessionWithVariants({ client, userId, api, sessionId, onHome, initialPresentation }: { client: MobileApiClient; userId: string; api: CompletedSessionApi; sessionId: string; onHome: () => void; initialPresentation?: SessionPresentation }) {
  // Preloaded by a row preview, not yet shown: the variant journal resends an unconfirmed answer when it starts, so it waits.
  const [seen, setSeen] = useState(false);
  useFocusEffect(useCallback(() => { setSeen(true); }, []));
  const configurations = useExerciseConfigurations(client, userId, sessionId, seen);
  return <CompletedSessionScreen api={api} sessionId={sessionId} onHome={onHome} initialPresentation={initialPresentation} configurations={configurations} />;
}
const styles = StyleSheet.create({ headerTitle: { alignItems: 'center' }, actions: { gap: spacing.sm } });
