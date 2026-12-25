import type { MobileApiRequestResult } from '@/api/results';
import type { MealCopyIntent, MealCopyReceipt, MealCopyUndoIntent, MealCopyUndoReceipt } from '@/api/nutrition-meal-copy';
import type { MealCopyRepository, StoredCopy } from './copy-storage';

export type CopyState = { phase: 'loading' | 'idle' | 'pending' | 'uncertain' | 'blocked'; intent: StoredCopy | null; message: string | null };
export type CopyApi = { copy: (intent: MealCopyIntent) => Promise<MobileApiRequestResult<MealCopyReceipt>>; undo: (intent: MealCopyUndoIntent) => Promise<MobileApiRequestResult<MealCopyUndoReceipt>> };
export type CopyConfirmation = MealCopyReceipt | MealCopyUndoReceipt;
const STORAGE = 'No pudimos leer la copia guardada en este teléfono. Comprobá el almacenamiento.';

/**
 * Copies a group of meals, and undoes it, as one operation each. The attempt is written before it is sent and keeps its key until the
 * server gives a definite answer, so a lost response is checked with the same key and never copies twice. Nothing is resent by itself.
 */
export class MealCopyController {
  private state: CopyState = { phase: 'loading', intent: null, message: null };
  private listeners = new Set<() => void>();
  private confirmations = new Set<(confirmation: CopyConfirmation) => void>();
  private busy = false; private disposed = false;
  constructor(private api: CopyApi, private repository: Pick<MealCopyRepository, 'read' | 'write' | 'clear'>, private invalidate: () => void,
    private newKey = () => `copy:${Date.now()}:${Math.random().toString(36).slice(2)}`) {}
  getSnapshot = () => this.state;
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  /** Runs once the server confirmed the copy or its undo. */
  subscribeConfirmed = (f: (confirmation: CopyConfirmation) => void) => { this.confirmations.add(f); return () => { this.confirmations.delete(f); }; };
  dispose() { this.disposed = true; this.listeners.clear(); this.confirmations.clear(); }
  private update(patch: Partial<CopyState>) { if (this.disposed) return; this.state = { ...this.state, ...patch }; this.listeners.forEach(f => f()); }
  private uncertain(intent: StoredCopy) {
    this.update({ intent, phase: 'uncertain', message: intent.kind === 'copy' ? 'No sabemos si se copió. Comprobalo antes de volver a copiar.' : 'No sabemos si se deshizo la copia. Comprobalo.' });
  }
  async initialize() {
    try { const intent = await this.repository.read(); if (intent) this.uncertain(intent); else this.update({ intent: null, phase: 'idle', message: null }); }
    catch { this.update({ phase: 'blocked', message: STORAGE }); }
  }
  clearMessage() { if (this.state.phase === 'idle' && this.state.message) this.update({ message: null }); }
  copy(build: (idempotencyKey: string) => MealCopyIntent) { return this.start({ version: 1, kind: 'copy', intent: build(this.newKey()) }); }
  undo(operationId: string) { return this.start({ version: 1, kind: 'undo', intent: { operationId, idempotencyKey: this.newKey() } }); }
  /** Checks the kept attempt with its own key. */
  async recover() {
    if (this.disposed || this.busy) return;
    const stored = this.state.intent;
    if (!stored) { if (this.state.phase === 'blocked') await this.initialize(); return; }
    this.busy = true; this.update({ phase: 'pending', message: null });
    try { await this.send(stored); } finally { this.busy = false; }
  }
  private async start(stored: StoredCopy) {
    if (this.disposed || this.busy || this.state.phase !== 'idle' || this.state.intent) return;
    this.busy = true; this.update({ phase: 'pending', message: null });
    try {
      try { await this.repository.write(stored); }
      // Nothing was sent: the group is untouched.
      catch { this.update({ phase: 'blocked', message: STORAGE }); return; }
      this.update({ intent: stored });
      await this.send(stored);
    } finally { this.busy = false; }
  }
  private async send(stored: StoredCopy) {
    let result: MobileApiRequestResult<CopyConfirmation>;
    try { result = await (stored.kind === 'copy' ? this.api.copy(stored.intent) : this.api.undo(stored.intent)); }
    catch { this.uncertain(stored); return; }
    if (result.status !== 'ok' && result.status !== 'conflict' && result.status !== 'validation' && result.status !== 'not_found') { this.uncertain(stored); return; }
    // A definite answer. If the key cannot be dropped it is only checked again: the server repeats the same answer.
    try { await this.repository.clear(stored.intent.idempotencyKey); } catch { this.uncertain(stored); return; }
    if (result.status === 'ok') {
      const data = result.data;
      this.update({ intent: null, phase: 'idle', message: null });
      this.invalidate();
      if (!this.disposed) this.confirmations.forEach(f => { try { f(data); } catch { /* Presentation never changes a completed write. */ } });
      return;
    }
    const nothing = stored.kind === 'copy' ? 'No se copió nada.' : 'No se deshizo nada.';
    this.update({ intent: null, phase: 'idle', message: result.message.includes(nothing) ? result.message : `${result.message} ${nothing}` });
    this.invalidate();
  }
}
