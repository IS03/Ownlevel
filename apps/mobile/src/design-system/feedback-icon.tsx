import { useEffect, useState } from 'react';
import { AppIcon, type AppIconProps } from './icons';
import { useReduceMotion } from './motion';

type Icon = Omit<AppIconProps, 'bounce'>;

/**
 * An icon that bounces once to confirm something that just happened (iOS 17 symbol effect). `play` is for a change seen on screen
 * (`useTurnedOn`), so nothing moves by just opening a screen, and a row at rest is only its icon. It adds no haptic: the action
 * keeps its own. With Reduce Motion, on older iOS and outside iOS it is the plain icon.
 */
export function FeedbackIcon({ play, ...icon }: Icon & { play: boolean }) {
  return play ? <Bouncing {...icon} /> : <AppIcon {...icon} />;
}

function Bouncing(icon: Icon) {
  const reduced = useReduceMotion();
  // One frame later: the effect has to reach a symbol that is already on screen.
  const [shown, setShown] = useState(false);
  useEffect(() => { const frame = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(frame); }, []);
  return <AppIcon {...icon} bounce={shown && !reduced} />;
}
