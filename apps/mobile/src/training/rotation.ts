import type { TrainingHistorySession } from '@/api/training-history';

/**
 * Entrenamiento 2.0 (D5) · The rotation the person sets up: their routines in order, some left out. Off until turned on.
 * It only says which routine comes next. It is neither a plan nor the weekday recommendation of «Nueva sesión»
 * (recommendRoutine), which stays as it is.
 */
export type Rotation = {
  enabled: boolean;
  /** Ids placed by the person. Archived ones keep their place, so restoring one brings it back where it was. */
  order: readonly string[];
  skipped: readonly string[];
};
export const DEFAULT_ROTATION: Rotation = { enabled: false, order: [], skipped: [] };
type Routine = { id: string };

const strings = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0))] : [];

/** What is not a valid choice is the default: something half stored never turns a rotation on. */
export function normalizeRotation(value: unknown): Rotation {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return DEFAULT_ROTATION;
  const { enabled, order, skipped } = value as Record<string, unknown>;
  return { enabled: enabled === true, order: strings(order), skipped: strings(skipped) };
}

/** Every known id in order: the placed ones and then, in the order of Rutinas, the active ones never placed (just created). */
const ring = (active: readonly Routine[], { order }: Rotation): string[] => [...order, ...active.map(routine => routine.id).filter(id => !order.includes(id))];

/** The active routines in rotation order, skipped ones included. */
export function rotationRoutines<T extends Routine>(active: readonly T[], rotation: Rotation): T[] {
  return ring(active, rotation).flatMap(id => active.find(routine => routine.id === id) ?? []);
}

/** Turning it on fixes the order on screen: reordering Rutinas later does not move the rotation. */
export function enableRotation(rotation: Rotation, active: readonly Routine[], enabled: boolean): Rotation {
  return { ...rotation, enabled, order: enabled ? ring(active, rotation) : rotation.order };
}

/** Swaps with the neighbour on screen; an archived routine in between keeps its place. */
export function moveInRotation(rotation: Rotation, active: readonly Routine[], id: string, offset: -1 | 1): Rotation {
  const shown = rotationRoutines(active, rotation).map(routine => routine.id);
  const other = shown.includes(id) ? shown[shown.indexOf(id) + offset] : undefined;
  if (!other) return rotation;
  return { ...rotation, order: ring(active, rotation).map(item => item === id ? other : item === other ? id : item) };
}

export function skipInRotation(rotation: Rotation, id: string, skipped: boolean): Rotation {
  const others = rotation.skipped.filter(item => item !== id);
  return { ...rotation, skipped: skipped ? [...others, id] : others };
}

/**
 * The routine after the last one really done, skipping what was left out or is archived. The last one done counts even if it is
 * now skipped or archived: its place says where to go on from. A free session, or one of a routine the rotation does not know,
 * does not move it. Off, without any such session among those read, or with nothing left to propose: null, never a guess.
 */
export function nextInRotation<T extends Routine>(rotation: Rotation, active: readonly T[], sessions: readonly Pick<TrainingHistorySession, 'endedAt' | 'routineId'>[]): T | null {
  if (!rotation.enabled) return null;
  const ids = ring(active, rotation);
  const last = sessions.filter(session => session.routineId !== null && ids.includes(session.routineId))
    .reduce<(typeof sessions)[number] | null>((latest, session) => !latest || Date.parse(session.endedAt) > Date.parse(latest.endedAt) ? session : latest, null);
  if (!last) return null;
  const from = ids.indexOf(last.routineId!) + 1;
  const next = [...ids.slice(from), ...ids.slice(0, from)].find(id => !rotation.skipped.includes(id) && active.some(routine => routine.id === id));
  return active.find(routine => routine.id === next) ?? null;
}
