import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppIcon, FeedbackIcon, GlassPressTarget, PressFeedback, brandTokens, radius, spacing, useOwnlevelTheme, useTurnedOn } from '@/design-system';
import { triggerMetricHaptic } from '@/platform/haptics';

/** Lugar de la estrella en una fila: antes de la flecha, sin mover nada cuando los favoritos llegan después. */
export const FAVORITE_SLOT = brandTokens.layout.minTouch;

/** Estrella de favorito: apagada en reposo, champagne al marcar. `favorite` sin definir = no se sabe: no se dibuja. */
export function FavoriteStar({ name, favorite, disabled = false, onToggle, style }: { name: string; favorite: boolean | undefined; disabled?: boolean; onToggle: () => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useOwnlevelTheme();
  const marked = useTurnedOn(favorite);
  if (favorite === undefined) return null;
  // En una fila el lugar ocupa todo el alto; el botón queda redondo y centrado.
  return <View pointerEvents="box-none" style={[styles.slot, style]}><PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel={favorite ? `Sacar ${name} de favoritos` : `Marcar ${name} como favorito`}
    accessibilityState={{ selected: favorite, disabled }} disabled={disabled} onPress={onToggle} testID="favorite-star" style={styles.star}>
    <FeedbackIcon play={marked} name={favorite ? 'starFilled' : 'star'} size={20} color={favorite ? colors.primary : colors.textMuted} />
  </PressFeedback></View>;
}

/** Filtro «Favoritos»: una ficha más de la línea de filtros de cada pestaña, solo con la estrella. */
export function FavoritesFilter({ selected, disabled, onChange }: { selected: boolean; disabled: boolean; onChange: (selected: boolean) => void }) {
  const { colors } = useOwnlevelTheme();
  return <GlassPressTarget height={brandTokens.layout.chipHeight} radius={radius.chip} tint={selected ? colors.brandSubtle : undefined} glassStyle={styles.filter} disabled={disabled}
    accessibilityRole="checkbox" accessibilityLabel="Favoritos" accessibilityState={{ checked: selected, disabled }}
    onPress={() => { triggerMetricHaptic(); onChange(!selected); }} testID="favorites-filter">
    {/* Se atenúa el ícono, no el vidrio (Diseño 2.0). */}
    <View style={disabled ? styles.disabled : undefined}><AppIcon name={selected ? 'starFilled' : 'star'} size={17} color={selected ? colors.primary : colors.textMuted} /></View>
  </GlassPressTarget>;
}

const styles = StyleSheet.create({
  slot: { justifyContent: 'center' },
  star: { width: FAVORITE_SLOT, height: FAVORITE_SLOT, alignItems: 'center', justifyContent: 'center' },
  filter: { minWidth: brandTokens.layout.minTouch, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
});
