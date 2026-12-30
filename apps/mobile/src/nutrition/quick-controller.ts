import { foodQuickOption, type FoodDetail } from '@/api/nutrition-food';
import type { MobileApiReadResult, MobileApiRequestResult } from '@/api/results';
import { sameQuickSelection, type QuickOptions, type QuickOption, type QuickPreview, type QuickResponse, type QuickIntent, type QuickSelection } from '@/api/nutrition-quick';
import type { MobileNutritionDayResponse } from '@/api/nutrition-day';
import { QuickIntentRepository, type StoredQuickIntent } from './quick-storage';
import { loadableDay } from './day-format';
import type { QuickOptionsSnapshot } from './quick-options-storage';
import { multipliable, QUICK_TIMES_MAX, quickDraft, selectionFromDraft, type QuickDraft } from './quick-model';
export type QuickApi = { food?: (id: string) => Promise<MobileApiReadResult<FoodDetail>>; options: () => Promise<MobileApiReadResult<QuickOptions>>; preview: (s: QuickSelection) => Promise<MobileApiRequestResult<QuickPreview>>;
  confirm: (i: QuickIntent) => Promise<MobileApiRequestResult<QuickResponse>>; read: (date: string) => Promise<MobileApiReadResult<MobileNutritionDayResponse>> };
/**
 * #303 C3b: reopening Rápido may reuse the options this controller already holds (no second copy, no cache) instead of a
 * new GET, only while ALL hold: the last GET was complete (saved, suggested and pins «ok»), under 30 s old, no nutrition
 * write settled since that GET started (C1 per-domain revision, account-scoped), and the server's `today` is still the
 * Córdoba day. Conflict truth, a saved-suggestion confirmation, foreground and «Reintentar» always read.
 */
export type QuickOptionsReuse = { now: () => number; writeRevision: () => number; today: () => string };
export const QUICK_OPTIONS_REUSE_MS = 30_000;
export type QuickState = { phase: 'loading' | 'idle' | 'pending' | 'uncertain' | 'confirmed' | 'conflict' | 'blocked';
  inlineKey?: string | null; added?: Record<string, { meal: import('@/api/nutrition-day').NutritionDayMeal; date: string }>;
  /** #1038: sent with its sheet already gone. Stays on through a failure, so the capsule can say it, until it is settled or reviewed. */
  background: boolean;
  open: boolean; date: string | null; options: QuickOptions | null; optionsLoading: boolean; optionsError: boolean;
  /** The options on screen were reused at this opening (not read for it): pins must be verified before a write. */
  optionsReused: boolean;
  draft: QuickDraft | null; previousDraft: QuickDraft | null; preview: QuickPreview | null; previewLoading: boolean;
  intent: StoredQuickIntent | null; truth: QuickOption | null; message: string | null; errors: Record<string, string> };
