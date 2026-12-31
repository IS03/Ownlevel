import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { Easing, LinearTransition } from 'react-native-reanimated';

import { motion } from './brand';

// Brand motion (IDENTIDAD.md § Movimiento y vibración): 200/300 ms, press to 95 %.
// With Reduce Motion on, nothing scales or slides: only fades/opacity.
export const motionDurations = motion.duration;
export const pressScale = motion.pressScale;

/**
 * The two curves of the app (#1047, docs/product/specs/interaction-polish.md § Sistema de movimiento):
 * - `count`: a drawing that goes along with a number that counts (rings, fills). Same cubic ease-out as `AnimatedNumber`.
 * - `move`: everything that changes place or size on its own (bars of a chart, a line being drawn, content coming in). Brand curve.
 * Worklets: pass them to `withTiming` on the UI thread. An interrupted animation always leaves from what is on screen.
 */
export const motionTiming = {
  count: { duration: motion.duration.base, easing: Easing.out(Easing.cubic) },
  move: { duration: motion.duration.base, easing: Easing.bezier(...motion.easing) },
  /** The entrance of a whole chart: one clock for the line and its points, or for every bar. */
  draw: { duration: motion.duration.slow + motion.duration.fast, easing: Easing.bezier(...motion.easing) },
};

/** Rows that change place keeping their identity (same `key`), and any selection that slides. With Reduce Motion they are just there. */
export const reorderTransition = (reduced: boolean) => reduced ? undefined
  : LinearTransition.springify().damping(motion.spring.damping).stiffness(motion.spring.stiffness).mass(motion.spring.mass);

/** The last answer of the system: a screen that mounts later starts from it, so nothing moves in the frames before it is asked again. */
let lastKnown = false;

export function useReduceMotion(): boolean {
  const [reduced, setReduced] = useState(lastKnown);
  useEffect(() => {
    let alive = true;
    const update = (value: boolean) => { lastKnown = value; if (alive) setReduced(value); };
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then(update)
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', update);
    return () => { alive = false; subscription?.remove(); };
  }, []);
  return reduced;
}

/**
 * True once `on` went from off to on while this component was on screen. What was already so when it appeared, or was only
 * learnt later (undefined first), is not a change.
 */
export function useTurnedOn(on: boolean | undefined): boolean {
  const [seen, setSeen] = useState({ on, turned: false });
  if (seen.on !== on) setSeen({ on, turned: seen.on === false && on === true });
  return seen.turned;
}

/** Pressed feedback for controls: scale to 95 %, or a fade when Reduce Motion is on. */
export function pressedStyle(pressed: boolean, reduceMotion: boolean) {
  if (!pressed) return null;
  return reduceMotion ? { opacity: 0.7 } : { transform: [{ scale: pressScale }] };
}
