import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMobileApi } from '@/api';
import { exactPeriodRange } from '@/insights/period-model';
import { progressRequestKey } from '@/api/progress';
import { fetchProgressInfluenceSuggested, type InfluenceDefinition } from '@/api/progress-influence';
import { useMetricPresentations } from '@/metrics/presentation-provider';
import { isDeniedRead } from '@/api/resource';
import { AppIcon, AppText, BlockError, Heading, InlineUnavailable, Skeleton, SkeletonRows, spacing, useOwnlevelTheme } from '@/design-system';
import { ProgressScroll } from './progress-scroll';
import { ProgressRow } from './progress-row';
import { useProgressRange } from './progress-range-context';
import { useProgressResource } from './use-progress-resource';
import { influenceCatalog, INFLUENCE_AREAS, INFLUENCE_TEMPLATES } from './influence-catalog';
import { InfluenceHighlightSection } from './influence-highlight-section';
import { selectInfluenceHighlights } from './influence-highlights';
import { ChartExplanation } from './chart-reading';
import { insideProgress } from '@/insights/insights-router';

export function InfluenceScreen() {
  const router = useRouter(), { colors } = useOwnlevelTheme(), { client } = useMobileApi(), { query } = useProgressRange();
  const definitions = useMetricPresentations();
  const { state, data, refresh } = useProgressResource(client, `influence-suggested|${progressRequestKey(query)}`,
    useCallback((c, s) => fetchProgressInfluenceSuggested(c, query, s), [query]));
  const catalog = influenceCatalog(definitions);
  const suggested = new Map(data?.questions.map(question => [question.key, question]));
  const readingFor = (row: typeof catalog[number]) => {
    const supplied = row.suggested ? suggested.get(row.suggested) : undefined;
    const matchingMetric = row.status === 'ready'
      ? row.definition.split === supplied?.definition.split && row.definition.outcome === supplied.definition.outcome
      : row.status === 'unverified' && definitions.length === 0;
    return matchingMetric ? supplied : undefined;
  };
  const highlights = data ? selectInfluenceHighlights(data, catalog.flatMap(row => {
    const reading = readingFor(row);
    const template = reading && INFLUENCE_TEMPLATES.find(item => item.suggested === reading.key);
    return reading && template && template.cut === reading.definition.cut && template.lag === reading.definition.lag
      ? [{ area: row.area, title: row.title, reading }] : [];
  })) : [];
  const open = (definition: InfluenceDefinition, label: { key: string } | { template: string }) => router.push({
    pathname: '/(tabs)/progress/influence/answer', params: { ...definition, lag: String(definition.lag), ...label },
  });

  return <ProgressScroll comparisonControls={false} title="Qué influye" testID="influence-screen">
    <View style={styles.copy}>
      <Heading level={2}>Preguntas para tus datos</Heading>
      <AppText muted>Compará lo que registraste en distintos grupos de días.</AppText>
      {data ? <AppText muted numeric variant="footnote" testID="influence-period">
        Período de la pregunta · {exactPeriodRange(data.period)}. Se usan resultados de días cerrados.
      </AppText> : null}
    </View>
    {state.status === 'loading' ? <Skeleton label="Cargando las sugerencias" testID="influence-loading"><SkeletonRows count={1} /></Skeleton> : state.status === 'ready' ? null : isDeniedRead(state)
      ? <InlineUnavailable message="No pudimos cargar las sugerencias." actionLabel="Reintentar" onAction={() => void refresh()} />
      : <BlockError message={data ? 'Mostramos las últimas sugerencias confirmadas.' : 'No pudimos cargar las sugerencias.'} onRetry={() => void refresh()} />}
    {data && highlights.length ? <InfluenceHighlightSection batch={data} highlights={highlights}
      onOpen={reading => open(reading.definition, { key: reading.key })} /> : null}
    {INFLUENCE_AREAS.map(area => {
      const rows = catalog.filter(row => row.area === area);
      if (!rows.length) return null;
      const renderRow = (row: typeof rows[number]) => {
        const reading = readingFor(row);
        const detail = reading ? reading.current.status === 'ok' ? 'Comparación disponible' : 'Datos insuficientes'
          : row.status === 'ready' ? 'No evaluada · Abrí para comparar' : row.detail;
        const action = reading ? () => open(reading.definition, { key: reading.key })
          : row.status === 'ready' ? () => open(row.definition, row.suggested ? { key: row.suggested } : { template: row.id })
          : row.status === 'requires_metric' ? () => router.push('/settings/metrics') : undefined;
        return <ProgressRow key={row.id} testID={row.suggested ? `influence-question-${row.id}` : `influence-template-${row.id}`}
          label={`${row.title}. ${detail}${reading?.current.status === 'ok' ? `. ${reading.current.pairs} días con ambos datos.` : ''}${row.status === 'requires_metric' ? ' Abrir Ajustes de métricas.' : ''}`} onPress={action}>
          <View style={styles.rowContent}>
            <AppText variant="headline">{row.title}</AppText>
            <AppText muted numeric variant="footnote">{detail}</AppText>
          </View>
        </ProgressRow>;
      };
      return <View key={area} style={styles.copy}>
        <Heading level={2}>{area}</Heading>
        {rows.filter(row => row.suggested).map(renderRow)}
        {rows.some(row => !row.suggested) ? <ChartExplanation label="Preguntas preparadas">
          {rows.filter(row => !row.suggested).map(renderRow)}
        </ChartExplanation> : null}
      </View>;
    })}
    <ProgressRow testID="influence-performance" label="Rendimiento frente a lo tuyo en Comparaciones"
      onPress={() => router.push(insideProgress({ pathname: '/(tabs)/train/insights', params: { fromProgress: '1', view: 'relation' } }, true))}>
      <AppIcon name="dumbbell" color={colors.primary} size={20} />
      <View style={styles.rowContent}><AppText variant="headline">Rendimiento frente a lo tuyo</AppText><AppText muted variant="footnote">Ver en Comparaciones</AppText></View>
    </ProgressRow>
    <ProgressRow testID="influence-build" onPress={() => router.push('/(tabs)/progress/influence/build')} label="Armar tu pregunta">
      <AppIcon name="plus" color={colors.primary} size={20} /><AppText variant="headline" style={{ flex: 1, color: colors.primary }}>Armar tu pregunta</AppText>
    </ProgressRow>
  </ProgressScroll>;
}

const styles = StyleSheet.create({
  copy: { gap: spacing.xs },
  rowContent: { flex: 1, gap: spacing.xs },
});
