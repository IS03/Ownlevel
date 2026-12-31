import { memo, useId } from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Stop } from 'react-native-svg';
import { brandTokens, useOwnlevelTheme, useTweenedNumber } from '@/design-system';
import { nutritionIndicatorStops, type NutritionIndicatorStops } from './indicator-gradient';
import { ringFraction, type DayRings, type RingReading } from './day-home-model';

/** More than one turn keeps the base full, then paints the current lap in a darker champagne. */
export function ringLaps(fraction: number | null) {
  if (fraction === null || fraction <= 0) return { base: 0, excess: 0 };
  return { base: Math.min(fraction, 1), excess: fraction > 1 ? ((fraction - 1) % 1 || 1) : 0 };
}
/** What a ring actually draws, in turns: base plus the current lap (2,25 turns draws 1,25). Never more than two turns. */
export function ringDrawnTurns(fraction: number | null) {
  const { base, excess } = ringLaps(fraction);
  return base + excess;
}
const darker = (hex: string) => `#${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.74).toString(16).padStart(2, '0')).join('')}`;
/** A flat color on its way to a gradient, so a ring that leaves today does not change color in one frame. */
const toned = (flat: string, stops: NutritionIndicatorStops, tone: number) => tone >= 1 ? stops : stops.map(stop =>
  `#${[1, 3, 5].map(i => { const from = parseInt(flat.slice(i, i + 2), 16); return Math.round(from + (parseInt(stop.slice(i, i + 2), 16) - from) * tone).toString(16).padStart(2, '0'); }).join('')}`) as unknown as NutritionIndicatorStops;

