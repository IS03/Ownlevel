import { useCallback, useEffect, useRef, useState } from 'react';
import { useConfirmationSlot } from '@/design-system/notice-host';
import type { MealCopyController } from './copy-controller';
import { mealCount, shortDay } from './copy-model';
import { MEAL_NOTICE_MS } from './use-meal-notice';
import { NOTICE_SCREEN_READER_MS, useScreenReader } from './use-metric-entry';

type Entry = { id: number; message: string; operationId: string | null; expiresAt: number };
/**
 * The one confirmation of a copy, with a single «Deshacer» for the whole group: the same window as a meal's. It names the destination, so it
 * stays while another day is shown. `operationId` null: the undo's own brief confirmation.
 */
export function useCopyNotice(controller: MealCopyController | undefined) {
  const [entry, setEntry] = useState<Entry | null>(null);
  const [owner, setOwner] = useState(controller);
  if (owner !== controller) { setOwner(controller); setEntry(null); }
  const sequence = useRef(0), windowMs = useRef(MEAL_NOTICE_MS);
  const screenReader = useScreenReader();
  useEffect(() => { windowMs.current = screenReader ? NOTICE_SCREEN_READER_MS : MEAL_NOTICE_MS; }, [screenReader]);
  useEffect(() => controller?.subscribeConfirmed(done => setEntry(done.status === 'copied'
    ? { id: ++sequence.current, operationId: done.operationId, message: `${mealCount(done.meals.length)} ${done.meals.length === 1 ? 'copiada' : 'copiadas'} a ${shortDay(done.date)}`, expiresAt: Date.now() + windowMs.current }
    : { id: ++sequence.current, operationId: null, message: 'Copia deshecha', expiresAt: Date.now() + 1600 })), [controller]);
  useEffect(() => {
    if (!entry) return;
    const timer = setTimeout(() => setEntry(current => current?.id === entry.id ? null : current), Math.max(0, entry.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [entry]);
  const dismiss = useCallback(() => setEntry(null), []);
  useConfirmationSlot(entry ? `meal-copy:${entry.id}` : null, dismiss);
  const undo = () => { if (!entry?.operationId || !controller || Date.now() >= entry.expiresAt) return; const { operationId } = entry; setEntry(null); void controller.undo(operationId); };
  return { notice: entry, undo, dismiss };
}
