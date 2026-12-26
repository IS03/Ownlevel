import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PROGRESS_CUSTOM_MAX_DAYS, PROGRESS_PRESETS, parseProgressQuery, type ProgressPeriod, type ProgressQuery } from '@/api/progress';
import { AppText, Button, ChipGroup, Surface, spacing, useOwnlevelTheme } from '@/design-system';
import { CivilDateField } from '@/navigation/civil-date-field';
import { inputNutritionDate, nutritionToday, parseInputNutritionDate, shiftNutritionDate } from '@/nutrition/day-format';
import { PRESET_LABELS, periodText } from './progress-format';

const spanDays = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
/** Shared Progress period selector: 7/14/30 días, 3/6 meses, 1 año, personalizado (≤366 días, hasta hoy). */
export function ProgressPeriodSelector({ query, period, onChange }: { query: ProgressQuery; period?: ProgressPeriod; onChange: (q: ProgressQuery) => void }) {
  const { colors } = useOwnlevelTheme();
  const [custom, setCustom] = useState(query.period === 'custom');
  const today = nutritionToday();
  const [from, setFrom] = useState(inputNutritionDate(query.from ?? shiftNutritionDate(today, -6)!));
  const [to, setTo] = useState(inputNutritionDate(query.to ?? today));
  const [error, setError] = useState<string | null>(null);
  return <View style={styles.section} testID="progress-period-selector">
    <ChipGroup accessibilityLabel="Período" options={PROGRESS_PRESETS.map(p => ({ value: p, label: PRESET_LABELS[p] }))}
      value={custom ? 'custom' : query.period} onChange={p => { setError(null); setCustom(p === 'custom'); if (p !== 'custom') onChange({ period: p }); }} />
    {custom ? <Surface style={styles.section}>
      <AppText variant="caption">Rango personalizado · hasta 366 días, nunca después de hoy.</AppText>
      <CivilDateField label="Desde" value={from} onChange={setFrom} maximum={inputNutritionDate(today)} />
      <CivilDateField label="Hasta" value={to} onChange={setTo} maximum={inputNutritionDate(today)} />
      {error ? <AppText accessibilityRole="alert" style={{ color: colors.danger }} variant="caption">{error}</AppText> : null}
      <Button label="Consultar rango" onPress={() => {
        const q = parseProgressQuery({ period: 'custom', from: parseInputNutritionDate(from.trim()), to: parseInputNutritionDate(to.trim()) });
        if (!q) { setError('Usá fechas válidas (DD/MM/AAAA) y que "desde" no sea posterior a "hasta".'); return; }
        if (spanDays(q.from!, q.to!) > PROGRESS_CUSTOM_MAX_DAYS) { setError(`El período personalizado admite hasta ${PROGRESS_CUSTOM_MAX_DAYS} días.`); return; }
        setError(null); onChange(q);
      }} />
    </Surface> : null}
    {period ? <AppText muted variant="caption">{periodText(period)}{period.includesToday ? ' · hoy en curso' : ''}</AppText> : null}
  </View>;
}
const styles = StyleSheet.create({ section: { gap: spacing.sm } });
