import type { MobileApiRequestResult } from '@/api/results';

export type StoredOperation = { intent: { idempotencyKey: string } };
export type OperationState<S> = { phase: 'loading' | 'idle' | 'pending' | 'uncertain' | 'blocked'; intent: S | null; message: string | null };
export type OperationRepository<S> = { read: () => Promise<S | null>; write: (stored: S) => Promise<void>; clear: (idempotencyKey: string) => Promise<void> };
/** What the person reads. `nothing`: added to a refusal, so it is clear that no part of it was done. */
export type OperationCopy<S> = { storage: string; uncertain: (stored: S) => string; nothing: (stored: S) => string };

/**
 * One operation at a time over the day. The attempt is written before it is sent and keeps its key until the server gives a definite
 * answer, so a lost response is checked with the same key and never runs twice. Nothing is resent by itself.
 */
export class OperationController<S extends StoredOperation, C> {
  private state: OperationState<S> = { phase: 'loading', intent: null, message: null };
  private listeners = new Set<() => void>();
  private confirmations = new Set<(confirmation: C) => void>();
  private busy = false; private disposed = false;
  constructor(private request: (stored: S) => Promise<MobileApiRequestResult<C>>, private repository: OperationRepository<S>, private invalidate: () => void,
    private copyText: OperationCopy<S>) {}
  getSnapshot = () => this.state;
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  /** Runs once the server confirmed the operation. */
  subscribeConfirmed = (f: (confirmation: C) => void) => { this.confirmations.add(f); return () => { this.confirmations.delete(f); }; };
  dispose() { this.disposed = true; this.listeners.clear(); this.confirmations.clear(); }
  private update(patch: Partial<OperationState<S>>) { if (this.disposed) return; this.state = { ...this.state, ...patch }; this.listeners.forEach(f => f()); }
  private uncertain(intent: S) { this.update({ intent, phase: 'uncertain', message: this.copyText.uncertain(intent) }); }
  async initialize() {
    try { const intent = await this.repository.read(); if (intent) this.uncertain(intent); else this.update({ intent: null, phase: 'idle', message: null }); }
    catch { this.update({ phase: 'blocked', message: this.copyText.storage }); }
  }
  clearMessage() { if (this.state.phase === 'idle' && this.state.message) this.update({ message: null }); }
  /** Checks the kept attempt with its own key. */
  async recover() {
    if (this.disposed || this.busy) return;
    const stored = this.state.intent;
    if (!stored) { if (this.state.phase === 'blocked') await this.initialize(); return; }
    this.busy = true; this.update({ phase: 'pending', message: null });
    try { await this.send(stored); } finally { this.busy = false; }
  }
  protected async start(stored: S) {
    if (this.disposed || this.busy || this.state.phase !== 'idle' || this.state.intent) return;
    this.busy = true; this.update({ phase: 'pending', message: null });
    try {
      try { await this.repository.write(stored); }
      // Nothing was sent.
      catch { this.update({ phase: 'blocked', message: this.copyText.storage }); return; }
      this.update({ intent: stored });
      await this.send(stored);
    } finally { this.busy = false; }
  }
  private async send(stored: S) {
    // A delayed storage write must not send after logout.
    if (this.disposed) return;
    let result: MobileApiRequestResult<C>;
    try { result = await this.request(stored); }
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
    const nothing = this.copyText.nothing(stored);
    this.update({ intent: null, phase: 'idle', message: result.message.includes(nothing) ? result.message : `${result.message} ${nothing}` });
    this.invalidate();
  }
}
