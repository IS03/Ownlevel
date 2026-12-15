import type { MobileApiReadResult, MobileApiRequestResult } from '@/api/results';
import type { SupplementCatalog, SupplementIntent, SupplementOperation, SupplementReceipt } from '@/api/supplements';
import { SupplementIntentRepository, type StoredSupplementIntent } from './storage';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** What a screen asks for: the controller adds the idempotency key and owns the write from there. */
export type SupplementRequest = DistributiveOmit<SupplementIntent, 'idempotencyKey'>;

export type SupplementApi = {
  read: () => Promise<MobileApiReadResult<SupplementCatalog>>;
  write: (intent: SupplementIntent) => Promise<MobileApiRequestResult<SupplementReceipt>>;
};
export type SupplementNotice = { kind: 'conflict' | 'invalid' | 'terminal' | 'info' | 'error'; message: string; code?: string };
export type SupplementState = {
  /** Reading the catalogue: `denied` (session) and `error` (unavailable) are never an empty catalogue. */
  load: 'loading' | 'ready' | 'error' | 'denied';
  catalog: SupplementCatalog | null;
  /**
   * idle = free; pending = in flight or reconciling (the truth is re-read before it is free again); uncertain = the outcome or its
   * local settlement is unknown, the intent is kept and only resent with its key; blocked = the journal cannot be trusted
   * (nothing was sent), `recover()` checks the storage again.
   */
  write: 'idle' | 'pending' | 'uncertain' | 'blocked';
  intent: StoredSupplementIntent | null;
  notice: SupplementNotice | null;
  /** The last settled write; `origin` is the screen that asked, so only that screen reacts (seq changes with each confirmation). */
  completed: { seq: number; operation: SupplementOperation; supplementId: string | null; origin: string | null } | null;
};

