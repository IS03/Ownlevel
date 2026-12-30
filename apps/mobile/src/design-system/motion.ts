import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { motion } from './brand';

// Brand motion (IDENTIDAD.md § Movimiento y vibración): 200/300 ms, press to 95 %.
// With Reduce Motion on, nothing scales or slides: only fades/opacity.
export const motionDurations = motion.duration;
export const pressScale = motion.pressScale;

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
