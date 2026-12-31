import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { AppText, DrawIn, brandTokens, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { formatValue } from './progress-format';
import { nutritionValue } from './nutrition-values';
import { ChartBar, ChartMarker } from './chart-marks';
import { ChartScrub } from './chart-scrub';
import { haptics } from '@/platform/haptics';
import { addDays, daysBetween, shortRange, type DateRange } from './progress-range';

type BarValue = { value: number | null; target?: number | null; partial?: boolean; soft?: boolean };
export type FittedPoint = DateRange & BarValue & { key: string; text: string; kind?: string; companion?: BarValue };
/** One full-period plot. Touching or dragging chooses the closest real date; VoiceOver steps through the same observations. */
export function FittedChart({ points, range, mode, selectedKey, onSelect, testID, label, unit, color, bounds, connect = false, bands = [], currentTarget, valueType, showScale = true, showExtrema = false, highlightLast = false, maxBarWidth = spacing.xl, selectedDate, alignExtrema = false }: {
  points: FittedPoint[]; range: DateRange; mode: 'bars' | 'dots'; selectedKey: string | null; onSelect: (key: string) => void;
  /** Linked plots select exact calendar dates, even where one of the series has a gap. */
  selectedDate?: string | null; alignExtrema?: boolean;
  showScale?: boolean; showExtrema?: boolean; highlightLast?: boolean; maxBarWidth?: number; currentTarget?: number | null; valueType?: 'integer' | 'decimal' | 'duration';
  testID: string; label?: string; unit?: string; color?: string; bounds?: {low: number; high: number}; connect?: boolean; bands?: (DateRange & {label: string})[];
}) {
  const { colors } = useOwnlevelTheme(), {fontScale} = useWindowDimensions();
  const [width, setWidth] = useState(300), height = 150, pad = spacing.md;
  const ink = color ?? colors.primary;
  const padX = Math.max(pad, maxBarWidth / 2);
  const roomForExtrema = fontScale <= 1.3 && width >= 260;
  const paintExtrema = showExtrema && roomForExtrema;
  const rightPad = (showExtrema || alignExtrema) && roomForExtrema ? Math.max(padX, spacing.xxxl + spacing.lg) : padX;
  const widthForDates = Math.max(0, width - padX - rightPad), daySpan = daysBetween(range.start, range.end) - 1;
  const paired = mode === 'bars' && points.some(point => point.companion !== undefined);
  const values = [...(currentTarget == null ? [] : [currentTarget]), ...points.flatMap(p =>
    [p.value, p.target, p.companion?.value, p.companion?.target].filter((v): v is number => v !== null && v !== undefined))];
  const low = bounds?.low ?? (mode === 'bars' ? Math.min(0,...values) : Math.min(...values));
  const high = bounds?.high ?? Math.max(mode === 'bars' ? 1 : -Infinity,...values);
  const x = (start: string, end = start) => daySpan === 0 ? (width - rightPad + padX) / 2
    : padX + Math.max(0, Math.min(1, (daysBetween(range.start, start) - 1 + (daysBetween(start, end) - 1) / 2) / daySpan)) * widthForDates;
  const y = (v: number) => high === low ? height/2 : pad + (high-v)/(high-low)*(height-2*pad);
  const baseline = y(0);
  const lastKey = highlightLast ? [...points].reverse().find(p => p.value !== null)?.key : undefined;
  const selected = points.findIndex(p => p.key === selectedKey), inspected = points[selected];
  const linked = selectedDate !== undefined;
  const dragging = useRef(false), dragged = useRef(false), lastPicked = useRef<string | null>(linked ? selectedDate : selectedKey);
  const pick = (key: string, toggle = true) => { if (toggle || lastPicked.current !== key) {
    lastPicked.current = key; haptics.selection(); onSelect(key);
  }};
  const nearestAt = (at: number) => {
    let nearest = 0;
    points.forEach((p, i) => { if (Math.abs(x(p.start, p.end) - at) < Math.abs(x(points[nearest].start, points[nearest].end) - at)) nearest = i; });
    return nearest;
  };
  /** The date under a horizontal position (linked plots) or the point nearest to it. */
  const keyAt = (at: number) => {
    if (!Number.isFinite(at)) return null;
    if (!linked) return points[nearestAt(at)]?.key ?? null;
    const ratio = widthForDates ? Math.max(0, Math.min(1, (at - padX) / widthForDates)) : 0;
    return addDays(range.start, Math.round(ratio * daySpan));
  };
  const pickAt = (at: number, toggle = true) => { const key = keyAt(at); if (key !== null) pick(key, toggle); };
  const step = (delta: number) => {
    if (linked && selected < 0 && selectedDate) {
      const point = delta > 0 ? points.find(p => p.start > selectedDate) : [...points].reverse().find(p => p.end < selectedDate);
      if (point) pick(point.start);
      return;
    }
    const next = selected < 0 ? (delta > 0 ? 0 : points.length - 1) : Math.max(0, Math.min(points.length - 1, selected + delta));
    const point = points[next];
    if (point && next !== selected) pick(linked ? point.start : point.key);
  };
  const dated = (d: string) => shortRange({start:d,end:d},range.end);
  const ticks = fontScale > 1.3 ? [range.start,range.end] : [range.start, new Date((Date.parse(range.start)+Date.parse(range.end))/2).toISOString().slice(0,10),range.end];
  const barWidth = Math.max(1, Math.min(maxBarWidth, (width-padX-rightPad)/Math.max(1,points.length)*0.65));
  const inkWidth = paired ? Math.max(1, barWidth / 2 - 1) : barWidth;
  const renderBar = (bar: BarValue, key: string, companion = false) => {
    const v = bar.value;
    if (v === null) return null;
    return <ChartBar testID={`${testID}-bar-ink-${key}${companion ? '-B' : ''}`} enter={false} zeroColor={colors.textMuted}
      height={v === 0 ? 1 : Math.max(2, Math.abs(y(v) - baseline))} zero={v === 0} negative={v < 0}
      soft={!!(bar.partial || bar.soft)} color={companion ? colors.textMuted : ink}
      style={{ position: 'absolute', width: inkWidth, ...(paired ? companion ? { right: 0 } : { left: 0 } : {}),
        ...(v < 0 ? { top: baseline } : { bottom: height - baseline }) }} />;
  };
  const number = (v: number) => unit==='kcal'||unit==='g'?nutritionValue(v,unit):formatValue(v,unit??null,valueType);
  // What is drawn, not what was asked for: while another period loads, the marks on screen are still these ones.
  const drawing = `${mode}:${points[0]?.start}:${points.at(-1)?.end}:${unit ?? ''}:${paired}`;
  const at = selectedDate ? x(selectedDate) : inspected ? x(inspected.start, inspected.end) : null;
  const marker = at === null ? null : <ChartMarker testID={`${testID}-cursor`} kind={mode} x={at} width={Math.max(spacing.lg, barWidth + spacing.sm)}
    top={inspected && inspected.value !== null ? y(inspected.value) : null} />;
  const hasScale = values.length > 0 && Number.isFinite(low) && Number.isFinite(high);
  return <View testID={testID} style={styles.wrap} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {(showScale || (showExtrema && !paintExtrema)) && hasScale ?<AppText numeric muted variant="caption">Escala · {number(low)} – {number(high)}</AppText>:null}
    <ChartScrub scrubID={`${testID}-scrub`} selected={linked ? selectedDate : selectedKey} keyAt={keyAt} onSelect={onSelect} enabled={points.length > 0}>
    <Pressable testID={`${testID}-plot`} accessibilityRole="adjustable" accessibilityLabel={`${label ? `${label}. ` : ''}${inspected?.text ?? (selectedDate ? `${dated(selectedDate)}, sin dato en esta fecha.` : 'Gráfico del período completo. Deslizá hacia arriba o abajo para recorrer los datos.')}`}
      accessibilityActions={[{name:'increment',label:'Dato siguiente'},{name:'decrement',label:'Dato anterior'}]}
      onAccessibilityAction={event => step(event.nativeEvent.actionName === 'decrement' ? -1 : 1)}
      onPressIn={() => { dragging.current = false; dragged.current = false; lastPicked.current = linked ? selectedDate : selectedKey; }}
      onLongPress={event => { dragging.current = true; dragged.current = true; pickAt(event.nativeEvent.locationX, false); }}
      onTouchMove={event => { if (dragging.current) pickAt(event.nativeEvent.locationX, false); }}
      onPressOut={() => { dragging.current = false; }}
      onPress={event => { if (!dragged.current) pickAt(event.nativeEvent.locationX); }}
      style={{height,minHeight:brandTokens.layout.minTouch,overflow:'hidden'}}>
      <Svg width="100%" height={height} pointerEvents="none" accessibilityElementsHidden>
        {currentTarget != null ? <Line testID={`${testID}-target`} x1={0} x2={width} y1={y(currentTarget)} y2={y(currentTarget)} stroke={colors.textMuted} strokeWidth={1} strokeDasharray="4 3" /> : null}
        {points.map(p=>bands.some(b=>p.start>=b.start&&p.start<=b.end)?<Rect testID={`${testID}-stage-${p.key}`} key={`stage-${p.key}`} x={Math.max(0,x(p.start,p.end)-Math.max(barWidth,width/Math.max(1,points.length))/2)} width={Math.max(barWidth,width/Math.max(1,points.length))} y={0} height={height} fill={colors.border} opacity={0.5} />:null)}
        {points.map(p=>p.target!==null&&p.target!==undefined?<Line key={`target-point-${p.key}`} testID={`${testID}-target-point-${p.key}`} x1={x(p.start,p.end)-barWidth/2} x2={x(p.start,p.end)-barWidth/2+inkWidth} y1={y(p.target)} y2={y(p.target)} stroke={colors.textMuted} strokeWidth={1} />:null)}
        {paired ? points.map(p => p.companion?.target == null ? null : <Line key={`target-B-${p.key}`}
          x1={x(p.start,p.end)+barWidth/2-inkWidth} x2={x(p.start,p.end)+barWidth/2}
          y1={y(p.companion.target)} y2={y(p.companion.target)} stroke={colors.textMuted} strokeWidth={1} />) : null}
        {!paired ? points.map((p,i) => p.target !== null && p.target !== undefined && i>0 && points[i-1].target !== null && points[i-1].target !== undefined
          ? <Line testID={`${testID}-target-${p.key}`} key={`target-${p.key}`} x1={x(points[i-1].start,points[i-1].end)} y1={y(points[i-1].target!)} x2={x(p.start,p.end)} y2={y(p.target)} stroke={colors.textMuted} strokeWidth={1} strokeDasharray="4 3" /> : null) : null}
        {mode === 'bars' && baseline >= 0 && baseline <= height
          ? <Line testID={`${testID}-baseline`} x1={0} x2={width} y1={baseline} y2={baseline} stroke={colors.border} strokeWidth={StyleSheet.hairlineWidth} />
          : null}
      </Svg>
      {mode === 'bars' ? marker : null}
      <DrawIn id={drawing} from={mode === 'bars' ? 'base' : 'left'} origin={baseline / height} testID={`${testID}-drawing`}>
      {connect ? <Svg style={StyleSheet.absoluteFill} width="100%" height={height} pointerEvents="none" accessibilityElementsHidden>
        {points.map((p,i) => i>0 && p.value!==null && points[i-1].value!==null ? <Line testID={`${testID}-line-${p.key}`} key={p.key} x1={x(points[i-1].start,points[i-1].end)} y1={y(points[i-1].value!)} x2={x(p.start,p.end)} y2={y(p.value)} stroke={ink} strokeWidth={1.5} /> : null)}
      </Svg> : null}
      {points.map(p => <View key={p.key} accessible={false} pointerEvents="none" testID={`${testID}-${p.key}-${p.kind ?? (p.value===null?'gap':mode==='bars'?'bar':'mark')}`} accessibilityLabel={p.text} accessibilityState={{selected:p.key===selectedKey}}
        style={[styles.mark,{borderRadius:radius.inner,left:x(p.start,p.end)-barWidth/2,width:barWidth,bottom:0, backgroundColor:'transparent'}]}>
        {mode === 'bars' ? <>{renderBar(p, p.key)}{p.companion ? renderBar(p.companion, p.key, true) : null}</>
          : p.value === null ? null : p.key === lastKey
            ? <View testID={`${testID}-last`} style={[styles.halo, { top: y(p.value) - spacing.lg / 2, backgroundColor: colors.brandSubtle }]}>
              <View style={[styles.dot, { width: spacing.sm, height: spacing.sm, backgroundColor: ink }]} />
            </View>
            : <View style={[styles.dot, { position: 'absolute', top: y(p.value) - spacing.xs / 2, backgroundColor: ink }]} />}
      </View>)}
      </DrawIn>
      {mode === 'dots' ? marker : null}
      {paintExtrema && hasScale ? [...new Set([high, low])].map((value, index) => <AppText key={value}
        testID={`${testID}-${index === 0 ? 'max' : 'min'}`} numeric muted variant="caption"
        style={[styles.extreme, { top: Math.max(0, Math.min(height - spacing.lg, y(value) - spacing.sm)) }]}>
        {number(value)}
      </AppText>) : null}
    </Pressable>
    </ChartScrub>
    {/* The dates share the plot's width: the room kept for the highest and lowest values is not part of the period. */}
    <View testID={`${testID}-axis`} style={[styles.axis, { marginRight: rightPad - padX }]}>{paired
      ? ['Inicio', 'Fin'].map(tick => <AppText key={tick} muted variant="caption">{tick}</AppText>)
      : [...new Set(ticks)].map(d => <AppText key={d} muted numeric variant="caption" style={styles.tick}>{dated(d)}</AppText>)}</View>
    {bands.length ? <View testID={`${testID}-stage-names`} style={styles.names} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{bands.map((b,i)=><AppText key={i} testID={`${testID}-stage-name-${b.start}`} muted variant="caption">{b.label}</AppText>)}</View> : null}
    {points.some(p => p.target != null || p.companion?.target != null)
      ? <AppText muted variant="caption">{paired ? 'Marca horizontal' : 'Línea punteada'} · objetivo histórico</AppText> : null}
  </View>;
}
const styles = StyleSheet.create({
  dot: { width: spacing.xs, height: spacing.xs, borderRadius: radius.full },
  halo: { position: 'absolute', width: spacing.lg, height: spacing.lg, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  extreme: { position: 'absolute', right: 0, maxWidth: spacing.xxxl + spacing.md, textAlign: 'right' },
  wrap:{gap:spacing.xs},mark:{position:'absolute',top:0,alignItems:'center'},axis:{flexDirection:'row',justifyContent:'space-between',gap:spacing.sm},tick:{flexShrink:1},names:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm}});
