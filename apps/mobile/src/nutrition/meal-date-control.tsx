import { useState } from 'react';
import { NutritionMonthSheet, type DayRange } from './day-calendar';
import { StyleSheet } from 'react-native';
import { AppIcon, AppText, GlassSurface, PressFeedback, radius, useOwnlevelTheme } from '@/design-system';
import { displayNutritionDate, nutritionToday } from './day-format';
export function MealDateControl({ date, range, onChange, disabled }: { /** Only what is planned offers days after today (B4-4). */ range?: DayRange; date: string; onChange: (date: string) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const { colors } = useOwnlevelTheme();
  // The press response lives inside the glass: the glass itself is never scaled or faded (Diseño 2.0).
  return <><GlassSurface interactive style={[styles.glass, { opacity: disabled ? 0.4 : 1 }]}>
    <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel={`Destino: ${date === nutritionToday() ? 'Hoy' : displayNutritionDate(date)}`} disabled={disabled} onPress={() => setOpen(true)} accessibilityState={{ disabled }} style={styles.hit}>
      <AppText numeric variant="footnote">{date === nutritionToday() ? 'Hoy' : `${date.slice(8)}/${date.slice(5,7)}`}</AppText><AppIcon name="chevronDown" color={colors.textMuted} size={17} />
    </PressFeedback>
  </GlassSurface>
    {open ? <NutritionMonthSheet date={date} today={nutritionToday()} range={range} onClose={() => setOpen(false)} onSelect={next => { onChange(next); setOpen(false); }} /> : null}
  </>;
}
const styles = StyleSheet.create({
  glass: { minHeight: 44, borderRadius: 22, overflow: 'hidden' },
  hit: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
});
