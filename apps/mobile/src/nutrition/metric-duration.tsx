import { StyleSheet, View } from 'react-native';
import { AppText, useOwnlevelTheme, brandTokens, useFieldSurface, DoneTextInput } from '@/design-system';
import type { MetricInput } from './day-write-model';
export type MetricDurationProps = {
  value: MetricInput; disabled: boolean; onChange: (value: MetricInput) => void;
  /** There is no reading to start from: the wheels keep a "sin dato" row (#815). Text fields are simply empty. */
  allowEmpty?: boolean;
};
/** Numeric fallback outside iOS; canonical durations are always whole minutes. */
export function MetricDuration({ value, disabled, onChange }: MetricDurationProps) {
  const { colors } = useOwnlevelTheme();
  const fieldSurface = useFieldSurface();
  return <View style={styles.row}>{(['hours', 'minutes'] as const).map(field => <View key={field} style={styles.column}>
    <AppText muted variant="footnote">{field === 'hours' ? 'Horas' : 'Minutos'}</AppText>
    <DoneTextInput accessibilityLabel={field === 'hours' ? 'Horas' : 'Minutos'} editable={!disabled} keyboardType="number-pad" value={value[field]}
      onChangeText={next => onChange({ ...value, [field]: next })} style={[styles.input, { color: colors.text }, fieldSurface]} />
  </View>)}</View>;
}
const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 16 }, column: { flex: 1, gap: 8 }, input: { minHeight: 48, borderRadius: 12, textAlign: 'center', fontSize: brandTokens.typeScale.title1.fontSize, fontVariant: ['tabular-nums'] } });