const CONFLICT_MESSAGES: Record<string, string> = {
  SUPPLEMENT_CHANGED: 'Este suplemento cambió desde otro lado. Ya cargamos lo último: revisalo antes de volver a guardar.',
  SUPPLEMENT_SCHEDULE_DAY_OBSERVED: 'Hoy ya tiene tomas registradas: elegí mañana o una fecha posterior.',
  SUPPLEMENT_DELETED: 'Este suplemento ya se eliminó.',
  IDEMPOTENCY_KEY_REUSED: 'Ese intento ya no sirve. Revisá lo último y probá de nuevo.',
};
const REFRESH_MIN_MS = 1500;
const unavailable = { status: 'unavailable', reason: 'network', meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' } } as const;

export class SupplementController {
  private state: SupplementState = { load: 'loading', catalog: null, write: 'blocked', intent: null, notice: null, completed: null };
  private listeners = new Set<() => void>();
  private disposed = false; private busy = false; private generation = 0; private seq = 0;
  /** The journal (stored intent) has been read: no write may start before that. */
  private journalRead = false;
  private initialized: Promise<void> | null = null;
  private lastLoadAt = 0;
  /** Which screen asked for the intent being settled (memory only: after a restart nobody navigates). */
  private origins = new Map<string, string | null>();

  constructor(
    private api: SupplementApi, private repository: SupplementIntentRepository,
    private key: () => string = () => `supplement:${Date.now()}:${Math.random().toString(36).slice(2, 12)}`,
    private now: () => number = Date.now,
  ) {}

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(patch: Partial<SupplementState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(listener => listener());
  }
  dispose() { this.disposed = true; this.generation++; this.listeners.clear(); }

  /** Reads the journal and then the catalogue. Until the journal is read no write can start. Safe to call twice. */
  initialize() {
    this.initialized ??= (async () => {
      await this.readJournal();
      await this.load();
    })();
    return this.initialized;
  }

  private async readJournal() {
    try {
      const stored = await this.repository.read();
      if (this.disposed) return;
      this.journalRead = true;
      if (stored) this.update({ write: 'uncertain', intent: stored, notice: { kind: 'info', message: 'Quedó un cambio sin confirmar. Comprobalo antes de hacer otro.' } });
      else this.update({ write: 'idle', intent: null });
    } catch {
      this.journalRead = false;
      this.update({ write: 'blocked', notice: { kind: 'error', message: 'No pudimos leer el registro local de cambios. No guardamos nada hasta comprobarlo.' } });
    }
  }

  /** A later answer never replaces a newer one. Failing to read keeps what was confirmed before, marked stale by `load`. */
  async load() {
    const generation = ++this.generation;
    this.lastLoadAt = this.now();
    if (!this.state.catalog) this.update({ load: 'loading' });
    let result: MobileApiReadResult<SupplementCatalog>;
    try { result = await this.api.read(); } catch { if (generation === this.generation) this.update({ load: 'error' }); return; }
    if (this.disposed || generation !== this.generation) return;
    if (result.status === 'ok') this.update({ load: 'ready', catalog: result.data });
    else this.update({ load: result.status === 'unavailable' ? 'error' : 'denied' });
  }

  /** Revalidates on focus/foreground; never while a write is settling and not twice in a burst. */
  refresh() {
    if (this.disposed || this.busy || this.now() - this.lastLoadAt < REFRESH_MIN_MS) return Promise.resolve();
    return this.load();
  }

  dismissNotice() { if (this.state.notice) this.update({ notice: null }); }

  /**
   * Persists the intent before sending. Errors before the send (journal unreadable or not storable) mean nothing was sent;
   * from the send on, the intent only leaves the journal after a confirmed settlement.
   */
  async submit(request: SupplementRequest, origin: string | null = null) {
    if (this.disposed || this.busy || !this.journalRead || this.state.write !== 'idle' || this.state.intent) return;
    // The write barrier lives here, not only in the UI: a callback kept from before a failed refresh or a denied session
    // (an open confirmation, say) must not send from data that is no longer confirmed. Recovering the SAME stored intent
    // (`recover`) stays allowed with the read down.
    if (this.state.load !== 'ready' || !this.state.catalog) {
      this.update({ notice: { kind: 'error', message: 'Tus datos no están actualizados, así que no guardamos el cambio. Actualizá y volvé a intentar.' } });
      return;
    }
    const stored: StoredSupplementIntent = { version: 1, intent: { ...request, idempotencyKey: this.key() } as SupplementIntent };
    this.busy = true; this.update({ write: 'pending', notice: null });
    try {
      try { await this.repository.write(stored); } catch {
        this.update({ write: 'blocked', intent: null, notice: { kind: 'error', message: 'No pudimos guardar el cambio en el teléfono, así que no lo enviamos. Comprobá el almacenamiento y probá de nuevo.' } });
        return;
      }
      // The account may have changed while persisting: the intent stays in its own journal and nothing is sent.
      if (this.disposed) return;
      this.origins.set(stored.intent.idempotencyKey, origin);
      this.update({ intent: stored });
      await this.send(stored);
    } finally { this.busy = false; }
  }

  /**
   * «Comprobar»: resends the stored intent with the same key (the server answers with the original receipt if it already
   * applied). With no intent and an untrusted journal it checks the storage again before unlocking anything.
   */
  async recover() {
    if (this.disposed || this.busy) return;
    this.busy = true;
    try {
      if (!this.state.intent) {
        this.update({ write: 'pending', notice: null });
        await this.readJournal();
        if (this.journalRead && this.state.write === 'idle') await this.load();
        return;
      }
      this.update({ write: 'pending', notice: null });
      await this.send(this.state.intent);
    } finally { this.busy = false; }
  }

  private async send(stored: StoredSupplementIntent) {
    const { intent } = stored;
    let result: MobileApiRequestResult<SupplementReceipt>;
    try { result = await this.api.write(intent); } catch { result = unavailable; }
    if (this.disposed) return;
    if (result.status === 'ok' || result.status === 'conflict' || result.status === 'validation' || result.status === 'not_found') {
      // A definitive answer. The intent leaves the journal only if that can be done; otherwise it stays and the answer is
      // obtained again with the same key (replay), so a confirmation is never lost nor a new key invented.
      try { await this.repository.clear(intent.idempotencyKey); } catch {
        this.update({ write: 'uncertain', notice: { kind: 'info', message: 'El servidor respondió, pero no pudimos cerrar el registro local. Comprobar vuelve a pedir la misma respuesta, sin duplicar nada.' } });
        return;
      }
      const origin = this.origins.get(intent.idempotencyKey) ?? null;
      this.origins.delete(intent.idempotencyKey);
      if (result.status === 'ok') {
        const supplementId = intent.operation === 'create' && result.data.operation === 'create' ? result.data.supplement.id : 'supplementId' in intent ? intent.supplementId : null;
        // Still «pending» until the confirmed truth is read back: no write may start from the old catalogue.
        this.update({ intent: null, notice: null });
        await this.load();
        this.update({ write: 'idle', completed: { seq: ++this.seq, operation: intent.operation, supplementId, origin } });
        return;
      }
      const code = result.status === 'conflict' ? result.code : undefined;
      const terminal = code === 'SUPPLEMENT_DELETED' || result.status === 'not_found';
      const message = code && CONFLICT_MESSAGES[code] ? CONFLICT_MESSAGES[code] : result.message;
      this.update({ intent: null, notice: { kind: result.status === 'validation' ? 'invalid' : terminal ? 'terminal' : 'conflict', message, ...(code ? { code } : {}) } });
      await this.load();
      this.update({ write: 'idle' });
      return;
    }
    this.update({ write: 'uncertain', notice: { kind: 'info', message: result.status === 'unavailable'
      ? 'No sabemos si se guardó. Comprobar reenvía el mismo cambio, sin duplicarlo.' : 'Tu sesión necesita revalidarse. El cambio sigue guardado: comprobalo cuando vuelva.' } });
  }
}
