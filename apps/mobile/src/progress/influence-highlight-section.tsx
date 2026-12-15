import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { ProgressInfluenceSuggested } from '@/api/progress-influence';
import { AppText, Heading, spacing } from '@/design-system';
import { exactPeriodRange } from '@/insights/period-model';
import { CAUTION, groupDifference, groupLabels, meanText } from './influence-model';
import type { selectInfluenceHighlights } from './influence-highlights';
import { InfluenceCoverage } from './influence-coverage';
import { ProgressRow } from './progress-row';

type Highlight = ReturnType<typeof selectInfluenceHighlights>[number];
type BatchWindow = Pick<ProgressInfluenceSuggested, 'period' | 'today'>;

export function InfluenceHighlightSection({ batch, highlights, onOpen }: {
  batch: BatchWindow; highlights: readonly Highlight[];
  onOpen: (reading: Highlight['reading']) => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  if (!highlights.length) return null;
  const stacked = width < 375 || fontScale > 1.3;
  return <View style={styles.section} testID="influence-highlights">
    <Heading level={2}>Lo que muestran tus registros</Heading>
    {highlights.map(({ area, title, reading, result, coverage }) => {
      const labels = groupLabels(reading);
      const groups = [result.high, result.low].map((group, index) => ({
        label: labels[index]!,
        mean: meanText(group.average, reading.measure.outcome),
        size: `${group.days.length} días`,
      }));
      const difference = groupDifference(reading);
      const range = exactPeriodRange({ start: batch.period.start, end: coverage.end });
      const paired = `${coverage.pairs} de ${coverage.days} fechas con ambos datos`;
      return <ProgressRow key={reading.key} testID={`influence-highlight-${reading.key}`} onPress={() => onOpen(reading)}
        label={[`${area}. ${title}.`, ...groups.map(group => `${group.label}. Media ${group.mean}. ${group.size}.`),
          `Diferencia del primer grupo. ${difference}.`, `${paired}. Período con seguimiento cerrado. ${range}.`, 'Abrir comparación.'].join(' ')}>
        <View style={styles.content}>
          <AppText muted variant="footnote">{area}</AppText>
          <AppText variant="headline">{title}</AppText>
          <View style={stacked ? styles.stacked : styles.groups}>
            {groups.map(group => <View key={group.label} style={stacked ? styles.stacked : styles.group}>
              <AppText variant="footnote">{group.label}</AppText>
              <AppText numeric variant="headline">Media {group.mean}</AppText>
              <AppText muted numeric variant="footnote">{group.size}</AppText>
            </View>)}
          </View>
          <AppText numeric variant="footnote">Diferencia del primer grupo · {difference}</AppText>
          <InfluenceCoverage reading={reading} period={batch.period} today={batch.today} compact />
          <AppText muted numeric variant="footnote">Fechas con seguimiento cerrado · {range}</AppText>
        </View>
      </ProgressRow>;
    })}
    <AppText muted variant="footnote">{CAUTION}</AppText>
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  content: { flex: 1, gap: spacing.sm },
  groups: { flexDirection: 'row', gap: spacing.sm },
  group: { flex: 1, minWidth: 0, gap: spacing.xs },
  stacked: { gap: spacing.xs },
});
