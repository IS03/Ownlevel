import { View } from 'react-native';
import { DatePicker } from '@expo/ui/swift-ui';
import { datePickerStyle, environment, labelsHidden, tint } from '@expo/ui/swift-ui/modifiers';
import { BrandHost } from '@/design-system/brand-host';
import { AppText, spacing, useOwnlevelTheme } from '@/design-system';
import { inputNutritionDate, parseInputNutritionDate } from '@/nutrition/day-format';

const civil = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
/** Calendar date with the existing DD/MM/AAAA state contract. */
export function CivilDateField({ label, value, onChange, maximum }: { label: string; value: string; onChange: (value: string) => void; maximum?: string }) {
  const { colors } = useOwnlevelTheme();
  const chosen = parseInputNutritionDate(value) ?? civil(new Date());
  const end = maximum ? parseInputNutritionDate(maximum) : null;
  return <View style={{ flexDirection: 'row', minHeight: 48, alignItems: 'center', gap: spacing.sm }} testID={`civil-date-${label}`}>
    <AppText style={{ flex: 1 }}>{label}</AppText>
    <BrandHost matchContents><DatePicker selection={new Date(`${chosen}T12:00:00`)} {...(end ? { range: { end: new Date(`${end}T12:00:00`) } } : {})}
      displayedComponents={['date']} modifiers={[datePickerStyle('compact'), labelsHidden(), environment('locale', 'es_AR'), tint(colors.primary)]}
      onDateChange={date => onChange(inputNutritionDate(civil(date)))} /></BrandHost>
  </View>;
}
