/**
 * F4 spike (B4): OWNLEVEL's own front/back body map on react-native-svg. No provider artwork.
 * Primary regions in the accent, secondary in a soft accent, the rest neutral. Each view is one
 * accessible image whose label names its highlighted regions; the visible list below it is the
 * text alternative (color is never the only signal).
 */
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { AppText, spacing, useOwnlevelTheme } from '@/design-system';
import type { MuscleRegion } from './catalog-types';
import { REGION_LABELS } from './catalog-search';

type Shape =
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; r: number }
  | { kind: 'path'; d: string };

const SECONDARY_OPACITY = 0.4;

const mirror = (cx: number, cy: number, rx: number, ry: number): Shape[] =>
  [{ kind: 'ellipse', cx, cy, rx, ry }, { kind: 'ellipse', cx: 100 - cx, cy, rx, ry }];

const FRONT: Partial<Record<MuscleRegion, Shape[]>> = {
  'deltoides-lateral': mirror(22, 50, 4, 8),
  'deltoides-anterior': mirror(29, 47, 6, 8),
  pecho: mirror(41, 56, 9.5, 7.5),
  biceps: mirror(23, 74, 5, 11),
  antebrazo: mirror(20, 100, 4.5, 13),
  abdomen: [{ kind: 'rect', x: 43, y: 66, width: 14, height: 38, r: 5 }],
  oblicuos: mirror(37, 86, 4, 13),
  aductores: mirror(46.5, 132, 3, 15),
  cuadriceps: mirror(40, 140, 7.5, 22),
};

const BACK: Partial<Record<MuscleRegion, Shape[]>> = {
  trapecio: [{ kind: 'path', d: 'M50 28 L35 44 L44 46 L50 64 L56 46 L65 44 Z' }],
  'deltoides-lateral': mirror(22, 50, 4, 8),
  'deltoides-posterior': mirror(29, 47, 6, 8),
  triceps: mirror(23, 74, 5, 11),
  antebrazo: mirror(20, 100, 4.5, 13),
  'espalda-media': [{ kind: 'rect', x: 44, y: 64, width: 12, height: 20, r: 4 }],
  dorsal: mirror(38, 78, 7, 15),
  lumbares: [{ kind: 'rect', x: 44, y: 88, width: 12, height: 16, r: 4 }],
  gluteos: mirror(43, 117, 8, 9),
  isquiotibiales: mirror(41, 146, 7, 20),
  gemelos: mirror(41, 184, 5, 13),
};

/** Neutral body parts that are never a region. */
const BODY: Shape[] = [
  { kind: 'rect', x: 46, y: 22, width: 8, height: 8, r: 3 },
  ...mirror(19, 118, 3.5, 5),
  ...mirror(41, 207, 6, 4),
];
const FRONT_EXTRA: Shape[] = [...mirror(41, 182, 5, 15)];

function ShapeView({ shape, fill, stroke, opacity = 1 }: { shape: Shape; fill: string; stroke: string; opacity?: number }) {
  if (shape.kind === 'ellipse') return <Ellipse cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} fill={fill} fillOpacity={opacity} stroke={stroke} strokeWidth={0.6} />;
  if (shape.kind === 'rect') return <Rect x={shape.x} y={shape.y} width={shape.width} height={shape.height} rx={shape.r} fill={fill} fillOpacity={opacity} stroke={stroke} strokeWidth={0.6} />;
  return <Path d={shape.d} fill={fill} fillOpacity={opacity} stroke={stroke} strokeWidth={0.6} />;
}

function regionList(regions: readonly MuscleRegion[]) {
  return regions.map((region) => REGION_LABELS[region].toLocaleLowerCase('es-AR')).join(', ');
}

function BodyView({ title, map, extra, primary, secondary }: {
  title: string; map: Partial<Record<MuscleRegion, Shape[]>>; extra: Shape[];
  primary: readonly MuscleRegion[]; secondary: readonly MuscleRegion[];
}) {
  const { colors } = useOwnlevelTheme();
  const shown = (Object.keys(map) as MuscleRegion[]);
  const p = shown.filter((region) => primary.includes(region)), s = shown.filter((region) => secondary.includes(region));
  const label = `${title}. ${p.length ? `Principales: ${regionList(p)}.` : ''} ${s.length ? `Secundarios: ${regionList(s)}.` : ''}`.trim();
  // Secondary = the accent at reduced opacity: brandSubtle was indistinguishable from the neutral fill in light mode.
  const fillFor = (region: MuscleRegion) => primary.includes(region) || secondary.includes(region) ? colors.primary : colors.surfaceRaised;
  const opacityFor = (region: MuscleRegion) => !primary.includes(region) && secondary.includes(region) ? SECONDARY_OPACITY : 1;
  return <View style={styles.view} accessible accessibilityRole="image" accessibilityLabel={label}>
    <Svg width={110} height={240} viewBox="0 0 100 220">
      <G>
        <Circle cx={50} cy={13} r={10} fill={colors.surfaceRaised} stroke={colors.border} strokeWidth={0.6} />
        {[...BODY, ...extra].map((shape, index) => <ShapeView key={`b${index}`} shape={shape} fill={colors.surfaceRaised} stroke={colors.border} />)}
        {shown.map((region) => (map[region] ?? []).map((shape, index) => <ShapeView key={`${region}${index}`} shape={shape} fill={fillFor(region)} opacity={opacityFor(region)} stroke={colors.border} />))}
      </G>
    </Svg>
    <AppText variant="caption" muted>{title}</AppText>
  </View>;
}

export function MuscleMap({ primary, secondary }: { primary: readonly MuscleRegion[]; secondary: readonly MuscleRegion[] }) {
  const { colors } = useOwnlevelTheme();
  return <View style={{ gap: spacing.md }}>
    <View style={styles.views}>
      <BodyView title="Vista anterior" map={FRONT} extra={FRONT_EXTRA} primary={primary} secondary={secondary} />
      <BodyView title="Vista posterior" map={BACK} extra={[]} primary={primary} secondary={secondary} />
    </View>
    <View style={{ gap: spacing.xs }}>
      <View style={styles.legend}><View style={[styles.swatch, { backgroundColor: colors.primary }]} /><AppText variant="subheadline">Principales: {primary.length ? regionList(primary) : 'sin datos'}</AppText></View>
      <View style={styles.legend}><View style={[styles.swatch, { backgroundColor: colors.primary, opacity: SECONDARY_OPACITY }]} /><AppText variant="subheadline">Secundarios: {secondary.length ? regionList(secondary) : 'sin datos'}</AppText></View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  views: { flexDirection: 'row', justifyContent: 'space-around' },
  view: { alignItems: 'center', gap: spacing.xs },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  swatch: { width: 12, height: 12, borderRadius: 3 },
});
