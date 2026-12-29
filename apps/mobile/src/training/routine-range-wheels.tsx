import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, brandTokens, radius, spacing, useOwnlevelTheme } from '@/design-system';
import type { RangeWheel, RoutineRangeWheelsProps } from './routine-range-wheels.types';
const HEIGHT = brandTokens.layout.inputHeight;
function Wheel({ wheel, ...props }: Omit<RoutineRangeWheelsProps, 'wheels'> & { wheel: RangeWheel }) {
  const { colors } = useOwnlevelTheme();
  const ref = useRef<ScrollView>(null), { choices: values, value: selected } = wheel;
  const selectedIndex = values.indexOf(selected);
  const moving = useRef(false), settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (settleTimer.current) clearTimeout(settleTimer.current); }, []);
  const settle = (y: number) => { moving.current = false; const index = Math.max(0, Math.min(values.length - 1, Math.round(y / HEIGHT))); props.onChange(wheel.key, values[index]!); };
  useEffect(() => { if (!moving.current) ref.current?.scrollTo({ y: selectedIndex * HEIGHT, animated: false }); }, [selectedIndex]);
  return <View style={styles.wheel}>
    <AppText muted variant="caption">{wheel.key === 'min' ? 'MÍNIMO' : 'MÁXIMO'}</AppText>
    <View style={styles.window}>
      <View pointerEvents="none" style={[styles.selection, { backgroundColor: colors.surfaceRaised }]} />
      <ScrollView showsHorizontalScrollIndicator={false} ref={ref} scrollEnabled={!props.disabled} snapToInterval={HEIGHT} decelerationRate="fast" showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingVertical: HEIGHT }} accessibilityRole="adjustable" accessibilityLabel={wheel.label}
        accessibilityValue={{ text: props.format(selected) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={event => { if (props.disabled) return; const index = Math.max(0, Math.min(values.length - 1, selectedIndex + (event.nativeEvent.actionName === 'increment' ? 1 : -1))); props.onChange(wheel.key, values[index]!); }}
        onScrollBeginDrag={() => { moving.current = true; if (settleTimer.current) clearTimeout(settleTimer.current); }}
        onScrollEndDrag={event => { const y = event.nativeEvent.contentOffset.y; settleTimer.current = setTimeout(() => settle(y), 100); }}
        onMomentumScrollBegin={() => { if (settleTimer.current) clearTimeout(settleTimer.current); }}
        onMomentumScrollEnd={event => { if (settleTimer.current) clearTimeout(settleTimer.current); settle(event.nativeEvent.contentOffset.y); }}>
        {values.map(value => <View key={value ?? 'empty'} style={styles.option}><AppText muted={value !== selected} numeric variant={value === selected ? 'title2' : 'body'}>{props.format(value)}</AppText></View>)}
      </ScrollView>
    </View>
  </View>;
}
export function RoutineRangeWheels({ wheels, ...props }: RoutineRangeWheelsProps) { return <View style={styles.row}>{wheels.map(wheel => <Wheel key={wheel.key} wheel={wheel} {...props} />)}</View>; }
const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: spacing.sm }, wheel: { alignItems: 'center', flex: 1, gap: spacing.xs }, window: { height: HEIGHT * 3, width: '100%' }, option: { height: HEIGHT, alignItems: 'center', justifyContent: 'center' }, selection: { position: 'absolute', top: HEIGHT, height: HEIGHT, left: 0, right: 0, borderRadius: radius.input } });
