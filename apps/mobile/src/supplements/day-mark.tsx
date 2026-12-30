import { View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Line, Path, Rect } from 'react-native-svg';
import { useId } from 'react';

import { useOwnlevelTheme } from '@/design-system';
import type { DayKind } from './history-model';

const SIZE = 14, C = SIZE / 2, R = 5, W = 1.5;

/**
 * What a day was, drawn (#1017). One language for calendar, legend and list: champagne = something was taken, and how much of the shape
 * is filled says how whole it was; a dash = left out on purpose; an empty ring = nothing recorded, which is not the same as nothing
 * taken. Always next to its words (legend, list, accessibility label), never the only way to know.
 */
export function DayMark({ kind, extra = false }: { kind: DayKind; extra?: boolean }) {
  const { colors } = useOwnlevelTheme();
  const clip = useId();
  const took = colors.primary, none = colors.textMuted;
  const ring = (color: string) => <Circle cx={C} cy={C} fill="none" r={R} stroke={color} strokeWidth={W} />;
  const dash = (color: string, half = 3) => <Line stroke={color} strokeLinecap="round" strokeWidth={W} x1={C - half} x2={C + half} y1={C} y2={C} />;
  const plus = (x: number, y: number, arm: number) => <Path d={`M${x - arm} ${y}H${x + arm}M${x} ${y - arm}V${y + arm}`} stroke={took} strokeLinecap="round" strokeWidth={W} />;
  const shape = () => {
    switch (kind) {
      case 'complete': return <Circle cx={C} cy={C} fill={took} r={R + W / 2} />;
      // Whole takes and others left out: the whole disc, with the dash of what was omitted.
      case 'mixed': return <><Circle cx={C} cy={C} fill={took} r={R + W / 2} />{dash(colors.field, 2.5)}</>;
      // Whole takes and others with nothing recorded: three quarters.
      case 'incomplete': return <>{ring(took)}<Path d={`M${C} ${C}V${C - R}A${R} ${R} 0 1 1 ${C - R} ${C}Z`} fill={took} /></>;
      case 'partial': return <>{ring(took)}<Path d={`M${C} ${C - R}A${R} ${R} 0 0 0 ${C} ${C + R}Z`} fill={took} /></>;
      // Closed on purpose: the same half in a square, so it is told apart from a half that is still open.
      case 'partial_closed': return <><Defs><ClipPath id={clip}><Rect height={SIZE} width={C} x={0} y={0} /></ClipPath></Defs>
        <Rect fill="none" height={9} rx={2} stroke={took} strokeWidth={W} width={9} x={2.5} y={2.5} /><Rect clipPath={`url(#${clip})`} fill={took} height={9} rx={2} width={9} x={2.5} y={2.5} /></>;
      case 'skipped': return dash(none, 4);
      case 'partly_skipped': return <>{ring(none)}{dash(none, 2.25)}</>;
      case 'unknown': return ring(none);
      case 'not_scheduled': return <Circle cx={C} cy={C} fill={none} r={1.5} />;
      case 'additional': return plus(C, C, 4);
      case 'pending': return <><Path d={`M${C - 2.5} ${C - 2.5}a2.5 2.5 0 1 1 3.6 2.2q-1.1 .6 -1.1 1.8`} fill="none" stroke={none} strokeLinecap="round" strokeWidth={W} /><Circle cx={C} cy={C + 4.5} fill={none} r={1} /></>;
      case 'unread': return <>{[-4, 0, 4].map(x => <Circle key={x} cx={C + x} cy={C} fill={none} r={1.1} />)}</>;
      case 'outside': case 'future': return null;
    }
  };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: SIZE, width: SIZE }} testID={`day-mark-${kind}`}>
      <Svg height={SIZE} width={SIZE}>{shape()}</Svg>
      {/* Its own drawing beside the mark, which stays centred under the number: an SVG clips whatever leaves its bounds. */}
      {extra ? <View style={{ left: SIZE + 1, position: 'absolute' }} testID="day-mark-extra"><Svg height={SIZE} width={8}>{plus(4, C, 2.5)}</Svg></View> : null}
    </View>
  );
}
