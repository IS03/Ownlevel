import { Pressable, View } from 'react-native';

import { SUPPLEMENT_ICON_KEYS, type SupplementIconKey } from '@/api/supplements';
import { AppIcon, appIconSize, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { supplementIcon } from './model';

export const iconLabels: Record<SupplementIconKey, string> = {
  pill: 'Píldora', capsule: 'Cápsula', tablet: 'Comprimido', powder: 'Polvo', drop: 'Gotas', bottle: 'Frasco', leaf: 'Hierbas',
  bolt: 'Energía', heart: 'Corazón', sun: 'Sol', moon: 'Luna', sparkles: 'Brillo', generic: 'General',
};

/** Closed icon list of the API. Selection is the one champagne accent; every option keeps a 44 pt touch target and a name for VoiceOver. */
export function IconPicker({ disabled, value, onChange }: { disabled?: boolean; value: SupplementIconKey; onChange: (key: SupplementIconKey) => void }) {
  const { colors } = useOwnlevelTheme();
  return (
    <View accessibilityLabel="Ícono" accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {SUPPLEMENT_ICON_KEYS.map(key => {
        const selected = key === value;
        return (
          <Pressable key={key} accessibilityLabel={iconLabels[key]} accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: Boolean(disabled) }}
            disabled={disabled} onPress={() => onChange(key)} testID={`supplement-icon-${key}`}
            style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, borderWidth: selected ? 2 : 0,
              borderColor: colors.primary, backgroundColor: colors.surfaceRaised, opacity: disabled ? 0.45 : 1 }}>
            <AppIcon color={selected ? colors.primary : colors.textMuted} name={supplementIcon(key)} size={appIconSize.row} />
          </Pressable>
        );
      })}
    </View>
  );
}
