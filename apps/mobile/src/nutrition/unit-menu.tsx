import { useState } from 'react';
import { ScrollView } from 'react-native';
import { AppIcon, AppSheet, AppText, ListRow, PressFeedback, radius, useOwnlevelTheme, useFieldSurface } from '@/design-system';
import { foodUnitOptions } from './food-model';
import { unitStyles, type UnitMenuProps } from './unit-menu-shared';

export type { UnitMenuProps } from './unit-menu-shared';
/** Android/Web: the unit as a field that opens a short list. iOS uses the native menu (unit-menu.ios.tsx). */
export function UnitMenu({ value, onChange, disabled }: UnitMenuProps) {
  const { colors } = useOwnlevelTheme();
  const fieldSurface = useFieldSurface();
  const [open, setOpen] = useState(false);
  return <>
    <PressFeedback variant="control" radius={radius.input} accessibilityRole="button" accessibilityLabel={`Unidad, ${value || 'sin elegir'}`} disabled={disabled} onPress={() => setOpen(true)} testID="food-unit-menu"
      style={[unitStyles.field, fieldSurface, disabled && { opacity: 0.45 }]}>
      <AppText style={unitStyles.value}>{value || 'Unidad'}</AppText>
      <AppIcon name="chevronDown" color={colors.textMuted} size={15} />
    </PressFeedback>
    {open ? <AppSheet onClose={() => setOpen(false)} closeLabel="Cerrar unidades" style={{ backgroundColor: colors.background, maxHeight: '70%' }}>
      <ScrollView contentContainerStyle={unitStyles.sheet}>
        {foodUnitOptions(value).map(unit => <ListRow key={unit} title={unit} value={unit === value ? '✓' : undefined} onPress={() => { onChange(unit); setOpen(false); }} />)}
      </ScrollView>
    </AppSheet> : null}
  </>;
}
