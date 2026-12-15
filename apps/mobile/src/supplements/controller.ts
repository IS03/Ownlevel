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
  /** idle = free; pending = in flight; uncertain = outcome unknown, the intent is kept and only resent with its key; blocked = storage failed. */
  write: 'idle' | 'pending' | 'uncertain' | 'blocked';
  intent: StoredSupplementIntent | null;
  notice: SupplementNotice | null;
  /** The last settled write, so the screen that sent it can move on (seq changes with each confirmation). */
  completed: { seq: number; operation: SupplementOperation; supplementId: string | null } | null;
};

const CONFLICT_MESSAGES: Record<string, string> = {
  SUPPLEMENT_CHANGED: 'Este suplemento cambió desde otro lado. Ya cargamos lo último: revisá y volvé a intentar.',
  SUPPLEMENT_SCHEDULE_DAY_OBSERVED: 'Hoy ya tiene tomas registradas, así que la pauta nueva empieza mañana.',
  SUPPLEMENT_DELETED: 'Este suplemento ya se eliminó.',
  IDEMPOTENCY_KEY_REUSED: 'Ese intento ya no sirve. Revisá lo último y probá de nuevo.',
};
const tomorrow = (date: string) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

export class SupplementController {
  private state: SupplementState = { load: 'loading', catalog: null, write: 'idle', intent: null, notice: null, completed: null };
  private listeners = new Set<() => void>();
  private disposed = false; private busy = false; private generation = 0; private seq = 0; private initialized: Promise<void> | null = null;

  constructor(
    private api: SupplementApi, private repository: SupplementIntentRepository,
    private key: () => string = () => `supplement:${Date.now()}:${Math.random().toString(36).slice(2, 12)}`,
  ) {}

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(patch: Partial<SupplementState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(listener => listener());
  }
  dispose() { this.disposed = true; this.generation++; this.listeners.clear(); }

  /** Recovers a stored intent (a write that never got a confirmed answer) and reads the catalogue. Safe to call twice. */
  initialize() {
    this.initialized ??= (async () => {
      try {
        const stored = await this.repository.read();
        if (stored) this.update({ write: 'uncertain', intent: stored, notice: { kind: 'info', message: 'Quedó un cambio sin confirmar. Comprobalo antes de hacer otro.' } });
      } catch {
        this.update({ write: 'blocked', notice: { kind: 'error', message: 'No pudimos leer el cambio guardado. Comprobá el almacenamiento.' } });
      }
      await this.load();
    })();
    return this.initialized;
  }

  /** A later answer never replaces a newer one. Failing to read keeps what was confirmed before, marked as stale by `load`. */
  async load() {
    const generation = ++this.generation;
    if (!this.state.catalog) this.update({ load: 'loading' });
    let result: MobileApiReadResult<SupplementCatalog>;
    try { result = await this.api.read(); } catch { if (generation === this.generation) this.update({ load: 'error' }); return; }
    if (this.disposed || generation !== this.generation) return;
    if (result.status === 'ok') this.update({ load: 'ready', catalog: result.data });
    else this.update({ load: result.status === 'unavailable' ? 'error' : 'denied' });
  }

  dismissNotice() { if (this.state.notice) this.update({ notice: null }); }

  /** Persists the intent before sending. While one is pending or uncertain no other write starts (no blind retry, no parallel writes). */
  async submit(request: SupplementRequest) {
    if (this.disposed || this.busy || this.state.write !== 'idle' || this.state.intent) return;
    const stored: StoredSupplementIntent = { version: 1, intent: { ...request, idempotencyKey: this.key() } as SupplementIntent };
    this.busy = true; this.update({ write: 'pending', notice: null });
    try {
      await this.repository.write(stored);
      this.update({ intent: stored });
      await this.send(stored);
    } catch {
      this.update({ write: 'blocked', intent: null, notice: { kind: 'error', message: 'No pudimos guardar el cambio en el teléfono, así que no lo enviamos. Probá de nuevo.' } });
    } finally { this.busy = false; }
  }

  /** «Comprobar»: resends the stored intent with the same key; the server answers with the original receipt if it already applied. */
  async recover() {
    if (this.disposed || this.busy) return;
    if (!this.state.intent) { this.update({ write: 'idle' }); return; }
    this.busy = true; this.update({ write: 'pending', notice: null });
    try { await this.send(this.state.intent); } finally { this.busy = false; }
  }

  private async send(stored: StoredSupplementIntent) {
    const { intent } = stored;
    let result: MobileApiRequestResult<SupplementReceipt>;
    try { result = await this.api.write(intent); } catch { result = { status: 'unavailable', reason: 'network', meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' } }; }
    if (this.disposed) return;
    if (result.status === 'ok') {
      await this.repository.clear(intent.idempotencyKey);
      const supplementId = intent.operation === 'create' && result.data.operation === 'create' ? result.data.supplement.id
        : 'supplementId' in intent ? intent.supplementId : null;
      this.update({ write: 'idle', intent: null, completed: { seq: ++this.seq, operation: intent.operation, supplementId } });
      await this.load();
      return;
    }
    if (result.status === 'conflict' || result.status === 'validation' || result.status === 'not_found') {
      // A definitive answer: nothing was applied. The truth is reloaded; the next attempt gets a new key.
      await this.repository.clear(intent.idempotencyKey);
      const code = result.status === 'conflict' ? result.code : undefined;
      const terminal = code === 'SUPPLEMENT_DELETED' || result.status === 'not_found';
      const message = code && CONFLICT_MESSAGES[code] ? CONFLICT_MESSAGES[code] : result.message;
      this.update({ write: 'idle', intent: null, notice: { kind: result.status === 'validation' ? 'invalid' : terminal ? 'terminal' : 'conflict', message, ...(code ? { code } : {}) } });
      await this.load();
      return;
    }
    this.update({ write: 'uncertain', notice: { kind: 'info', message: result.status === 'unavailable'
      ? 'No sabemos si se guardó. Comprobar reenvía el mismo cambio, sin duplicarlo.' : 'Tu sesión necesita revalidarse. El cambio sigue guardado: comprobalo cuando vuelva.' } });
  }

  /** The earliest date a schedule may start after the server reported that today has registered takes. */
  suggestedStart() { return this.state.catalog ? tomorrow(this.state.catalog.today) : null; }
}
