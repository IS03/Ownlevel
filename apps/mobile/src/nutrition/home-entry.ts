import { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';

import type { QuickController, QuickState } from './quick-controller';

/** `quick=<saved|suggestion>:<id>` (one habitual) or `quick=all` (the quick list) from Home's "+". */
export type QuickEntry = { kind: 'saved' | 'suggestion'; id: string } | { kind: 'all' };

/** `add=1` shows the add choices; `add=manual` / `add=food` open that existing flow directly. */
export type AddEntry = 'choose' | 'search' | 'manual' | 'food' | 'plate' | 'resume';

// A fresh navigation carries a fresh request, even if its method is the same as last time.
// Expo Router may restore a tab with its previous search params after the screen remounts.
let nextRequest = 0;
const consumedRequests = new Set<string>();
export function newNutritionEntryRequest(): string {
  nextRequest += 1;
  return `${Date.now().toString(36)}-${nextRequest.toString(36)}`;
}

function consumeRequest(value: unknown): boolean {
  if (typeof value !== 'string' || !value) return true; // older links without a request keep their existing behaviour
  if (consumedRequests.has(value)) return false;
  consumedRequests.add(value);
  // Only recent tab routes can be restored; keep the in-memory guard bounded.
  if (consumedRequests.size > 128) consumedRequests.delete(consumedRequests.values().next().value!);
  return true;
}

export function parseAddEntry(value: unknown): AddEntry | null {
  return value === '1' ? 'choose' : value === 'search' || value === 'manual' || value === 'food' || value === 'plate' || value === 'resume' ? value : null;
}

export function parseQuickEntry(value: unknown): QuickEntry | null {
  if (value === 'all') return { kind: 'all' };
  if (typeof value !== 'string') return null;
  const match = /^(saved|suggestion):([0-9a-f-]{36})$/iu.exec(value);
  return match ? { id: match[2].toLowerCase(), kind: match[1] as QuickEntry['kind'] } : null;
}

/**
 * Entry points from Home into the existing Nutrition flows (M9.3A, decision A2):
 * `add=1|manual|food` opens "Agregar" or that flow; `quick=all` opens the quick list and
 * `quick=kind:id` opens it with that meal preselected (preview + the user's own
 * confirmation; no new write path).
 * Each param is consumed once, only when the screen can edit (no pending intent).
 */
export function useNutritionHomeEntry({ add, editable, entryRequest, onAdd, onShowToday, quick, quickParam, today }: {
  add: unknown;
  entryRequest?: unknown;
  editable: boolean;
  onAdd: (entry: AddEntry) => void;
  onShowToday: () => void;
  quick: { controller: QuickController; state: QuickState } | null;
  quickParam: unknown;
  today: string;
}) {
  const router = useRouter();
  const pending = useRef<QuickEntry | null>(null);
  // Each param value is consumed once: closing the flow must never reopen it.
  const consumed = useRef<{ add: unknown; addRequest: unknown; quick: unknown; quickRequest: unknown }>(
    { add: undefined, addRequest: undefined, quick: undefined, quickRequest: undefined });
  // Once the param is cleared, the same value can be used again from Home (the tab stays mounted).
  useEffect(() => { if (add === undefined) consumed.current.add = undefined; }, [add]);
  useEffect(() => { if (quickParam === undefined) consumed.current.quick = undefined; }, [quickParam]);

  useEffect(() => {
    const entry = parseAddEntry(add);
    if (!entry || !editable || (consumed.current.add === add && consumed.current.addRequest === entryRequest)) return;
    consumed.current.add = add;
    consumed.current.addRequest = entryRequest;
    if (!consumeRequest(entryRequest)) { router.setParams({ add: undefined, entry: undefined }); return; }
    router.setParams({ add: undefined, entry: undefined });
    onShowToday();
    onAdd(entry);
  }, [add, editable, entryRequest, onAdd, onShowToday, router]);

  const controller = quick?.controller;
  useEffect(() => {
    const entry = parseQuickEntry(quickParam);
    if (!entry || !editable || !controller || (consumed.current.quick === quickParam && consumed.current.quickRequest === entryRequest)) return;
    consumed.current.quick = quickParam;
    consumed.current.quickRequest = entryRequest;
    if (!consumeRequest(entryRequest)) { router.setParams({ quick: undefined, entry: undefined }); return; }
    router.setParams({ quick: undefined, entry: undefined });
    onShowToday();
    pending.current = entry.kind === 'all' ? null : entry;
    controller.open(today);
  }, [controller, editable, entryRequest, onShowToday, quickParam, router, today]);

  const state = quick?.state;
  useEffect(() => {
    const entry = pending.current;
    if (!entry || entry.kind === 'all' || !state || !controller || !state.open || state.optionsLoading) return;
    pending.current = null;
    if (!state.options || state.optionsError || state.phase !== 'idle' || state.draft) return;
    const section = entry.kind === 'saved' ? state.options.saved : state.options.suggested;
    const option = section.status === 'ok' ? section.items.find(item => item.source.id === entry.id) : undefined;
    // If the meal is no longer offered, the quick list stays open to pick another.
    if (option) controller.choose(option);
  }, [controller, state]);
}