export class QuickController {
  private state: QuickState = { phase: 'loading', background: false, open: false, date: null, options: null, optionsLoading: false, optionsError: false, optionsReused: false,
    draft: null, previousDraft: null, preview: null, previewLoading: false, intent: null, truth: null, message: null, errors: {} };
  private listeners = new Set<() => void>(); private disposed = false; private busy = false; private previewGeneration = 0; private optionsGeneration = 0;
  /** The last complete options GET: when it was confirmed and the write revision when it STARTED. */
  private lastOptions: { options: QuickOptions; at: number; revision: number } | null = null;
  constructor(private api: QuickApi, private repository: QuickIntentRepository, private invalidate: () => void,
    private newKey: () => string = () => `quick:${Date.now()}:${Math.random().toString(36).slice(2)}`, private reuse?: QuickOptionsReuse,
    private snapshot?: Pick<QuickOptionsSnapshot, 'read' | 'write'>) {}
  /** The options on screen came from this device's copy and no read has confirmed them yet. */
  private fromDevice = false;
  private canReuseOptions() {
    const last = this.lastOptions, reuse = this.reuse;
    if (!reuse || !last) return false;
    // A clock set back gives a negative age: never trusted as «recent», the opening reads.
    const age = reuse.now() - last.at;
    return this.state.options === last.options && !this.state.optionsError && age >= 0 && age < QUICK_OPTIONS_REUSE_MS
      && reuse.writeRevision() === last.revision && last.options.today === reuse.today();
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(patch: Partial<QuickState>) { if (!this.disposed) { this.state = { ...this.state, ...patch }; this.listeners.forEach(f => f()); } }
  dispose() { this.disposed = true; this.previewGeneration++; this.optionsGeneration++; this.listeners.clear(); this.confirmedListeners.clear(); }
  async initialize() {
    try { const stored = await this.repository.read();
      this.update(stored ? { phase: stored.receipt ? 'confirmed' : 'uncertain', intent: stored, draft: stored.draft, date: stored.intent.date,
        message: stored.receipt ? 'El intento está confirmado. Falta actualizar los datos.' : 'Hay un intento rápido sin resultado confirmado. Comprobalo antes de guardar otra comida.' } : { phase: 'idle' });
    } catch { this.update({ phase: 'blocked', message: 'No pudimos leer el intento local. Comprobá el almacenamiento.' }); }
    // The last confirmed list, for an instant first opening; a read that already answered always wins.
    const kept = await this.snapshot?.read().catch(() => null);
    if (kept && !this.state.options && !this.disposed) { this.fromDevice = true; this.update({ options: kept, ...(this.state.open ? { optionsReused: true } : {}) }); }
  }
  open(date: string, option?: QuickOption) {
    if (this.state.phase !== 'idle' || this.state.intent || this.busy || this.state.background) return;
    this.previewGeneration++; this.optionsGeneration++;
    const reused = !option && this.canReuseOptions();
    this.update({ optionsLoading: false, optionsError: false, optionsReused: reused || this.fromDevice, open: true, date, draft: null, previousDraft: null, preview: null, previewLoading: false, message: null, errors: {}, truth: null, added: {}, inlineKey: null });
    if (option) this.choose(option); else if (!reused) void this.loadOptions();
  }
  /** «Agregar» searches these options without opening Rápido: the same read, and the same rule to reuse a recent one. */
  prepare() {
    if (this.disposed || this.state.open || this.state.phase !== 'idle' || this.state.intent || this.busy || this.state.background) return;
    this.previewGeneration++; this.update({ draft: null, previousDraft: null, preview: null, previewLoading: false, message: null });
    if (!this.canReuseOptions()) void this.loadOptions();
  }
  /** An inline "+" add the user closed the sheet on: it finishes in the background (the day shows it running). */
  private backgroundInline: string | null = null;
  close() {
    if (this.state.inlineKey) { this.backgroundInline = this.state.inlineKey; this.update({ open: false }); return; }
    if (this.busy) return;
    this.previewGeneration++;
    this.update({ open: false, previewLoading: false,
      ...(this.state.phase === 'conflict' && !this.state.intent ? { phase: 'idle', draft: null, previousDraft: null, preview: null, truth: null, message: null } : {}) });
  }
  dirty() { const d = this.state.draft; return !!d && (d.times !== undefined || d.option.items.some(i => d.quantities[i.id] !== String(i.quantity).replace('.', ','))); }
  /** Back to the sheet with what was sent, exactly as it was left: a refusal or a conflict to review. */
  review() { if (this.state.background && !this.busy && this.state.draft) this.update({ background: false, open: true, date: this.state.draft.date }); }
  showRecovery() { if (this.state.intent && !this.busy) this.update({ background: false, open: true, date: this.state.intent.intent.date, draft: this.state.intent.draft }); }
  async loadOptions() {
    if (this.disposed) return;
    const generation = ++this.optionsGeneration; this.update({ optionsLoading: true, optionsError: false });
    if (this.state.draft?.option.source.kind === 'food') {
      const source = this.state.draft.option.source;
      try {
        const result = await this.api.food?.(source.id);
        if (this.disposed || generation !== this.optionsGeneration) return;
        this.update({ optionsLoading: false, optionsError: result?.status !== 'ok',
          ...(this.state.phase === 'conflict' ? { truth: result?.status === 'ok' && result.data.food?.isActive ? foodQuickOption(result.data.food) : null } : {}) });
      } catch { if (generation === this.optionsGeneration) this.update({ optionsLoading: false, optionsError: true, truth: null }); }
      return;
    }
    // A write that settles while this GET is in flight makes it unusable for a later reopening.
    const revision = this.reuse?.writeRevision() ?? 0;
    try { const result = await this.api.options();
      if (this.disposed || generation !== this.optionsGeneration) return;
      if (result.status !== 'ok') { this.lastOptions = null; this.update({ optionsLoading: false, optionsError: true }); return; }
      const complete = result.data.saved.status === 'ok' && result.data.suggested.status === 'ok' && result.data.pins.status === 'ok';
      this.lastOptions = complete && this.reuse ? { options: result.data, at: this.reuse.now(), revision } : null;
      this.fromDevice = false;
      if (complete) void this.snapshot?.write(result.data);
      this.update({ options: result.data, optionsLoading: false, optionsError: false, optionsReused: false });
      if (this.state.phase === 'conflict' && this.state.draft) {
        const src = this.state.draft.option.source, section = src.kind === 'saved' ? result.data.saved : result.data.suggested;
        this.update({ truth: section.status === 'ok' ? section.items.find(o => o.source.id === src.id) ?? null : null });
      }
    } catch { if (generation === this.optionsGeneration) { this.lastOptions = null; this.update({ optionsLoading: false, optionsError: true }); } }
  }
  choose(option: QuickOption, preview = true, times?: number) {
    if (this.state.phase !== 'idle' || this.state.intent || this.busy || !this.state.date) return;
    this.previewGeneration++; this.optionsGeneration++; this.update({ optionsLoading: false, draft: quickDraft(this.state.date, option, times), previousDraft: null, preview: null, message: null, errors: {}, truth: null });
    if (preview) void this.requestPreview();
  }
  /** «+» adds once; `times` (a saved meal, 2–20) adds it multiplied as one meal «NOMBRE ×N». Same preview, intent and notice. */
  async addInline(option: QuickOption, times?: number) {
    if (this.busy || this.state.phase !== 'idle' || this.state.intent || !this.state.open || this.state.draft) return;
    const key = `${option.source.kind}:${option.source.id}`;
    this.update({ inlineKey: key }); this.choose(option, false, times);
    await this.requestPreview();
    try {
      if (this.state.preview && this.state.inlineKey === key && this.state.phase === 'idle') await this.save();
      if (this.state.phase === 'idle' && !this.state.intent) this.update({ inlineKey: null, draft: null, preview: null });
    } finally { if (this.backgroundInline === key) this.backgroundInline = null; }
  }
  removeAdded(key: string) { const added = { ...this.state.added }; delete added[key]; this.update({ added }); }
  timing(mealLabel: QuickDraft['mealLabel'], consumedAt?: string, declared = false) {
    if (this.state.draft && !this.state.intent && !this.busy && this.state.phase === 'idle') {
      this.previewGeneration++; this.update({ draft: { ...this.state.draft, mealLabel, ...(consumedAt ? { consumedAt } : {}), ...(declared ? { consumedAtSource: 'user_declared' as const } : {}) }, preview: null, previewLoading: false });
    }
  }
  private confirmedListeners = new Set<(meal: import('@/api/nutrition-day').NutritionDayMeal, date: string) => void>();
  subscribeConfirmed = (f: (meal: import('@/api/nutrition-day').NutritionDayMeal, date: string) => void) => { this.confirmedListeners.add(f); return () => { this.confirmedListeners.delete(f); }; };
  back() {
    if (this.state.intent || this.busy || this.state.phase === 'blocked') return;
    this.previewGeneration++; this.update({ phase: 'idle', inlineKey: null, draft: null, previousDraft: null, preview: null, previewLoading: false, truth: null, errors: {}, message: null });
  }
  changeDate(date: string) {
    if (this.state.phase !== 'idle' || this.busy || this.state.intent || this.state.inlineKey) return;
    const d = this.state.draft;
    this.previewGeneration++; this.update({ date, added: {}, ...(d ? { draft: { ...d, date, ...(d.consumedAt ? { consumedAt: `${date}T${new Date(Date.parse(d.consumedAt) - 10800000).toISOString().slice(11,16)}:00-03:00` } : {}) } } : {}), preview: null, previewLoading: false });
  }
  change(itemId: string, value: string) {
    const d = this.state.draft;
    if (!d || !d.option.items.some(i => i.id === itemId) || this.state.intent || this.state.phase !== 'idle' || this.busy) return;
    this.previewGeneration++; this.update({ draft: { ...d, quantities: { ...d.quantities, [itemId]: value } }, preview: null, previewLoading: false, errors: {}, message: null });
  }
  /** Portions of a simple saved meal under review: 1 is the meal itself; 2–20 register it as «NOMBRE ×N». */
  portions(n: number) {
    const d = this.state.draft;
    if (!d || !multipliable(d.option) || this.state.intent || this.state.phase !== 'idle' || this.busy || this.state.inlineKey) return;
    const next = Math.max(1, Math.min(QUICK_TIMES_MAX, Math.round(n)));
    if (next === (d.times ?? 1)) return;
    const { times: _previous, ...rest } = d;
    this.previewGeneration++; this.update({ draft: next > 1 ? { ...rest, times: next } : rest, preview: null, previewLoading: false, errors: {}, message: null });
  }
  async requestPreview() {
    if (this.disposed || this.state.phase !== 'idle' || !this.state.draft || this.busy || this.state.intent) return;
    const { selection, errors } = selectionFromDraft(this.state.draft);
    if (!selection) { this.update({ errors, preview: null }); return; }
    const generation = ++this.previewGeneration; this.update({ previewLoading: true, preview: null, errors: {}, message: null });
    try { const result = await this.api.preview(selection);
      if (this.disposed || generation !== this.previewGeneration || (!this.state.open && !this.backgroundInline)) return;
      if (result.status === 'ok' && sameQuickSelection(selection, result.data.selection)) this.update({ preview: result.data, previewLoading: false });
      else if (result.status === 'conflict') {
        this.update({ phase: 'conflict', previewLoading: false, message: result.message, truth: null }); await this.loadOptions();
      } else this.update({ previewLoading: false, message: result.status === 'validation' ? result.message : 'No pudimos calcular la vista previa. Tu selección sigue intacta.' });
    } catch { if (generation === this.previewGeneration) this.update({ previewLoading: false, message: 'No pudimos calcular la vista previa.' }); }
  }
  reviewTruth() {
    const { truth, draft } = this.state;
    if (!truth || !draft || this.state.phase !== 'conflict' || this.busy) return;
    // Deliberate review only. Web may replace ingredient IDs; preserve the old
    // draft as visible reference, never silently assign an old quantity to a new item.
    const next = { ...quickDraft(draft.date, truth), ...('mealLabel' in draft ? { mealLabel: draft.mealLabel } : {}), ...('consumedAt' in draft ? { consumedAt: draft.consumedAt } : {}), ...('consumedAtSource' in draft ? { consumedAtSource: draft.consumedAtSource } : {}) };
    for (const item of truth.items) if (draft.quantities[item.id] !== undefined) next.quantities[item.id] = draft.quantities[item.id];
    this.update({ phase: 'idle', inlineKey: null, draft: next, previousDraft: draft, truth: null, preview: null, message: 'Revisá esta versión y calculá una nueva vista previa antes de confirmar.' });
  }
  /** `background`: the sheet closes once the intent is stored on this device (never before), and the write goes on without it. */
  async save(operation: QuickIntent['operation'] = 'register', background = false) {
    const { draft, preview } = this.state;
    if (this.disposed || this.busy || this.state.phase !== 'idle' || this.state.intent || !draft || !preview) return;
    const selection = selectionFromDraft(draft).selection;
    if (!selection || !sameQuickSelection(preview.selection, selection) || operation === 'saveSuggestion' && selection.source.kind !== 'suggestion') return;
    // B4-4: a day that has not come yet only takes what is planned, which is not written here.
    if (operation === 'register' && draft.date !== loadableDay(draft.date)) { this.update({ message: 'Elegí hoy o un día pasado.' }); return; }
    const stored: StoredQuickIntent = { version: 1, intent: { ...selection, operation, idempotencyKey: this.newKey() }, draft };
    this.busy = true; this.previewGeneration++; this.update({ phase: 'pending', message: null });
    try { await this.repository.write(stored); this.update({ intent: stored, ...(background ? { background: true, open: false } : {}) }); await this.send(stored); }
    catch { this.update({ phase: 'blocked', message: 'No pudimos conservar el intento local. Comprobá el almacenamiento antes de continuar.' }); }
    finally { this.busy = false; }
  }
  async recover() {
    if (this.disposed || this.busy) return;
    if (!this.state.intent) { await this.initialize(); return; }
    this.busy = true; const stored = this.state.intent; this.update({ phase: 'pending', message: null });
    try { if (stored.receipt) await this.confirmed(stored); else await this.send(stored); }
    catch { this.update({ phase: 'uncertain', message: 'El intento sigue guardado. No pudimos comprobar su resultado.' }); }
    finally { this.busy = false; }
  }
  private async send(stored: StoredQuickIntent) {
    if (this.disposed) return;
    let result: MobileApiRequestResult<QuickResponse>;
    try { result = await this.api.confirm(stored.intent); }
    catch { this.update({ phase: 'uncertain', message: 'No sabemos si se guardó. Comprobar usa exactamente el mismo intento.' }); return; }
    if (result.status === 'ok' && !('error' in result.data)) {
      const confirmed = { ...stored, receipt: result.data }; this.update({ intent: confirmed, phase: 'confirmed' });
      await this.repository.write(confirmed); await this.confirmed(confirmed); return;
    }
    if (['conflict','validation','not_found'].includes(result.status)) {
      await this.repository.clear(stored.intent.idempotencyKey);
      const message = 'message' in result ? result.message : 'Revisá la opción.';
      this.update({ intent: null, phase: result.status === 'validation' ? 'idle' : 'conflict', preview: null, message, truth: null });
      if (result.status === 'conflict') await this.loadOptions(); return;
    }
    this.update({ phase: 'uncertain', message: 'El resultado es incierto. Conservamos el intento; recuperalo explícitamente.' });
  }
  private async confirmed(stored: StoredQuickIntent) {
    const receipt = stored.receipt!; this.invalidate();
    let registered: import('@/api/nutrition-day').NutritionDayMeal | undefined;
    if (receipt.operation === 'register') {
      const result = await this.api.read(receipt.date);
      if (this.disposed) return;
      if (result.status !== 'ok' || result.data.date !== receipt.date || result.data.nutrition.status !== 'ok') {
        this.update({ phase: 'confirmed', message: 'La comida está confirmada. Falta actualizar el día; no vuelvas a registrarla.' }); return;
      }
      registered = result.data.nutrition.data.meals.find(m => m.id === receipt.resourceId);
      // Retain the version created by THIS write. Undo must conflict if someone edited it.
      if (registered) registered = { ...registered, updatedAt: receipt.updatedAt };
    } else {
      await this.loadOptions();
      if (this.disposed) return;
      if (this.state.optionsError || this.state.options?.saved.status !== 'ok') {
        this.update({ phase: 'confirmed', message: 'La habitual está confirmada. Falta actualizar la lista.' }); return;
      }
    }
    await this.repository.clear(stored.intent.idempotencyKey);
    if (registered) {
      const key = `${stored.draft.option.source.kind}:${stored.draft.option.source.id}`;
      this.update({ added: { ...this.state.added, [key]: { meal: registered, date: receipt.date } } });
      this.confirmedListeners.forEach(f => f(registered!, receipt.date));
    }
    this.update({ phase: 'idle', background: false, intent: null, open: !!this.state.inlineKey && !this.backgroundInline, inlineKey: null, draft: null, preview: null, previousDraft: null, truth: null,
      message: receipt.operation === 'register' ? 'Comida registrada.' : 'Guardada como habitual. No agregamos otra comida al día.' });
  }
}
