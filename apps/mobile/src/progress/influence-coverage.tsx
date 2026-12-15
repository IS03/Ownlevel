import { StyleSheet, View } from 'react-native';
import { exactPeriodRange } from '@/insights/period-model';
import type { InfluenceReading } from '@/api/progress-influence';
import { AppText, spacing, useOwnlevelTheme } from '@/design-system';
import { influenceCoverage } from './influence-model';
import type { DateRange } from './progress-range';

export function InfluenceCoverage({ reading, period, today, compact = false }: {
  reading: InfluenceReading; period: DateRange; today: string; compact?: boolean;
}) {
  const { colors } = useOwnlevelTheme();
  const coverage = influenceCoverage(reading, period, today);
  const label = coverage.fraction !== null ? `${coverage.pairs} de ${coverage.days} fechas con ambos datos`
    : coverage.pairs ? `${coverage.pairs} fechas con ambos datos · Cobertura no disponible` : 'Sin fechas con seguimiento cerrado';
  return <View style={styles.block} testID={compact ? undefined : 'influence-coverage'}>
    <AppText muted numeric variant="footnote">{label}</AppText>
    {coverage.fraction !== null ? <View accessibilityRole="progressbar" accessibilityLabel="Cobertura de la pregunta"
      accessibilityValue={{ min: 0, max: coverage.days, now: coverage.pairs, text: label }} style={[styles.track, { backgroundColor: colors.surfaceRaised }]}>
      <View style={{ width: `${coverage.fraction * 100}%`, height: '100%', backgroundColor: colors.primary }} />
    </View> : null}
    {!compact && coverage.fraction !== null ? <AppText muted numeric variant="caption">
      Fechas con seguimiento cerrado · {exactPeriodRange({ start: period.start, end: coverage.end })}
    </AppText> : null}
  </View>;
}
const styles = StyleSheet.create({
  block: { gap: spacing.xs },
  track: { height: spacing.xs, borderRadius: spacing.xs, overflow: 'hidden' },
});
