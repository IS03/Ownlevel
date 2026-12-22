import { StyleSheet, View } from 'react-native';
import { AppIcon, appIconSize, AppText, GlassSurface, brandTokens, radius, spacing, useOwnlevelTheme } from '@/design-system';

/** Botón de una faceta: vidrio, el valor elegido y la flecha del sistema. Solo dibujo; el toque es de quien lo usa. */
export function CatalogFacetChip({ label, active }: { label: string; active: boolean }) {
  const { colors } = useOwnlevelTheme();
  return <View style={styles.target}>
    <GlassSurface tint={active ? colors.brandSubtle : undefined} style={styles.shape}>
      <AppText numeric variant="subheadline" style={[styles.text, active ? { color: colors.primary, fontWeight: '600' } : null]}>{label}</AppText>
      <AppIcon name="chevronDown" size={appIconSize.inline} color={active ? colors.primary : colors.textMuted} />
    </GlassSurface>
  </View>;
}

const styles = StyleSheet.create({
  target: { minHeight: brandTokens.layout.minTouch, justifyContent: 'center' },
  shape: { minHeight: brandTokens.layout.chipHeight, borderRadius: radius.chip, overflow: 'hidden', paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  text: { flexShrink: 1 },
});
