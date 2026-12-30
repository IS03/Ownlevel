import { useEffect, useState, useSyncExternalStore } from 'react';
import { View, type ViewProps } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { haptics } from '@/platform/haptics';

/** How far a finger moves before it is reading (sideways) or scrolling the page (up and down). */
const SLOP = 8;

// Only one finger reads a chart at a time: meanwhile the readouts change in place, without their fade.
let holder: object | null = null;
const listeners = new Set<() => void>();
function hold(next: object | null) { if (holder !== next) { holder = next; listeners.forEach(listener => listener()); } }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const held = () => holder !== null;
/** The point the finger is on. A closure, not a ref: the gesture is built during render and only reads it while dragging. */
function pointMemory() {
  let at: string | null = null;
  return { start: (key: string | null) => { at = key; }, moveTo: (key: string) => { if (key === at) return false; at = key; return true; } };
}
export const useScrubbing = () => useSyncExternalStore(subscribe, held, held);

/**
 * Reading a plot by dragging across it. Sideways movement reads the nearest real point; moving up or down fails the gesture, so the
 * page scrolls; a still tap is left to the plot's own press. It only asks for a selection when the point changes, so a caller whose
 * `onSelect` toggles never clears it by dragging, and the last point stays selected on release. Nothing is read from the server.
 */
export function ChartScrub({ scrubID, selected, keyAt, onSelect, enabled = true, ...view }: ViewProps & {
  scrubID: string; selected: string | null; enabled?: boolean;
  /** The point under a horizontal position of this view; null when there is nothing to read there. */
  keyAt: (x: number) => string | null; onSelect: (key: string) => void;
}) {
  const [self] = useState(() => ({}));
  const [picked] = useState(pointMemory);
  const read = (x: number) => {
    const key = Number.isFinite(x) ? keyAt(x) : null;
    if (key === null || !picked.moveTo(key)) return;
    haptics.selection(); onSelect(key);
  };
  const release = () => { if (holder === self) hold(null); };
  const pan = Gesture.Pan().withTestId(scrubID).enabled(enabled).runOnJS(true).activeOffsetX([-SLOP, SLOP]).failOffsetY([-SLOP, SLOP])
    .onStart(event => { picked.start(selected); hold(self); read(event.x); })
    .onUpdate(event => read(event.x))
    .onFinalize(release);
  useEffect(() => () => { if (holder === self) hold(null); }, [self]);
  return <GestureDetector gesture={pan}><View {...view} collapsable={false} /></GestureDetector>;
}
