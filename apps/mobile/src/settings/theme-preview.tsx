import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText, Button, OwnlevelThemeProvider, radius, spacing, useOwnlevelTheme, type ResolvedTheme } from '@/design-system';

const themes: { mode: ResolvedTheme; label: string }[] = [{ mode: 'light', label: 'Claro' }, { mode: 'dark', label: 'Oscuro' }];
const noop = () => undefined;

/** A piece of a screen drawn with the app's own components, in whichever theme its provider says. */
function Sample() {
  const { colors } = useOwnlevelTheme();
  return <View style={[styles.sample, { backgroundColor: colors.background, borderColor: colors.border }]}>
    <AppText muted variant="caption">EJEMPLO</AppText>
    <AppText variant="headline">Entrenar</AppText>
    <View style={[styles.line, { backgroundColor: colors.border }]} />
    <View>
      <AppText variant="body">Press de banca</AppText>
      <AppText muted variant="footnote">Pecho · Barra</AppText>
    </View>
    <Button label="Guardar" onPress={noop} />
  </View>;
}

/**
 * Light and dark side by side, so the theme can be seen before picking it (Diseño 2.0, #18). A picture, not controls: the selector
 * above is what changes the theme. VoiceOver reads each one as a single element.
 */
export function ThemePreview() {
  const { resolvedMode } = useOwnlevelTheme();
  const stacked = useWindowDimensions().fontScale > 1.3;
  return <View testID="theme-preview" style={[styles.pair, stacked && styles.stacked]}>
    {themes.map(({ mode, label }) => {
      const current = mode === resolvedMode;
      return <View key={mode} testID={`theme-preview-${mode}`} accessible accessibilityRole="image"
        accessibilityLabel={`Vista previa del tema ${label.toLocaleLowerCase('es-AR')}${current ? ', en uso' : ''}`}
        style={[styles.option, !stacked && styles.half]}>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <OwnlevelThemeProvider initialMode={mode}><Sample /></OwnlevelThemeProvider>
        </View>
        {/* The element's own label says this; hidden so it is not a second «Oscuro» next to the selector's. */}
        <AppText accessibilityElementsHidden importantForAccessibility="no-hide-descendants" muted={!current} variant="footnote" style={styles.caption}>{current ? `${label} · en uso` : label}</AppText>
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: spacing.md },
  stacked: { flexDirection: 'column' },
  option: { gap: spacing.sm },
  half: { flex: 1 },
  caption: { textAlign: 'center' },
  sample: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.sm },
  line: { height: StyleSheet.hairlineWidth },
});
