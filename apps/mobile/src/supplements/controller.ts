import { isDeniedResult, type MobileApiDeniedResult, type MobileApiReadResult, type MobileApiRequestResult } from '@/api/results';
import type { SupplementCatalog } from '@/api/supplements';
import type { SupplementDay, SupplementWriteIntent, SupplementWriteOperation, SupplementWriteReceipt } from '@/api/supplements-day';
import { SupplementIntentRepository, type StoredSupplementIntent } from './storage';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** What a screen asks for: the controller adds the idempotency key and owns the write from there. */
export type SupplementRequest = DistributiveOmit<SupplementWriteIntent, 'idempotencyKey'>;

export type SupplementApi = {
  read: () => Promise<MobileApiReadResult<SupplementCatalog>>;
  readDay: (date: string) => Promise<MobileApiReadResult<SupplementDay>>;
  write: (intent: SupplementWriteIntent) => Promise<MobileApiRequestResult<SupplementWriteReceipt>>;
  /** Cancels the reads in flight, so a later read cannot share the answer of one asked for before. Writes are untouched. */
  abandonReads?: () => void;
};
/** `date` marks a notice of a day write: it stays visible where the day is shown, with the day it refers to, until it is dismissed. */
export type SupplementNotice = { kind: 'conflict' | 'invalid' | 'terminal' | 'info' | 'error'; message: string; code?: string; date?: string };
/** One retained reading of a day. `outdated` = something confirmed since (a schedule change) may have moved it: it is shown, but not written from. */
export type DayEntry = { load: 'loading' | 'ready' | 'error' | 'denied'; day: SupplementDay | null; outdated: boolean };
export type SupplementCompleted = {
  seq: number; operation: SupplementWriteOperation; supplementId: string | null; origin: string | null;
  /** The day a day write belongs to (null for catalogue writes). */
  date: string | null;
  /** The write created, linked, corrected or removed a meal: Nutrición and Inicio read it again. */
  nutritionTouched: boolean;
  /** `register` only: what Deshacer needs (the whole operation, with each event's revision). */
  operationId: string | null;
};
export type SupplementState = {
  /** Reading the catalogue: `denied` (session) and `error` (unavailable) are never an empty catalogue. */
  load: 'loading' | 'ready' | 'error' | 'denied';
  catalog: SupplementCatalog | null;
  /** The days read so far (a few, by date): the same instance serves Inicio and Nutrición, one read per day. */
  days: Record<string, DayEntry>;
  /**
   * idle = free; pending = in flight or reconciling (the truth is re-read before it is free again); uncertain = the outcome or its
   * local settlement is unknown, the intent is kept and only resent with its key; blocked = the journal cannot be trusted
   * (nothing was sent), `recover()` checks the storage again.
   */
  write: 'idle' | 'pending' | 'uncertain' | 'blocked';
  intent: StoredSupplementIntent | null;
  notice: SupplementNotice | null;
  /** The last settled write; `origin` is the screen that asked, so only that screen reacts (seq changes with each confirmation). */
  completed: SupplementCompleted | null;
};

