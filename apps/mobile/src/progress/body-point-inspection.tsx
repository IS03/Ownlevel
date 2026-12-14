import { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { ProgressBodyMetric } from '@/api/progress';
import { formatBodyDate } from '@/body/body-model';
import { brandTokens, LinkRow, spacing } from '@/design-system';
import { bodyObservationHref } from './body-chart-navigation';
import { bodyValid } from './body-context-model';
import { ChartReadout, type ChartReading } from './chart-reading';
import { formatValue } from './progress-format';

export type BodyContextPoint = {
  label: string;
  value?: string;
  note?: string;
  reserve?: { value: string; note: string };
  original?: { label: string; onPress?: () => void };
};

export const widestText = (texts: readonly string[]) =>
  texts.reduce((longest, text) => text.length > longest.length ? text : longest, '');

const provenance = (point: ProgressBodyMetric['observations'][number]) =>
  point.provenanceLabel?.trim() || (point.imported ? 'Importado' : 'Procedencia no informada');

export function BodyPointInspection({ metric, routeMetric, date, context, onClear }: {
  metric: ProgressBodyMetric; routeMetric: string | null; date: string | null; context?: BodyContextPoint; onClear: () => void;
}) {
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const point = metric.observations.find(row => row.date === date);
  const original = point ? bodyObservationHref(point.date, routeMetric) : null;
  const sources = [
    ...(metric.observations.length ? [{ label: 'Ver registro original', onPress: original ? () => router.push(original) : undefined }] : []),
    ...(context?.original ? [context.original] : []),
  ];
  const sourceLayout = [styles.sources, fontScale > 1.3 && styles.stacked];
  const sourceSlot = [styles.source, fontScale > 1.3 && styles.stackedSource];
  const pointValue = point ? `${metric.label} · ${formatValue(point.value, metric.unit)}` : 'No hay un registro corporal en esa fecha.';
  const invalid = `Registro no válido como ${metric.key === 'body.weight' ? 'peso corporal' : 'medida corporal'}. Podés corregirlo o borrarlo en el original.`;
  const invalidNote = point && !bodyValid(point.value) ? invalid : undefined;
  const contextText = context ? `${context.label} · ${context.value ?? 'sin dato en esta fecha'}` : '';
  const notes = [context && point ? provenance(point) : undefined, invalidNote, context?.note].filter(Boolean).join(' · ');
  const empty: ChartReading = { title: 'Detalle por fecha', value: 'Elegí una fecha en el gráfico', detail: '', placeholder: true };
  const reading: ChartReading = date ? {
    title: formatBodyDate(date),
    value: pointValue,
    detail: context ? contextText : point ? provenance(point) : '',
    note: notes || undefined,
    placeholder: true,
  } : empty;
  // Measure one compact candidate per field, rather than mounting a second copy for every point.
  const measured = useMemo(() => ({
    title: widestText(metric.observations.map(row => formatBodyDate(row.date))) || 'Detalle por fecha',
    value: widestText(['No hay un registro corporal en esa fecha.', ...metric.observations.map(row => `${metric.label} · ${formatValue(row.value, metric.unit)}`)]),
    source: widestText(metric.observations.map(provenance)),
    hasInvalid: metric.observations.some(row => !bodyValid(row.value)),
  }), [metric]);
  const possibleNotes = [context ? measured.source : '', measured.hasInvalid ? invalid : '', context?.reserve?.note]
    .filter(Boolean).join(' · ');
  const reserve: ChartReading = {
    title: measured.title,
    value: measured.value,
    detail: context ? `${context.label} · ${widestText(['Sin dato en esta fecha', context.reserve?.value ?? ''])}` : measured.source,
    note: possibleNotes || undefined,
    placeholder: true,
  };
  return <View style={styles.inspection} testID="body-point-inspection">
    <ChartReadout testID="body-point-reading" reading={reading} candidates={[empty, reserve]} fade={false}
      clearPresentation="inline" onClear={date ? onClear : undefined} />
    {sources.length ? <View testID="body-inspection-actions">
      <View style={[sourceLayout, styles.measure]} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {sources.map(source => <View key={source.label} style={sourceSlot}><LinkRow label={source.label} disabled onPress={() => {}} /></View>)}
      </View>
      <View style={[sourceLayout, StyleSheet.absoluteFill]}>
        {sources.map(source => <View key={source.label} style={sourceSlot}>
          {source.onPress ? <LinkRow label={source.label} onPress={source.onPress} /> : null}
        </View>)}
      </View>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  inspection: { gap: spacing.xs },
  sources: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md },
  stacked: { flexDirection: 'column', flexWrap: 'nowrap' },
  source: { minWidth: brandTokens.space.xxxl * 3, flexGrow: 1, flexShrink: 1, flexBasis: brandTokens.space.xxxl * 3 },
  stackedSource: { flexGrow: 0, flexBasis: 'auto' },
  measure: { opacity: 0 },
});
