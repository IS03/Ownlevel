import { useState } from 'react';
import { View } from 'react-native';
import { DatePicker } from '@expo/ui/swift-ui';
import { datePickerStyle, environment, labelsHidden, tint } from '@expo/ui/swift-ui/modifiers';
import { BrandHost } from '@/design-system/brand-host';
import { AppSheet, AppText, spacing, useOwnlevelTheme } from '@/design-system';

const civil = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export function NativeDate({ value, minimum, onChange, onClose }: { value: string; minimum: string; onChange: (value: string) => void; onClose: () => void }) {
  const { colors } = useOwnlevelTheme();
  const [date, setDate] = useState(value || minimum);
  return <AppSheet closeLabel="Cerrar fecha" onClose={onClose}>
    <View style={{ padding: spacing.lg, gap: spacing.md }}>
      <AppText variant="headline">Otra fecha</AppText>
      <BrandHost matchContents testID="supplement-date-picker">
        <DatePicker selection={new Date(`${date}T12:00:00`)} range={{ start: new Date(`${minimum}T12:00:00`) }} displayedComponents={['date']}
          modifiers={[datePickerStyle('graphical'), labelsHidden(), environment('locale', 'es_AR'), tint(colors.primary)]}
          onDateChange={next => { const selected = civil(next); setDate(selected); onChange(selected); onClose(); }} />
      </BrandHost>
    </View>
  </AppSheet>;
}
