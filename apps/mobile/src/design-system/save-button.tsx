import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { layout, motion } from './brand';
import { AppIcon, appIconSize } from './icons';
import { useReduceMotion } from './motion';
import { Button } from './primitives';
import { radius } from './tokens';
import { useOwnlevelTheme } from './theme';

export type SaveButtonState = 'idle' | 'saving' | 'done' | 'error';
const HEIGHT = layout.buttonHeight;

/**
 * Primary save button that shows the save happening (Diseño 2.0, D3): it narrows into a circle with the native spinner while the
 * request runs, turns into a check once it is confirmed, and comes back with a warning sign when it failed. VoiceOver hears the
 * result. Visual only: the caller owns the write, when it is confirmed and how it is recovered; `done` is never assumed here, and an
 * unknown outcome is not an `error` (that flow keeps its own «Comprobar» / «Reintentar»). With Reduce Motion nothing narrows.
 */
export function SaveButton({ label, state, error, disabled, onPress, testID, capsule = false, numeric = false }: {
  label: string; state: SaveButtonState;
  /** What failed, in the screen's own words. Announced on entering `error`; the screen keeps showing it. */
  error?: string | null;
  disabled?: boolean; onPress: () => void; testID?: string; capsule?: boolean; numeric?: boolean;
}) {
  const { colors } = useOwnlevelTheme(), reduced = useReduceMotion();
  const [width, setWidth] = useState(0);
  const shrink = useSharedValue(0);
  const working = state === 'saving' || state === 'done';
  useEffect(() => {
    const target = working ? 1 : 0;
    shrink.set(reduced ? target : withTiming(target, { duration: motion.duration.fast }));
  }, [reduced, shrink, working]);
  // Only a change into a result speaks: a button that mounts already done or failed says nothing.
  const previous = useRef(state);
  useEffect(() => {
    if (previous.current === state) return;
    previous.current = state;
    if (state === 'done') AccessibilityInfo.announceForAccessibility('Guardado');
    else if (state === 'error') AccessibilityInfo.announceForAccessibility(error || 'No se guardó');
  }, [error, state]);
  const pill = useAnimatedStyle(() => width > 0 ? {
    width: width - (width - HEIGHT) * shrink.value,
    borderRadius: capsule ? radius.full : radius.button + (HEIGHT / 2 - radius.button) * shrink.value,
  } : {});
  if (!working) return <View onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    <Button capsule={capsule} numeric={numeric} label={label} icon={state === 'error' ? 'warning' : undefined} disabled={disabled}
      accessibilityHint={state === 'error' ? error || 'No se guardó' : undefined} onPress={onPress} testID={testID} />
  </View>;
  return <View style={styles.row} onLayout={event => { if (!width) setWidth(event.nativeEvent.layout.width); }}>
    <Animated.View accessible accessibilityRole="button" accessibilityLabel={state === 'saving' ? 'Guardando' : 'Guardado'}
      accessibilityState={{ disabled: true, busy: state === 'saving' }} style={[styles.pill, { backgroundColor: colors.action }, pill]} testID={testID}>
      {state === 'saving' ? <ActivityIndicator color={colors.onAction} /> : <AppIcon name="checkmark" color={colors.onAction} size={appIconSize.tabBar} />}
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  row: { alignItems: 'center' },
  pill: { height: HEIGHT, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