function Ring({ color, gradient, radius, reading, stroke, testID, track, quietUnknown = false }: {
  color: string; gradient?: NutritionIndicatorStops; radius: number; reading: RingReading; stroke: number; testID: string; track: string;
  /** A small ring with no reading keeps a solid track (a stable circle) instead of the dotted one, which vanishes at 36 pt. */
  quietUnknown?: boolean;
}) {
  const { scheme } = useOwnlevelTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const baseId = `nutrition-base-${id}`, excessId = `nutrition-excess-${id}`;
  const fraction = ringFraction(reading);
  const { base, excess } = ringLaps(fraction);
  // A day without data: a dotted ring in a readable neutral, thinner than a track so it never looks like a zero.
  const noData = fraction === null && !quietUnknown;
  const circumference = 2 * Math.PI * radius;
  const capTurn = stroke / 2 / circumference;
  const segment = (from: number, share: number, tint: string, id?: string) => <Circle cx={80} cy={80} r={radius} fill="none" stroke={tint}
    strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${share * circumference} ${circumference}`} strokeDashoffset={-from * circumference} testID={id} />;
  // When the end cap reaches the start cap they pinch into a notch. Like Activity rings, the end gets a soft
  // shadow and is redrawn on top, so the lap reads as overlapping instead of glitching.
  const arc = (share: number, tint: string, id: string, overlapsBase = false) => {
    if (share <= 0) return null;
    if (!overlapsBase && share < 1 - 2 * capTurn) return segment(0, share, tint, id);
    const end = share * 2 * Math.PI, tail = Math.min(share, 4 * capTurn);
    return <G testID={id}>{segment(0, share, tint)}
      <Circle cx={80 + radius * Math.cos(end + capTurn)} cy={80 + radius * Math.sin(end + capTurn)} r={stroke / 2} fill="#000" opacity={0.18} />
      {segment(share - tail, tail, tint)}</G>;
  };
  return <G rotation={-90} origin="80, 80">
    {gradient ? <Defs>
      <LinearGradient id={baseId} gradientUnits="userSpaceOnUse" x1={80 - radius} y1={80 - radius} x2={80 + radius} y2={80 + radius}>
        <Stop offset="0" stopColor={gradient[0]} /><Stop offset="1" stopColor={gradient[1]} />
      </LinearGradient>
      {excess > 0 ? <LinearGradient id={excessId} gradientUnits="userSpaceOnUse" x1={80 - radius} y1={80 - radius} x2={80 + radius} y2={80 + radius}>
        <Stop offset="0" stopColor={darker(gradient[0])} /><Stop offset="1" stopColor={darker(gradient[1])} />
      </LinearGradient> : null}
    </Defs> : null}
    <Circle cx={80} cy={80} r={radius} fill="none" stroke={noData ? scheme.outline : track} strokeWidth={noData ? stroke * 0.6 : stroke}
      strokeDasharray={noData ? '12 15.1' : undefined} testID={`${testID}-${fraction === null ? 'unknown' : 'track'}`} />
    {arc(base, gradient ? `url(#${baseId})` : color, `${testID}-base`)}
    {arc(excess, gradient ? `url(#${excessId})` : darker(color), `${testID}-excess`, true)}
  </G>;
}

/** Decorative geometry only; the containing control provides exact values and data-state labels. */
export function NutritionRings({ readings, size = 148, gradient = false, tone = gradient ? 1 : 0, testID = 'nutrition-rings' }: { readings: DayRings; size?: number; gradient?: boolean; testID?: string;
  /** On the way between the flat ring (0) and the gradient one (1). */ tone?: number }) {
  const { colors, isDark } = useOwnlevelTheme();
  const stops = nutritionIndicatorStops(isDark);
  const outer = brandTokens.palette.dark.accent;
  const inner = isDark ? brandTokens.palette.dark.heroTo : colors.primary;
  const tones = tone > 0 ? { calories: toned(outer, stops.calories, tone), protein: toned(inner, stops.protein, tone) } : undefined;
  return <Svg accessibilityElementsHidden importantForAccessibility="no-hide-descendants" width={size} height={size} viewBox="0 0 160 160" testID={testID}>
    <Ring gradient={tones?.calories} color={outer} radius={69} reading={readings.calories} stroke={16} testID={`${testID}-calories`} track={colors.surfaceRaised} />
    <Ring gradient={tones?.protein} color={inner} radius={47} reading={readings.protein} stroke={16} testID={`${testID}-protein`} track={colors.surfaceRaised} />
  </Svg>;
}

/** Fractions change by thousandths: whole numbers would step. */
const TURN_PLACES = 4;
function useTurns(reading: RingReading, fill: boolean): RingReading {
  const turns = useTweenedNumber(ringFraction(reading), undefined, { fromEmpty: fill, toEmpty: true, drawn: ringDrawnTurns, places: TURN_PLACES });
  return { value: turns, target: 1, partial: reading.partial };
}
/**
 * The same rings, moving from the drawing on screen to the new one (#1047): another meal, another goal or another day. What moves is
 * the share of the goal, so two days with different goals go straight from one arc to the other. A day without data drains and ends
 * dotted; it never stops at a zero. On their own so the frames in between draw two arcs and not the text around them.
 * `fill`: a first reading grows from an empty ring; without it (the small week rings) it is simply there.
 */
export const MovingNutritionRings = memo(function MovingNutritionRings({ calories, protein, fill = false, ...rings }: {
  calories: RingReading; protein: RingReading; fill?: boolean; size?: number; gradient?: boolean; testID?: string;
}) {
  const tone = useTweenedNumber(rings.gradient ? 1 : 0, undefined, { places: 2 }) ?? 0;
  return <NutritionRings {...rings} tone={tone} readings={{ calories: useTurns(calories, fill), protein: useTurns(protein, fill) }} />;
}, (a, b) => a.size === b.size && a.gradient === b.gradient && a.testID === b.testID && a.fill === b.fill
  && (['calories', 'protein'] as const).every(key => ringFraction(a[key]) === ringFraction(b[key])));

export function NutritionCalorieRing({ reading, size = 40, testID, track, quietUnknown }: { reading: RingReading; size?: number; testID: string;
  /** For a ring drawn over a `surfaceRaised` disc, whose own track would vanish into it. */
  track?: string; quietUnknown?: boolean }) {
  const { colors } = useOwnlevelTheme();
  return <Svg accessibilityElementsHidden width={size} height={size} viewBox="0 0 160 160" testID={testID}>
    <Ring color={brandTokens.palette.dark.accent} radius={69} reading={reading} stroke={10} track={track ?? colors.surfaceRaised} testID={testID} quietUnknown={quietUnknown} />
  </Svg>;
}
