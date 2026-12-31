import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { AppIcon, AppText, Button, GlassSurface, appIconSize, brandTokens, radius, screenGlow, spacing, useOwnlevelTheme } from '@/design-system';
import { NutritionRings } from '@/nutrition/day-rings';

const noop = () => undefined;
const rings = { calories: { value: 0.72, target: 1, partial: false }, protein: { value: 0.55, target: 1, partial: false } };
const week = [1, 2, 1, 3, 1, 4, 2] as const;

/** Two lines, the current period and the one before: the shape of a chart, with no number that could pass for the person's. */
function SampleChart({ height = 92 }: { height?: number }) {
  const { colors } = useOwnlevelTheme();
  return <Svg width="100%" height={height} viewBox="0 0 180 92" preserveAspectRatio="none">
    {[14, 46, 78].map(y => <Rect key={y} x={0} y={y} width={180} height={1} fill={colors.border} />)}
    <Path d="M4 70 L38 64 L72 66 L106 56 L140 58 L174 50" stroke={colors.textMuted} strokeWidth={2} fill="none" />
    <Path d="M4 62 L38 52 L72 56 L106 34 L140 38 L174 18" stroke={colors.primary} strokeWidth={3} strokeLinejoin="round" fill="none" />
  </Svg>;
}

/**
 * What the choices below change, drawn with the app's own pieces: a chart, the rings, the week's scale, a button and a glass control.
 * A picture, not controls. It is an example and says so; it has no figures.
 */
export function AppearancePreview() {
  const { colors, scheme } = useOwnlevelTheme();
  const stacked = useWindowDimensions().fontScale > 1.3;
  return <View accessible accessibilityRole="image" accessibilityLabel="Ejemplo de cómo se ve la app con lo que elegiste" testID="appearance-preview">
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <AppText muted variant="caption">EJEMPLO</AppText>
      <View style={[styles.row, stacked && styles.stacked]}>
        <NutritionRings readings={rings} size={92} gradient testID="appearance-rings" />
        <View style={stacked ? styles.wide : styles.fill}>
          <SampleChart />
          <GlassSurface interactive style={styles.glass} testID="appearance-glass"><AppIcon name="plus" color={colors.text} size={appIconSize.row} /></GlassSurface>
        </View>
      </View>
      <View style={styles.week}>{week.map((level, index) => <View key={index} style={[styles.day, { backgroundColor: scheme.intensity[level] }]} />)}</View>
      <View style={[styles.row, stacked && styles.stacked]}>
        <View style={stacked ? styles.wide : styles.fill}>
          <AppText variant="headline">Press de banca</AppText>
          <AppText muted variant="footnote">Pecho · Barra</AppText>
        </View>
        <Button label="Guardar" onPress={noop} />
      </View>
    </View>
  </View>;
}

/** One palette in small: its background with the light, a surface, the accent, a ring and a button. Drawn inside its own `ThemeScope`. */
export function PaletteMiniature() {
  const { appearance, colors, scheme } = useOwnlevelTheme();
  return <View style={[styles.mini, { backgroundColor: colors.background, experimental_backgroundImage: screenGlow(scheme, appearance.depth) }]}>
    <View style={[styles.stub, { width: '52%', backgroundColor: colors.text }]} />
    <View style={[styles.stub, { width: '34%', backgroundColor: colors.textMuted }]} />
    <View style={[styles.miniCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Svg width={26} height={26} viewBox="0 0 26 26">
        <Circle cx={13} cy={13} r={10} stroke={colors.surfaceRaised} strokeWidth={4} fill="none" />
        <Circle cx={13} cy={13} r={10} stroke={colors.action} strokeWidth={4} strokeLinecap="round" strokeDasharray="42 63" rotation={-90} origin="13,13" fill="none" />
      </Svg>
      <View style={styles.bars}>{[0.4, 0.7, 0.55, 1].map((share, index) =>
        <View key={index} style={[styles.bar, { height: 24 * share, backgroundColor: index === 3 ? colors.primary : scheme.chart[index + 1] }]} />)}</View>
    </View>
    <View style={[styles.pill, { backgroundColor: colors.action }]}><View style={[styles.stub, { width: '40%', backgroundColor: colors.onAction }]} /></View>
  </View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: brandTokens.layout.cardPadding, gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg }, stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  fill: { flex: 1 }, wide: { alignSelf: 'stretch' },
  // Over the lines, where a glass shows what it lets through.
  glass: { position: 'absolute', right: 0, bottom: 0, width: 44, height: 44, borderRadius: radius.full, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', gap: spacing.xs }, day: { flex: 1, height: 10, borderRadius: radius.full },
  mini: { height: 132, borderRadius: radius.inner, overflow: 'hidden', padding: spacing.sm, gap: 6 },
  stub: { height: 5, borderRadius: radius.full },
  miniCard: { flex: 1, borderRadius: radius.chip, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 7 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 }, bar: { width: 6, borderRadius: 2 },
  pill: { height: 20, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
});
