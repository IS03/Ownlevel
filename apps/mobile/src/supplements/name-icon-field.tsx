import { useState } from 'react';
import { View } from 'react-native';
import type { SupplementIconKey } from '@/api/supplements';
import { AppIcon, AppSheet, AppText, FieldRow, PressFeedback, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { FormCard, useControlFill } from './form-card';
import { supplementIcon } from './model';
import { IconPicker } from './icon-picker';

export function NameIconField({ name, iconKey, disabled, error, onName, onIcon }: {
  name: string; iconKey: SupplementIconKey; disabled: boolean; error?: string; onName: (name: string) => void; onIcon: (key: SupplementIconKey) => void;
}) {
  const [open, setOpen] = useState(false);
  const { colors } = useOwnlevelTheme();
  const fill = useControlFill();
  return <>
    <FormCard testID="supplement-identity"><View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
      <PressFeedback disabled={disabled} variant="control" radius={radius.inner} onPress={() => setOpen(true)} accessibilityLabel="Elegir ícono" accessibilityRole="button"
        style={{ width: 52, height: 52, borderRadius: radius.inner, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }} testID="supplement-icon-open">
        <AppIcon name={supplementIcon(iconKey)} color={colors.text} size={24} />
      </PressFeedback>
      <View style={{ flex: 1 }}><FieldRow disabled={disabled} error={error} label="Nombre" maxLength={80} onChangeText={onName} placeholder="Ej.: Creatina" value={name} wide /></View>
    </View></FormCard>
    {open ? <AppSheet closeLabel="Cerrar íconos" onClose={() => setOpen(false)}><View style={{ padding: spacing.lg, gap: spacing.md }}>
      <AppText variant="headline">Ícono</AppText>
      <IconPicker disabled={disabled} value={iconKey} onChange={key => { onIcon(key); setOpen(false); }} />
    </View></AppSheet> : null}
  </>;
}
