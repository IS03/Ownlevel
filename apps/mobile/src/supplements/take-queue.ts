import { useRef, useState } from 'react';

import type { SupplementDay } from '@/api/supplements-day';
import type { SupplementController, SupplementState } from './controller';
import { consumeItem, dayRows, groupPlan, hasLink, isOpen, pendingOf, type DayRow } from './day-model';

export const takeKey = (row: DayRow) => `${row.supplement.id}:${row.occurrence.slotKey}`;

/** Where the write of one take stands, for its own button: `queued` and `sending` look the same (it was pressed, it is on its way). */
export type TakeWrite = { status: 'queued' | 'sending' | 'uncertain' } | { status: 'failed'; message: string };

/** `build` reads the day again when its turn comes: a take is sent with the revision of that moment, and only if it is still open. */
type Job = { keys: string[]; date: string; group?: string; build: (day: SupplementDay) => ReturnType<typeof groupPlan>['items'] };
type Local = { sending: Job | null; queued: Job[]; failed: Record<string, string>; done: string[] };
const NOTHING: Local = { sending: null, queued: [], failed: {}, done: [] };
const confirmed = (before: SupplementState, after: SupplementState) => after.write === 'idle' && after.completed !== null && after.completed.seq !== before.completed?.seq;
const NOT_SENT = 'No se envió. Tocá Registrar otra vez.';

/**
 * The one-tap registrations of a surface (#1017). The controller keeps its single write and its journal: this only waits for it to be
 * free, so another take can be pressed meanwhile. A take that is on its way ignores further presses. When a write is not confirmed
 * nothing behind it is sent: those takes say so, and the unconfirmed one keeps its own «Comprobar», with the same key.
 */
export function useTakeQueue({ controller, state, date, origin }: { controller: SupplementController | null; state: SupplementState; date: string; origin: string }) {
  const [local, setLocal] = useState<Local>(NOTHING);
  const live = useRef<Local>(NOTHING);
  const put = (next: Partial<Local>) => { live.current = { ...live.current, ...next }; setLocal(live.current); };

  const drain = async () => {
    if (!controller || live.current.sending) return;
    for (;;) {
      const [job, ...rest] = live.current.queued;
      if (!job) break;
      const before = controller.getSnapshot();
      const entry = before.days[job.date];
      const items = entry?.day ? job.build(entry.day) : [];
      put({ queued: rest, sending: job });
      // Taken or changed meanwhile: there is nothing left to send, and the row already shows it.
      if (items.length === 0) { put({ sending: null }); continue; }
      // The controller keeps every barrier (a stale reading, a day to come, a write in course) and says why it did not send.
      await controller.submit({ operation: 'register', date: job.date, items }, origin);
      const after = controller.getSnapshot();
      if (confirmed(before, after)) { put({ sending: null, done: [...live.current.done, ...job.keys.map(key => `${job.date}:${key}`)] }); continue; }
      const failed: Record<string, string> = {};
      // An unconfirmed write is told by the stored intent (see `of`), not as a failure: it may have been saved.
      if (after.write === 'idle') for (const key of job.keys) failed[key] = after.notice?.message ?? NOT_SENT;
      for (const waiting of live.current.queued) for (const key of waiting.keys) failed[key] = NOT_SENT;
      put({ sending: null, queued: [], failed });
      break;
    }
  };
  const inFlight = (key: string) => [live.current.sending, ...live.current.queued].some(job => job?.keys.includes(key));
  const add = (job: Job) => {
    if (!controller || job.keys.length === 0 || job.keys.some(inFlight)) return;
    const failed = Object.fromEntries(Object.entries(live.current.failed).filter(([key]) => !job.keys.includes(key)));
    put({ queued: [...live.current.queued, job], failed });
    void drain();
  };

  // The stored intent says which takes an unconfirmed write holds, also after closing the sheet or restarting the app.
  const intent = state.intent?.intent;
  const held = intent?.operation === 'register' && intent.date === date
    ? intent.items.flatMap(item => 'slotKey' in item && item.slotKey ? [`${item.supplementId}:${item.slotKey}`] : []) : [];

  // A failure is over once a later write, from anywhere, was accepted: the controller drops its notice.
  const told = state.notice !== null || state.write !== 'idle';

  return {
    /** One take, at what is left of its dose. */
    take: (row: DayRow) => {
      const key = takeKey(row);
      add({ keys: [key], date, build: day => {
        const now = dayRows(day).find(candidate => takeKey(candidate) === key);
        if (!now || !isOpen(now) || hasLink(now)) return [];
        return [consumeItem(now, now.occurrence.state === 'partial' ? now.occurrence.remaining : now.occurrence.dose, null)];
      } });
    },
    /** The pending takes of a moment, together, as one operation. */
    group: (id: string, rows: DayRow[]) => {
      const keys = new Set(pendingOf(rows).map(takeKey));
      add({ keys: [...keys], date, group: id, build: day => groupPlan(dayRows(day).filter(row => keys.has(takeKey(row)))).items });
    },
    /** «Comprobar» from the take itself: the same stored intent, with its key. */
    recover: async () => {
      if (!controller || live.current.sending) return;
      const before = controller.getSnapshot(), keys = held;
      put({ sending: { keys: held, date, build: () => [] }, failed: {} });
      await controller.recover();
      const after = controller.getSnapshot();
      if (confirmed(before, after)) put({ done: [...live.current.done, ...keys.map(key => `${date}:${key}`)] });
      put({ sending: null, failed: after.write === 'idle' && after.notice ? Object.fromEntries(keys.map(key => [key, after.notice!.message])) : {} });
    },
    of: (row: DayRow): TakeWrite | null => {
      const key = takeKey(row);
      if (local.sending?.date === date && local.sending.keys.includes(key)) return { status: 'sending' };
      if (local.queued.some(job => job.date === date && job.keys.includes(key))) return { status: 'queued' };
      if (held.includes(key) && state.write !== 'idle') return { status: state.write === 'pending' ? 'sending' : 'uncertain' };
      return told && local.failed[key] ? { status: 'failed', message: local.failed[key] } : null;
    },
    sendingGroup: local.sending?.group ?? null,
    /** This surface is writing: other takes can still be pressed, they wait their turn. */
    running: local.sending !== null || local.queued.length > 0,
    done: (row: DayRow) => local.done.includes(`${date}:${takeKey(row)}`),
    /** What the notice says is already said on a take. */
    tells: (rows: DayRow[]) => rows.some(row => (held.includes(takeKey(row)) && state.write !== 'idle') || (state.write === 'idle' && told && local.failed[takeKey(row)] !== undefined)),
  };
}
export type TakeQueue = ReturnType<typeof useTakeQueue>;
