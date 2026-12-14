import { palette } from '@/design-system/brand';
import type { SessionPresence } from './session-presence-store';

/**
 * Brand colors handed to the Live Activity layout: it runs as text inside the extension and cannot import them. Always the
 * dark palette on its own dark tint: the Dynamic Island is black, and expo-widgets 57 reports the color scheme of the
 * widget configuration (not the Lock Screen's), so a light/dark choice there painted light text colors on a dark banner.
 */
export type LiveActivityColors = { background: string; text: string; muted: string; track?: string; accent: string };
/** What the lock screen and the Dynamic Island show. Times are epoch ms: props travel as JSON. */
export type LiveActivityProps = {
  /** Bundled isotipo copied into the widget App Group; absent when unavailable. */
  logoUri?: string | null;
  sessionName: string;
  /** When the session started (epoch ms), for the elapsed time; null when no read confirmed it. */
  startedAt: number | null;
  rest: { exerciseName: string; startedAt: number; endAt: number } | null;
  /** #645: sets done over the total, and the next set; null when unknown (never a made-up 0 of 0). */
  sets: { done: number; total: number } | null;
  /** On-device confirmation cue, only used by the sync to decide whether an update can animate. */
  completionRevision?: number;
  /** Duration in seconds for this native update, only when motion is supported and enabled. */
  completionAnimation?: number;
  next: { exerciseName: string; set: string; load: string | null } | null;
  /**
   * #645: the buttons, only while the session screen can act. `complete` is the target of «Completar serie» for the row it
   * shows, and only when that row has a load to record (typed or planned).
   */
  controls: { rest: boolean; complete: string | null; stop: boolean } | null;
  /** #645: a timed set running: its start (counted up by iOS), the exercise and the planned seconds. */
  stopwatch: { startedAt: number; exerciseName: string; target: number | null } | null;
  colors: LiveActivityColors;
};
export type LiveActivityState = { sessionId: string; props: LiveActivityProps };
/** When the current rest began, so the bar keeps its length when the rest is lengthened or shortened. */
export type RestAnchor = { key: string; startedAt: number } | null;

const colors: LiveActivityColors = { background: palette.dark.bg, text: palette.dark.text, muted: palette.dark.textMuted,
  track: palette.dark.elevated, accent: palette.dark.accent };

/** Button targets: what a tap on the Lock Screen or the Dynamic Island asks the app to do. */
export const REST_ADD = 'rest:add15', REST_SKIP = 'rest:skip', STOPWATCH_STOP = 'timer:stop';
const completeTarget = (exerciseId: string, setId: string) => `set:${exerciseId}:${setId}`;
export type LiveActivityAction = { kind: 'add' } | { kind: 'skip' } | { kind: 'stop' } | { kind: 'complete'; exerciseId: string; setId: string };
export function liveActivityAction(target: unknown): LiveActivityAction | null {
  if (target === REST_ADD) return { kind: 'add' };
  if (target === REST_SKIP) return { kind: 'skip' };
  if (target === STOPWATCH_STOP) return { kind: 'stop' };
  const match = typeof target === 'string' ? /^set:([^:]+):([^:]+)$/.exec(target) : null;
  return match ? { kind: 'complete', exerciseId: match[1]!, setId: match[2]! } : null;
}

function restKey(timer: NonNullable<SessionPresence['timer']>) {
  return `${timer.exerciseId}:${timer.sourceSet?.localId ?? ''}`;
}

/**
 * Only a session the app itself shows as in progress gets an activity. No numbers beyond the rest the session already
 * runs: an expired rest keeps its end so the layout reports it as finished, never as a fresh countdown.
 */
/** `detail`: names on the Lock Screen (#639 «Nombres en el bloqueo»); off, they read generic and the loads stay. */
export function liveActivityState(presence: SessionPresence, anchor: RestAnchor, now: number, detail = true): { state: LiveActivityState | null; anchor: RestAnchor } {
  const { session, timer } = presence;
  if (!session) return { state: null, anchor: null };
  let rest: LiveActivityProps['rest'] = null;
  let nextAnchor: RestAnchor = null;
  if (timer) {
    const key = restKey(timer);
    // The rest's own start when the clock recorded it; otherwise when this app first saw it (an older stored timer).
    const startedAt = Math.min(timer.startedAt ?? (anchor?.key === key ? anchor.startedAt : now), timer.endAt);
    nextAnchor = { key, startedAt };
    rest = { exerciseName: timer.exerciseName, startedAt, endAt: timer.endAt };
  }
  const started = session.startedAt ? Date.parse(session.startedAt) : NaN;
  const recorded = presence.recordedSets;
  const sets = recorded && recorded.total > 0 ? recorded : null;
  const shown = presence.progress?.next ?? null;
  const next = shown ? { exerciseName: detail ? shown.exerciseName : '', set: shown.set, load: shown.load } : null;
  const watch = presence.stopwatch ?? null;
  const stopwatch = watch ? { startedAt: watch.startedAt, exerciseName: detail ? watch.exerciseName : '', target: watch.target } : null;
  // While a timed set runs, its own «Parar» records it: no «Completar serie» for a row being timed.
  const controls = presence.controls ? { rest: !!timer, stop: !!watch,
    complete: !watch && shown?.setId && shown.load ? completeTarget(shown.exerciseId, shown.setId) : null } : null;
  return { state: { sessionId: session.id, props: { sessionName: detail ? session.name : 'Entrenamiento', startedAt: Number.isFinite(started) ? started : null, rest,
    sets, next, controls, stopwatch, colors, ...(presence.completionRevision ? { completionRevision: presence.completionRevision } : {}) } }, anchor: nextAnchor };
}
