import { ScrollHeaderScreen } from '@/navigation/scroll-header-screen';
import { ReturnToProgress } from './return-to-progress';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useCallback, useRef } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useMobileApi } from '@/api';
import type { MobileApiClient } from '@/api/client';
import { fetchInsightsPinnedPeriod, validPeriodAnchor } from '@/api/performance-insights';
import { PullRefreshControl, AppText, Button, Heading, UnavailableState, brandTokens, spacing, useOwnlevelTheme, BlockError, Skeleton, SkeletonBlock, SkeletonRows, SkeletonSection, SkeletonText } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { useProgressResource } from '@/progress/use-progress-resource';
import { InsightRow } from './insight-row';
import { bodyWeightHref, periodDetailHref, explorationHref, insightsOriginOf,progressOriginParams,withProgressOrigin } from './navigation';
import { usePeriodReturn } from './use-period-return';
import { exactPeriodDate, periodEmpty, periodHeading } from './period-model';
import { PeriodFeelings, PeriodMethod, PeriodNutrition, PeriodOverview, PeriodTraining, PeriodWeight } from './period-editorial';
import { useInsightsRouter } from './insights-router';
import { PeriodComparisons } from './period-comparisons';

/** Insights → the last three whole months: facts with their figures, each part with its own method, and one tap to each detail. */
export function PeriodScreen() {
  const { client } = useMobileApi();
  const { colors } = useOwnlevelTheme();
  const router = useInsightsRouter();
  const params = useLocalSearchParams();
  const origin=insightsOriginOf(params);
  const routeAnchor = validPeriodAnchor(params.asOf) ? params.asOf : undefined;
  const anchor = useRef<{ client: MobileApiClient; route: string | undefined; captured: string } | null>(null);
  const load = useCallback(async (c: MobileApiClient, signal: AbortSignal) => {
    const asOf = anchor.current?.client === c && anchor.current.route === routeAnchor ? anchor.current.captured : routeAnchor;
    const result = await fetchInsightsPinnedPeriod(c, asOf, signal);
    if (result.status === 'ok' && !signal.aborted) anchor.current = { client: c, route: routeAnchor, captured: result.data.asOf };
    return result;
  }, [routeAnchor]);
  const invalidAnchor = params.asOf !== undefined && !routeAnchor;
  const { state, data, refresh } = useProgressResource(invalidAnchor ? null : client, `performance-insights|period-at|${routeAnchor ?? 'current'}`, load);
  usePeriodReturn(refresh);
  const refreshControl = <PullRefreshControl onRefresh={() => refresh()} tintColor={colors.primary} />;
  const scroll = (children: React.ReactNode) => <ScrollHeaderScreen title="Últimos 3 meses"><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} testID="period-screen" contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll} refreshControl={refreshControl}><ReturnToProgress/>{children}</ScrollView></ScrollHeaderScreen>;
  if (invalidAnchor) return scroll(<UnavailableState title="No pudimos identificar el período" description="Volvé a abrir el resumen desde Comparaciones." />);
  if (state.status === 'loading' && !data) return scroll(<Skeleton label="Cargando el resumen" testID="period-loading"><View><SkeletonText variant="title2" width="58%" /><SkeletonText variant="footnote" width="38%" /></View><SkeletonBlock height={132} /><SkeletonSection><SkeletonRows count={3} /></SkeletonSection></Skeleton>);
  if (!data || data.integrity !== 'valid') return scroll(<UnavailableState title="Uy, no pudimos leer tus datos" description="Tranqui: está todo guardado." action={<Button label="Reintentar" onPress={() => void refresh()} />} />);
  const heading = periodHeading(data);
  const open = (href: Parameters<typeof router.push>[0]) => { haptics.selection(); router.push(href); };
  const comparisons = <PeriodComparisons key={data.asOf} current={data} refreshSummary={() => { void refresh(); }} />;
  if (periodEmpty(data)) return scroll(<View style={styles.block} testID="period-empty">
    {state.status !== 'ready' ? <BlockError message="No pudimos actualizar. Mostramos la última lectura." onRetry={() => void refresh()} /> : null}
    <Heading level={2}>Sin registros en estos tres meses</Heading>
    <AppText muted numeric>{heading.range}. {heading.months}</AppText>
    <InsightRow label="Recorrer semanas y días" spoken="Recorrer semanas y días de estos mismos tres meses" onPress={()=>open(explorationHref(data.asOf,undefined,data.sourceRevision,origin))}/>
    <InsightRow label="Ver energía y fatiga del período" spoken="Ver energía y fatiga de los mismos tres meses" onPress={() => open(periodDetailHref('feelings', data.asOf, data.sourceRevision,origin))} />
    <InsightRow label="Ver los días con alimentación registrada" spoken="Ver los días con alimentación registrada de los mismos tres meses" onPress={() => open(periodDetailHref('nutrition', data.asOf, data.sourceRevision,origin))} />
    <InsightRow label="Ver Cómo terminaste" detail="En todo tu historial, según cómo empezaste" spoken="Ver Cómo terminaste, en todo tu historial" onPress={() => open(withProgressOrigin('/(tabs)/train/insights/feelings',origin))} />
    {comparisons}
  </View>);
  return scroll(<>
    {state.status !== 'ready' ? <BlockError message="No pudimos actualizar. Mostramos la última lectura." onRetry={() => void refresh()} /> : null}
    <View style={styles.block}>
      <AppText numeric testID="period-range">{heading.range}</AppText>
      <AppText muted variant="footnote">{heading.months}</AppText>
      {data.asOf.slice(0, 7) !== data.today.slice(0, 7) ? <AppText muted>Conservamos el período que abriste el {exactPeriodDate(data.asOf)}.</AppText> : null}
    </View>
    <PeriodOverview data={data} />
    <InsightRow label="Recorrer semanas y días" spoken="Recorrer semanas y días de estos mismos tres meses"
      onPress={() => open(explorationHref(data.asOf,undefined,data.sourceRevision,origin))} />
    <PeriodTraining data={data}>
      <InsightRow label="Ver los días en Comparaciones" detail="En todo tu historial" spoken="Ver los días en Comparaciones"
        onPress={() => open(withProgressOrigin('/(tabs)/train/insights',origin))} />
    </PeriodTraining>
    <PeriodNutrition data={data}>
      <InsightRow label="Ver los días con alimentación registrada" spoken="Ver los días con alimentación registrada de los mismos tres meses"
        onPress={() => open(periodDetailHref('nutrition', data.asOf, data.sourceRevision,origin))} />
    </PeriodNutrition>
    <PeriodWeight data={data}>
      <InsightRow label="Ver tu peso en Cuerpo" detail="Los mismos tres meses" spoken="Ver tu peso en Cuerpo, en los mismos tres meses"
        onPress={() => open(bodyWeightHref({ from: data.period.start, to: data.period.end }, {...progressOriginParams(origin), summary: '1', asOf: data.asOf }))} />
    </PeriodWeight>
    <PeriodFeelings data={data}>
      <InsightRow label="Ver energía y fatiga del período" spoken="Ver energía y fatiga de los mismos tres meses"
        onPress={() => open(periodDetailHref('feelings', data.asOf, data.sourceRevision,origin))} />
      <InsightRow label="Ver Cómo terminaste" detail="En todo tu historial, según cómo empezaste" spoken="Ver Cómo terminaste, en todo tu historial"
        onPress={() => open(withProgressOrigin('/(tabs)/train/insights/feelings',origin))} />
    </PeriodFeelings>
    {comparisons}
    <PeriodMethod />
  </>);
}

const styles = StyleSheet.create({
  scroll: { alignSelf: 'center', flexGrow: 1, gap: spacing.xl, maxWidth: 720, padding: brandTokens.layout.screenPadding, paddingBottom: 120, width: '100%' },
  block: { gap: spacing.sm },
});
