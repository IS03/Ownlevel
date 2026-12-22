import { useState } from 'react';
import { View } from 'react-native';

import { SUPPLEMENT_ICON_KEYS, type SupplementIconKey } from '@/api/supplements';
import { AppIcon, appIconSize, brandTokens, PressFeedback, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { supplementIcon } from './model';

export const iconLabels: Record<SupplementIconKey, string> = {
  pill: 'Píldora', capsule: 'Cápsula', tablet: 'Comprimido', powder: 'Polvo', drop: 'Gotas', bottle: 'Frasco', leaf: 'Hierbas',
  bolt: 'Energía', heart: 'Corazón', sun: 'Sol', moon: 'Luna', sparkles: 'Brillo', generic: 'General',
};

/**
 * Splits the icons into the fewest rows whose cells keep the minimum touch width, as even as possible (13 → 7 + 6,
 * 5 + 4 + 4…). Every row then spans the full width, so an incomplete row leaves no hole.
 */
export function iconRows<T>(items: readonly T[], width: number): T[][] {
  // Until the first layout the grid assumes the common iPhone width.
  const fit = width > 0 ? Math.max(1, Math.floor((width + spacing.sm) / (brandTokens.layout.minTouch + spacing.sm))) : 7;
  const count = Math.ceil(items.length / fit), rows: T[][] = [];
  for (let row = 0, start = 0; row < count; row++) {
    const size = Math.ceil((items.length - start) / (count - row));
    rows.push(items.slice(start, start + size));
    start += size;
  }
  return rows;
}

/** Closed icon list of the API. Selection is the one champagne accent plus an outline; every option keeps a 44 pt touch target and a name for VoiceOver. */
export function IconPicker({ disabled, value, onChange }: { disabled?: boolean; value: SupplementIconKey; onChange: (key: SupplementIconKey) => void }) {
  const { colors } = useOwnlevelTheme();
  const [width, setWidth] = useState(0);
  return (
    <View accessibilityLabel="Ícono" accessibilityRole="radiogroup" onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ gap: spacing.sm }}>
      {iconRows(SUPPLEMENT_ICON_KEYS, width).map(row => (
        <View key={row[0]} style={{ flexDirection: 'row', gap: spacing.sm }}>
          {row.map(key => {
            const selected = key === value;
            return (
              <PressFeedback key={key} variant="control" radius={radius.inner} accessibilityLabel={iconLabels[key]} accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: Boolean(disabled) }}
                disabled={disabled} onPress={() => onChange(key)} testID={`supplement-icon-${key}`}
                style={{ flex: 1, height: brandTokens.layout.inputHeight, alignItems: 'center', justifyContent: 'center', borderRadius: radius.inner,
                  borderWidth: selected ? 2 : 0, borderColor: colors.primary, backgroundColor: selected ? colors.brandSubtle : colors.surfaceRaised, opacity: disabled ? 0.45 : 1 }}>
                <AppIcon color={selected ? colors.primary : colors.textMuted} name={supplementIcon(key)} size={appIconSize.row} />
              </PressFeedback>
            );
          })}
        </View>
      ))}
    </View>
  );
}
