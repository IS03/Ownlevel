import { useCallback, useEffect, useRef, useState } from 'react';
import { useConfirmationSlot } from '@/design-system/notice-host';
import { MEAL_NOTICE_MS } from './use-meal-notice';
import { NOTICE_SCREEN_READER_MS, useScreenReader } from './use-metric-entry';

/** `operationId`: what «Deshacer» reverts; null when there is nothing to undo, and then it is brief. */
export type OperationNotice = { message: string; operationId: string | null };
type Entry = OperationNotice & { id: number; expiresAt: number };
type Controller<C> = { subscribeConfirmed: (f: (confirmation: C) => void) => () => void; undo?: (operationId: string) => Promise<void> };
/**
 * The one confirmation of an operation over the day, with a single «Deshacer» for all of it: the same window as a meal's. It names the
 * destination, so it stays while another day is shown. `describe` must be stable (a module function).
 */
export function useOperationNotice<C>(name: string, controller: Controller<C> | undefined, describe: (confirmation: C) => OperationNotice) {
  const [entry, setEntry] = useState<Entry | null>(null);
  const [owner, setOwner] = useState(controller);
  if (owner !== controller) { setOwner(controller); setEntry(null); }
  const sequence = useRef(0), windowMs = useRef(MEAL_NOTICE_MS);
  const screenReader = useScreenReader();
  useEffect(() => { windowMs.current = screenReader ? NOTICE_SCREEN_READER_MS : MEAL_NOTICE_MS; }, [screenReader]);
  useEffect(() => controller?.subscribeConfirmed(done => {
    const notice = describe(done);
    setEntry({ ...notice, id: ++sequence.current, expiresAt: Date.now() + (notice.operationId ? windowMs.current : 1600) });
  }), [controller, describe]);
  useEffect(() => {
    if (!entry) return;
    const timer = setTimeout(() => setEntry(current => current?.id === entry.id ? null : current), Math.max(0, entry.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [entry]);
  const dismiss = useCallback(() => setEntry(null), []);
  useConfirmationSlot(entry ? `${name}:${entry.id}` : null, dismiss);
  const undo = () => { if (!entry?.operationId || !controller?.undo || Date.now() >= entry.expiresAt) return; const { operationId } = entry; setEntry(null); void controller.undo(operationId); };
  return { notice: entry, undo, dismiss };
}
