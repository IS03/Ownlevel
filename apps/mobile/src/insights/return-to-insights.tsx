import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { LinkRow } from '@/design-system';
import { insightsReturnHref, progressOriginParams } from './navigation';
import { insideProgress, useInProgressStack } from './insights-router';

/** Only on a route opened from Insights. The other tab's back button goes through its own stack, not back here. */
export function ReturnToInsights() {
  const params = useLocalSearchParams(), router = useRouter();
  const inProgressStack = useInProgressStack();
  const href = insightsReturnHref(params);
  if (!href) return null;
  const label = href.pathname === '/(tabs)/train/insights/period-nutrition' ? 'Volver a las comidas del período' : 'Volver a Comparaciones';
  const from = params.insightsDayContextFrom;
  if (href.pathname === '/(tabs)/train/insights' && (from === 'train' || from === 'progress')) {
    const routine = params.insightsDayContextRoutine;
    const destination = typeof routine === 'string' && routine.length > 0 && routine.length <= 128
      ? { ...href, params: { ...href.params, routine } } : href;
    const navigate = () => router.navigate(insideProgress(destination, from === 'progress'));
    return from === 'progress' && inProgressStack
      ? <ReturnToProgressDayContext onFallback={navigate} />
      : <LinkRow kind="back" label={label} onPress={navigate} />;
  }
  const fromProgress = inProgressStack || !!progressOriginParams(params).fromProgress;
  return <LinkRow kind="back" label={label} onPress={() => router.navigate(insideProgress(href, fromProgress))} />;
}

function ReturnToProgressDayContext({ onFallback }: { onFallback: () => void }) {
  const navigation = useNavigation();
  return <LinkRow kind="back" label="Volver a Comparaciones" onPress={() => {
    const state = navigation.getState();
    const current = state?.routes[state.index]?.name;
    // The existing route keeps its exact params and scroll position when only the trend is popped.
    if (state?.type === 'stack' && (current === 'trends/metrics' || current === 'trends/body') && state.routes[state.index - 1]?.name === 'insights/index') {
      navigation.goBack();
    } else onFallback();
  }} />;
}