const CONFLICT_MESSAGES: Record<string, string> = {
  SUPPLEMENT_CHANGED: 'Este suplemento cambió desde otro lado. Ya cargamos lo último: revisalo antes de volver a guardar.',
  SUPPLEMENT_SCHEDULE_DAY_OBSERVED: 'Hoy ya tiene tomas registradas: elegí mañana o una fecha posterior.',
  SUPPLEMENT_DELETED: 'Este suplemento ya se eliminó.',
  IDEMPOTENCY_KEY_REUSED: 'Ese intento ya no sirve. Revisá lo último y probá de nuevo.',
  SUPPLEMENT_DAY_CHANGED: 'Esa toma cambió mientras la registrabas. Ya cargamos lo último: revisalo y volvé a intentar.',
  SUPPLEMENT_EVENT_CHANGED: 'Ese registro ya cambió o se deshizo. Ya cargamos lo último y no se modificó nada.',
  SUPPLEMENT_CONTEXT_CHANGED: 'El contexto del día cambió desde otro lado. Ya cargamos lo último.',
  SUPPLEMENT_NUTRITION_CHANGED: 'La comida cambió en Nutrición, así que no tocamos nada. Revisá el día y volvé a intentar.',
  DAY_HAS_HISTORICAL_SUMMARY: 'Ese día tiene un resumen histórico y no admite comidas detalladas. Registralo solo como suplemento.',
};
const REFRESH_MIN_MS = 1500;
/** A day read this recently is reused (Inicio and Nutrición share it); a failed read, an outdated day or a write never wait for it. */
export const DAY_REUSE_MS = 30_000;
const DAY_CACHE_LIMIT = 8;
const unavailable = { status: 'unavailable', reason: 'network', meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' } } as const;
function touchesNutrition(receipt: SupplementWriteReceipt): boolean {
  switch (receipt.operation) {
    case 'register': return receipt.events.some(event => event.nutrition !== null);
    case 'correct': return receipt.event.nutrition !== null;
    // Undo returns only {id, updatedAt, voidedAt} per event: a meal moved only if the server says it removed one.
    case 'undo': return receipt.removedMealIds.length > 0;
    default: return false;
  }
}

export class SupplementController {
  private state: SupplementState = { load: 'loading', catalog: null, days: {}, write: 'blocked', intent: null, notice: null, completed: null };
  private listeners = new Set<() => void>();
  private disposed = false; private busy = false; private generation = 0; private seq = 0;
  /** Grows with every denial, ours or one brought in: a write prepared before it must not be sent. */
  private revocation = 0;
  private deniedListener: ((result: MobileApiDeniedResult) => void) | null = null;
  /** The journal (stored intent) has been read: no write may start before that. */
  private journalRead = false;
  private journalInit: Promise<void> | null = null;
  private initialized: Promise<void> | null = null;
  private lastLoadAt = 0;
  /** Which screen asked for the intent being settled (memory only: after a restart nobody navigates). */
  private origins = new Map<string, string | null>();
  private dayGeneration = new Map<string, number>();
  private dayInflight = new Map<string, Promise<void>>();
  private dayLoadedAt = new Map<string, number>();
  /** Days a mounted screen is showing: the ones refreshed when the app comes back to the foreground. */
  private watched = new Map<string, number>();
  /** The external write counter (training, Nutrición) each day was read at: it decides whether a recent reading still holds. */
  private dayRevision = new Map<string, number>();
  /** Focus/foreground refreshes asked while a write was settling: they run once it is free. */
  private deferredDays = new Set<string>();
  private deferredCatalog = false;

  constructor(
    private api: SupplementApi, private repository: SupplementIntentRepository,
    private key: () => string = () => `supplement:${Date.now()}:${Math.random().toString(36).slice(2, 12)}`,
    private now: () => number = Date.now,
    /** Settled writes elsewhere that can move a day (a session, a Nutrición mark): a reading older than the last one is read again. */
    private externalRevision: () => number = () => 0,
  ) {}

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(patch: Partial<SupplementState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(listener => listener());
  }
  /** Told when a read or a write of this controller is denied, after its own state has been dropped. */
  onDenied(listener: (result: MobileApiDeniedResult) => void) {
    this.deniedListener = listener;
    return () => { if (this.deniedListener === listener) this.deniedListener = null; };
  }
  /** The other memory of Suplementos was denied: same effect as a denial of our own, and it is not reported back. */
  revokeFromOutside() {
    if (!this.disposed) this.drop();
  }
  private revoke(result: MobileApiDeniedResult) {
    if (this.disposed) return;
    this.drop();
    this.deniedListener?.(result);
  }
  /**
   * Authorization was lost: nothing protected stays in memory, and an answer already on its way cannot bring it back. The
   * journal, the stored intent and the write state are not touched.
   */
  private drop() {
    this.revocation++;
    this.api.abandonReads?.();
    this.generation++;
    this.dayGeneration.forEach((value, date) => this.dayGeneration.set(date, value + 1));
    this.dayInflight.clear();
    const days: Record<string, DayEntry> = Object.fromEntries(Object.keys(this.state.days).map(date => [date, { load: 'denied', day: null, outdated: false }]));
    this.update({ load: 'denied', catalog: null, days });
  }
  dispose() { this.disposed = true; this.generation++; this.dayGeneration.forEach((value, date) => this.dayGeneration.set(date, value + 1)); this.listeners.clear(); }

  /** Reads the journal only (what Inicio needs). Until it is read no write can start. Safe to call twice. */
  initializeJournal() {
    this.journalInit ??= this.readJournal();
    return this.journalInit;
  }

  /** Journal, then the catalogue (the administration screens). */
  initialize() {
    this.initialized ??= (async () => {
      await this.initializeJournal();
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
    else if (isDeniedResult(result)) this.revoke(result);
    else this.update({ load: 'error' });
  }

  /** Revalidates on focus; never while a write is settling and not twice in a burst. */
  refresh() {
    if (this.disposed) return Promise.resolve();
    if (this.busy) { this.deferredCatalog = true; return Promise.resolve(); }
    if (this.now() - this.lastLoadAt < REFRESH_MIN_MS) return Promise.resolve();
    return this.load();
  }

  // ------------------------------------------------------------------------------------------------------------ days

  /**
   * Reads one day. `join` (default) shares a read already in flight, so two surfaces asking for the same day cost one GET; a
   * read after a write never joins one that started before it (it could carry the old truth). The newest read wins.
   */
  loadDay(date: string, join = true): Promise<void> {
    const inflight = this.dayInflight.get(date);
    if (join && inflight) return inflight;
    const generation = (this.dayGeneration.get(date) ?? 0) + 1;
    this.dayGeneration.set(date, generation);
    this.dayLoadedAt.set(date, this.now());
    this.dayRevision.set(date, this.externalRevision());
    const previous = this.state.days[date];
    if (!previous) this.setDay(date, { load: 'loading', day: null, outdated: false });
    const run = (async () => {
      let result: MobileApiReadResult<SupplementDay>;
      try { result = await this.api.readDay(date); } catch { result = unavailable; }
      if (this.disposed || generation !== this.dayGeneration.get(date)) return;
      const current = this.state.days[date];
      if (result.status === 'ok') this.setDay(date, { load: 'ready', day: result.data, outdated: false });
      else if (isDeniedResult(result)) { this.revoke(result); this.setDay(date, { load: 'denied', day: null, outdated: false }); }
      else this.setDay(date, { load: 'error', day: current?.day ?? null, outdated: current?.outdated ?? false });
    })().finally(() => { if (this.dayInflight.get(date) === run) this.dayInflight.delete(date); });
    this.dayInflight.set(date, run);
    return run;
  }

  /** Focus/foreground revalidation: reuses a recent confirmed read; retries a failed or outdated one. */
  refreshDay(date: string): Promise<void> {
    if (this.disposed) return Promise.resolve();
    // A surface that gains focus while a write settles is not forgotten: the refresh runs when the write is free.
    if (this.busy) { this.deferredDays.add(date); return Promise.resolve(); }
    const entry = this.state.days[date];
    const external = this.externalRevision() !== this.dayRevision.get(date);
    if (entry && entry.load === 'ready' && !entry.outdated && !external && this.now() - (this.dayLoadedAt.get(date) ?? 0) < DAY_REUSE_MS) return Promise.resolve();
    if (entry && entry.load !== 'ready' && this.now() - (this.dayLoadedAt.get(date) ?? 0) < REFRESH_MIN_MS) return Promise.resolve();
    return this.loadDay(date);
  }

  /** A screen showing `date`: refreshed when the app returns to the foreground. */
  watchDay(date: string) {
    this.watched.set(date, (this.watched.get(date) ?? 0) + 1);
    return () => {
      const left = (this.watched.get(date) ?? 1) - 1;
      if (left <= 0) this.watched.delete(date); else this.watched.set(date, left);
    };
  }

  /** The app came back: the catalogue (only if it was ever read) and the days a screen is showing. */
  foreground() {
    if (this.state.catalog) void this.refresh();
    this.watched.forEach((_count, date) => { void this.refreshDay(date); });
  }

  private setDay(date: string, entry: DayEntry) {
    const days = { ...this.state.days, [date]: entry };
    // A few days only: the oldest reading goes first, never the day an unresolved intent belongs to nor one a screen is showing.
    const keep = new Set<string>([date, ...this.watched.keys()]);
    const pending = this.state.intent?.intent;
    if (pending && 'date' in pending) keep.add(pending.date);
    const dates = Object.keys(days);
    if (dates.length > DAY_CACHE_LIMIT) {
      for (const candidate of dates.sort((a, b) => (this.dayLoadedAt.get(a) ?? 0) - (this.dayLoadedAt.get(b) ?? 0))) {
        if (Object.keys(days).length <= DAY_CACHE_LIMIT) break;
        if (!keep.has(candidate)) { delete days[candidate]; this.dayLoadedAt.delete(candidate); }
      }
    }
    this.update({ days });
  }

  /**
   * A confirmed catalogue change moves what every retained day shows. Readings in flight may carry the old truth, so they are
   * dropped (their generation is superseded) and nothing joins them; every cached day is marked outdated. Returns the days to read
   * again now: the ones a screen shows plus the ones that were being read, never the whole history.
   */
  private invalidateDays(): string[] {
    const affected = new Set<string>([...this.watched.keys(), ...this.dayInflight.keys()]);
    const days: Record<string, DayEntry> = {};
    for (const [date, entry] of Object.entries(this.state.days)) {
      days[date] = { ...entry, outdated: true };
      this.dayGeneration.set(date, (this.dayGeneration.get(date) ?? 0) + 1);
    }
    this.dayInflight.clear();
    this.update({ days });
    return [...affected];
  }

  /** The provider invalidated the shared reads because of our own write: days read at `from` were not moved by it, so they stay current. */
  absorbExternal(from: number, to: number) {
    this.dayRevision.forEach((value, date) => { if (value === from) this.dayRevision.set(date, to); });
  }

  private flushDeferred() {
    if (this.disposed) return;
    const dates = [...this.deferredDays]; this.deferredDays.clear();
    dates.forEach(date => { if (this.watched.has(date)) void this.refreshDay(date); });
    if (this.deferredCatalog) { this.deferredCatalog = false; void this.refresh(); }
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
    const stale = (message: string) => { this.update({ notice: { kind: 'error', message, ...('date' in request ? { date: request.date } : {}) } }); };
    if ('date' in request) {
      const entry = this.state.days[request.date];
      if (!entry || entry.load !== 'ready' || !entry.day || entry.outdated) return stale('Tus datos de ese día no están actualizados, así que no guardamos el cambio. Actualizá y volvé a intentar.');
      if (request.operation === 'register' && request.date > entry.day.today) return stale('No se pueden registrar tomas en días que todavía no llegaron.');
    } else if (this.state.load !== 'ready' || !this.state.catalog) {
      return stale('Tus datos no están actualizados, así que no guardamos el cambio. Actualizá y volvé a intentar.');
    }
    const stored: StoredSupplementIntent = { version: 1, intent: { ...request, idempotencyKey: this.key() } as SupplementWriteIntent };
    const revocation = this.revocation;
    this.busy = true; this.update({ write: 'pending', notice: null });
    try {
      try { await this.repository.write(stored); } catch {
        this.update({ write: 'blocked', intent: null, notice: { kind: 'error', message: 'No pudimos guardar el cambio en el teléfono, así que no lo enviamos. Comprobá el almacenamiento y probá de nuevo.' } });
        return;
      }
      // The account may have changed while persisting: the intent stays in its own journal and nothing is sent.
      if (this.disposed) return;
      // Authorization was lost while persisting: the readings this write was built from are gone, and it was never sent.
      if (this.revocation !== revocation) {
        try { await this.repository.clear(stored.intent.idempotencyKey); } catch {
          this.update({ write: 'uncertain', intent: stored, notice: { kind: 'info', message: 'No enviamos el cambio y no pudimos cerrar el registro local. Comprobar lo envía una sola vez.' } });
          return;
        }
        this.update({ write: 'idle', intent: null, notice: { kind: 'info', message: 'Necesitás iniciar sesión de nuevo, así que no enviamos el cambio.', ...('date' in request ? { date: request.date } : {}) } });
        return;
      }
      this.origins.set(stored.intent.idempotencyKey, origin);
      this.update({ intent: stored });
      await this.send(stored);
    } finally { this.busy = false; this.flushDeferred(); }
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
        if (this.journalRead && this.state.write === 'idle' && this.state.catalog) await this.load();
        return;
      }
      this.update({ write: 'pending', notice: null });
      await this.send(this.state.intent);
    } finally { this.busy = false; this.flushDeferred(); }
  }

  private async send(stored: StoredSupplementIntent) {
    const { intent } = stored;
    let result: MobileApiRequestResult<SupplementWriteReceipt>;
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
      const date = 'date' in intent ? intent.date : null;
      // Still «pending» until the confirmed truth is read back: no write may start from the old reading.
      const reload = async () => {
        if (date) await this.loadDay(date, false);
        else { const affected = this.invalidateDays(); await this.load(); await Promise.all(affected.map(day => this.loadDay(day, false))); }
      };
      if (result.status === 'ok') {
        const receipt = result.data;
        const supplementId = receipt.operation === 'create' ? receipt.supplement.id
          : receipt.operation === 'register' ? (receipt.events.length === 1 ? receipt.events[0].supplementId : null)
          : 'supplementId' in intent ? intent.supplementId : null;
        this.update({ intent: null, notice: null });
        await reload();
        this.update({ write: 'idle', completed: { seq: ++this.seq, operation: intent.operation, supplementId, origin, date,
          nutritionTouched: touchesNutrition(receipt), operationId: receipt.operation === 'register' ? receipt.operationId : null } });
        return;
      }
      const code = result.status === 'conflict' ? result.code : undefined;
      const terminal = code === 'SUPPLEMENT_DELETED' || result.status === 'not_found';
      const message = code && CONFLICT_MESSAGES[code] ? CONFLICT_MESSAGES[code] : result.message;
      this.update({ intent: null, notice: { kind: result.status === 'validation' ? 'invalid' : terminal ? 'terminal' : 'conflict', message, ...(code ? { code } : {}), ...(date ? { date } : {}) } });
      await reload();
      // A deleted or missing target also moves the other reading (the day lists the supplement, the catalogue its row).
      if (date && terminal) await this.reconcileCatalog();
      this.update({ write: 'idle' });
      return;
    }
    // A denied write takes the protected readings with it, but not the intent: it stays stored and is only resent with its key.
    const denied = isDeniedResult(result);
    if (isDeniedResult(result)) this.revoke(result);
    this.update({ write: 'uncertain', notice: { kind: 'info', message: denied
      ? 'Tu sesión necesita revalidarse. El cambio sigue guardado: comprobalo cuando vuelva.' : 'No sabemos si se guardó. Comprobar reenvía el mismo cambio, sin duplicarlo.' } });
  }

  /**
   * What the day just learned (a supplement deleted elsewhere) makes the retained catalogue known-obsolete: it stays visible but
   * marked, catalogue writes are blocked until a read confirms it, and that read starts now. With no catalogue ever read there is
   * nothing stale to protect.
   */
  private async reconcileCatalog() {
    if (!this.state.catalog) { this.lastLoadAt = 0; return; }
    this.update({ load: 'loading' });
    await this.load();
  }
}
