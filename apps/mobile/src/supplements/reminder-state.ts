import type { SupplementState } from './controller';

/** Confirmed catalogue/day readings exposed to the app-wide notice planner. Memory only, scoped to the signed-in account. */
const states = new Map<string, SupplementState>();
const listeners = new Set<() => void>();
export const subscribeSupplementReminderState = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getSupplementReminderState = (owner: string | null) => owner ? states.get(owner) ?? null : null;
export function publishSupplementReminderState(owner: string, state: SupplementState | null) {
  if (state) states.set(owner, state); else states.delete(owner);
  listeners.forEach(listener => listener());
}
