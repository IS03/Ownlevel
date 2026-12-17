import { ScrollHeaderScreen } from '@/navigation/scroll-header-screen';
import { ReturnToProgress } from './return-to-progress';
import { useCallback } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useMobileApi } from '@/api';
import type { MobileApiClient } from '@/api/client';
import { fetchInsightsFeelings } from '@/api/performance-insights';
import { PullRefreshControl, Button, UnavailableState, brandTokens, spacing, useOwnlevelTheme, BlockError, Skeleton, SkeletonRows, SkeletonSection } from '@/design-system';
import { useProgressResource } from '@/progress/use-progress-resource';
import { FeelingOutcomeSections } from './feeling-outcome-sections';


/** Insights → how sessions ended: energy and fatigue at the end, each on its own, by how it started. One read when it opens. */
export function FeelingsScreen() {
  const { client } = useMobileApi();
  const { colors } = useOwnlevelTheme();
  const load = useCallback((c: MobileApiClient, signal: AbortSignal) => fetchInsightsFeelings(c, signal), []);
  const { state, data, refresh } = useProgressResource(client, 'performance-insights|feelings', load);
  const refreshControl = <PullRefreshControl onRefresh={() => refresh()} tintColor={colors.primary} />;
  const scroll = (children: React.ReactNode) => <ScrollHeaderScreen title="Cómo terminaste"><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} testID="feelings-screen" contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll} refreshControl={refreshControl}><ReturnToProgress/>{children}</ScrollView></ScrollHeaderScreen>;
  if (state.status === 'loading' && !data) return scroll(<Skeleton label="Cargando sensaciones" testID="feelings-loading"><SkeletonSection titleWidth="34%"><SkeletonRows count={3} /></SkeletonSection><SkeletonSection titleWidth="30%"><SkeletonRows count={3} /></SkeletonSection></Skeleton>);
  if (!data || data.integrity !== 'valid') return scroll(<UnavailableState title="Uy, no pudimos leer tus datos" description="Tranqui: está todo guardado." action={<Button label="Reintentar" onPress={() => void refresh()} />} />);
  return scroll(<>
    {state.status !== 'ready' ? <BlockError message="No pudimos actualizar. Mostramos la última lectura." onRetry={() => void refresh()} /> : null}
    <FeelingOutcomeSections outcomes={data.outcomes} />
  </>);
}

const styles = StyleSheet.create({
  scroll: { alignSelf: 'center', flexGrow: 1, gap: spacing.xl, maxWidth: 720, padding: brandTokens.layout.screenPadding, paddingBottom: 120, width: '100%' },
  block: { gap: spacing.sm },
});
