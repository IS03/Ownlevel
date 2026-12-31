import { useEffect, useRef, useState } from 'react';
import type { TextProps } from 'react-native';

import { motion } from './brand';
import { useReduceMotion } from './motion';
import { AppText, type AppTextVariant } from './primitives';

/** Rings and the totals that move with them; a number on its own is shorter (`AnimatedNumber`). */
const DURATION = motion.duration.slow + 150;
/** A frame longer than this was a pause, not a frame. */
const LONGEST_FRAME = 64;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Frames in between keep the target's precision (1.674 never reads as 1.674,37 mid-count). */
const decimals = (n: number) => Math.min(2, (String(n).split('.')[1] ?? '').length);
const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;
/** The decimals a final text shows ("111,5 kg" → 1): the frames in between show exactly those. */
const shownPlaces = (text: string) => (/,(\d+)/.exec(text)?.[1] ?? '').length;
/**
 * A frame in between, with every decimal of the final text. The formatters drop a trailing zero (111,0 → "111"), which would make the
 * number narrower for one frame: that frame shows the next tenth instead, so the width stays put while it counts.
 */
function frameValue(from: number, to: number, t: number, places: number) {
  const value = round(from + (to - from) * easeOut(t), places), units = 10 ** places;
  return places > 0 && value !== to && Math.round(value * units) % 10 === 0 ? round(value + Math.sign(to - from) / units, places) : value;
}

/**
 * Counts from the value on screen to the new one after a change (rings and totals move with it).
 * Missing never animates: to or from null it switches at once (missing ≠ zero). Reduce Motion switches at once.
 * `fromEmpty` (a ring, never a text): a first value arriving after mount counts up from an empty ring instead of switching. The 0 is
 * only the drawing's starting point for that value; it is never returned for a missing reading, and the mount itself never animates.
 * `toEmpty` (a ring, never a text): a confirmed value going back to missing (an undone first reading) drains to an empty ring, then
 * returns null. The numbers in between are only the drawing on its way out; whatever reads the value (text, VoiceOver) already has null.
 * `drawn` (with `toEmpty`): the value that draws the same as the one on screen. Draining starts there, so a ring past its goal
 * (18.000 / 8.000 draws 1,25 turns) only shrinks, instead of a lap growing back when the count crosses a whole turn.
 * `places`: decimals of the frames in between (the target's own by default). `startFrom`: the mount itself counts, once, from this
 * value (an end-of-workout summary); without it the mount shows the final value. `delay` holds the first frame, for an entrance.
 */
export function useTweenedNumber(target: number | null, duration = DURATION, { fromEmpty = false, toEmpty = false, drawn, places, startFrom, delay = 0 }: {
  fromEmpty?: boolean; toEmpty?: boolean; drawn?: (value: number) => number; places?: number; startFrom?: number; delay?: number;
} = {}): number | null {
  const reduced = useReduceMotion();
  const [shown, setShown] = useState<{ to: number | null; value: number | null }>({ to: target, value: reduced || target === null ? target : startFrom ?? target });
  const onScreen = useRef<number | null>(shown.value);
  useEffect(() => {
    const start = onScreen.current === null && fromEmpty && target !== null ? 0 : onScreen.current;
    // Draining to missing: the drawing runs to 0 from what it shows, the hook ends on null (missing ≠ zero).
    const draining = toEmpty && target === null && start !== null && start !== 0;
    const from = draining && drawn && start !== null ? drawn(start) : start;
    const to = draining ? 0 : target;
    if (reduced || from === null || to === null || from === to) {
      onScreen.current = target;
      setShown({ to: target, value: target });
      return;
    }
    // Time the thread spent on something else (mounting a day's list) is not part of the count: it goes on from where it was.
    let last = Date.now(), elapsed = -delay;
    let frame = requestAnimationFrame(function step() {
      const now = Date.now();
      elapsed += Math.min(now - last, LONGEST_FRAME); last = now;
      const t = Math.max(0, Math.min(1, elapsed / duration));
      const value = t >= 1 ? target : t === 0 ? from : frameValue(from, to, t, places ?? decimals(draining ? from : to));
      onScreen.current = value;
      setShown({ to: target, value });
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [delay, drawn, duration, fromEmpty, places, reduced, target, toEmpty]);
  // Until the first frame of a new count, keep what was on screen; a switch to/from missing shows the target.
  if (shown.to === target) return shown.value;
  if (fromEmpty && !reduced && target !== null && shown.value === null) return 0; // the frame before the count starts: never the full ring
  if (toEmpty && !reduced && target === null && shown.value !== null) return shown.value; // the frame before draining starts: never an instant empty
  if (toEmpty && !reduced && target !== null && shown.to === null && shown.value !== null) return shown.value; // a value back mid-drain counts from where the ring is
  return reduced || target === null || shown.value === null || shown.to === null ? target : shown.value;
}

type AnimatedNumberProps = Omit<TextProps, 'children'> & {
  value: number | null;
  /** The screen's own formatter, unit included if it is part of the same text ("111,5 kg"). */
  format: (value: number) => string;
  variant?: AppTextVariant;
  muted?: boolean;
  /** What a missing value shows (missing ≠ zero: it never counts to or from it). */
  empty?: string;
  /** Only end-of-workout summaries: the number counts up once, from zero, as it appears. */
  countFromZero?: boolean;
  /** Like `countFromZero`, from a known mark (a record counts from the previous best). */
  countFrom?: number;
  /** Only with `countFromZero`/`countFrom`: waits for the block's entrance. */
  delay?: number;
  duration?: number;
  /** Decimals of the frames in between, when `format` needs more than the final text shows. */
  places?: number;
};

/**
 * The one number that counts when it changes (docs/product/specs/interaction-polish.md). It mounts on its final value; a later change
 * counts from what is on screen, with the final text's decimals and tabular figures. VoiceOver only ever reads the final value.
 *
 * It counts on the JS thread on purpose: the frames set the state of this one text. A UI-thread text needs an uneditable TextInput,
 * which does not wrap with large text, cannot sit inside another text and cannot run the screens' `Intl` formatters.
 * Never for clocks, rest, chart readouts, inputs, wheels or the active session.
 */
export function AnimatedNumber({ value, format, empty = '—', countFromZero = false, countFrom, delay, duration, places, accessibilityLabel, ...text }: AnimatedNumberProps) {
  const startFrom = countFrom ?? (countFromZero ? 0 : undefined);
  const final = value === null ? null : format(value);
  const shown = useTweenedNumber(value, duration ?? (startFrom === undefined ? motion.duration.base : motion.duration.slow),
    { places: places ?? (final === null ? undefined : shownPlaces(final)), startFrom, delay });
  return <AppText {...text} numeric accessibilityLabel={accessibilityLabel ?? final ?? undefined}>
    {final === null || shown === null ? empty : shown === value ? final : format(shown)}
  </AppText>;
}
