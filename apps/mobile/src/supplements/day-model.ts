// Daily log model (F1.2b): rows, groups, summary text, drafts and previews. Pure: no storage, no network.
// The server derives every state and counter (derive.ts); this only decides what to show and what an action asks for.
import type { SupplementFoodSnapshot, SupplementMoment, SupplementUnit } from '@/api/supplements';
import type {
  DayContext, DayItem, DayOccurrence, DaySummary, DaySupplement, EventNutrition, MealValues, SupplementContextValue, SupplementDay, SupplementEvent,
} from '@/api/supplements-day';
import type { DayEntry } from './controller';
import { doseText, formatAmount, parseAmount } from './model';

export type DayRow = { supplement: DaySupplement; occurrence: DayOccurrence };

const MOMENT_ORDER: readonly SupplementMoment[] = ['morning', 'pre_workout', 'midday', 'post_workout', 'afternoon', 'dinner', 'night', 'flexible'];
const bySortOrder = (a: DaySupplement, b: DaySupplement) => a.sortOrder - b.sortOrder;

/**
 * Which occurrences a day shows: the scheduled ones, the conditional ones still waiting for the day's context (neutral, not
 * pending) and any that already has facts. An occurrence that does not apply today and has no events is not shown at all.
 */
export function dayRows(day: SupplementDay): DayRow[] {
  const rows: DayRow[] = [];
  for (const supplement of [...day.supplements].sort(bySortOrder)) {
    for (const occurrence of [...supplement.occurrences].sort((a, b) => a.position - b.position)) {
      if (occurrence.eligible || occurrence.conditional === 'pending_context' || occurrence.events.length > 0) rows.push({ supplement, occurrence });
    }
  }
  return rows;
}

export function groupByMoment(rows: readonly DayRow[]): { moment: SupplementMoment; rows: DayRow[] }[] {
  return MOMENT_ORDER.map(moment => ({ moment, rows: rows.filter(row => row.occurrence.moment === moment) })).filter(group => group.rows.length > 0);
}

/**
 * Only occurrences that are due, with no consumption and no decision: partial, skipped, conditional and out-of-schedule ones never join a
 * group. Eligibility is the server's, for THAT day: a supplement archived today still had its schedule on a past day (the archive only
 * ends the schedule from its cut-off on), so `archivedAt` never decides it.
 */
export const isPendingEligible = (row: DayRow) => row.occurrence.eligible && row.occurrence.state === 'unregistered';
export const pendingOf = (rows: readonly DayRow[]) => rows.filter(isPendingEligible);
/** A linked supplement offers a nutritional decision on its own; inside a group it is registered as supplement only. */
export const hasLink = (row: DayRow) => row.supplement.version?.nutrition != null;

export const MAX_GROUP = 20;

export function consumeItem(row: DayRow, quantity: number, declaredTime: string | null, nutrition?: DayItem['nutrition']): DayItem {
  const { occurrence, supplement } = row;
  return { supplementId: supplement.id, kind: 'consume', slotKey: occurrence.slotKey, quantity, unit: occurrence.unit, customUnitLabel: occurrence.customUnitLabel,
    declaredTime, revision: occurrence.revision, ...(nutrition && nutrition.mode !== 'none' ? { nutrition } : {}) };
}
/** «Hoy no» for the whole occurrence; with consumption already there, only the remainder is skipped (never an overwrite). */
export function skipItem(row: DayRow): DayItem | null {
  const { occurrence, supplement } = row;
  const kind = occurrence.state === 'unregistered' ? 'skip_slot' : occurrence.state === 'partial' ? 'skip_remainder' : null;
  return kind ? { supplementId: supplement.id, kind, slotKey: occurrence.slotKey, quantity: null, unit: null, customUnitLabel: null, declaredTime: null, revision: occurrence.revision } : null;
}
export type ExplicitUnit = { unit: SupplementUnit; customUnitLabel: string | null };
/**
 * An extra take outside the schedule: the revision is the supplement's `scheduleRevision`. The unit is the one of the day's version;
 * with no version in force that day (before the first schedule) it is the one the user chose, explicit and never taken from a future
 * schedule. null when there is neither.
 */
export function additionalItem(supplement: DaySupplement, quantity: number, declaredTime: string | null, nutrition?: DayItem['nutrition'], explicit?: ExplicitUnit | null): DayItem | null {
  const unit = supplement.version ? { unit: supplement.version.unit, customUnitLabel: supplement.version.customUnitLabel } : explicit ?? null;
  if (!unit) return null;
  return { supplementId: supplement.id, kind: 'consume', slotKey: null, quantity, unit: unit.unit, customUnitLabel: unit.customUnitLabel, declaredTime,
    revision: supplement.scheduleRevision, ...(nutrition && nutrition.mode !== 'none' ? { nutrition } : {}) };
}

/**
 * The supplements offered for an extra take on `date`: the active ones (even before their first schedule: C3), and an archived one only
 * for a day where it still had its schedule or that already passed. Never a supplement archived for today and later.
 */
export function additionalOptions(day: SupplementDay, date: string): DaySupplement[] {
  return day.supplements.filter(s => s.archivedAt === null || s.version !== null || date < day.today);
}

/** What a group registers at once: the server's atomic limit is 20, so more pending takes are never split silently. */
export function groupPlan(rows: readonly DayRow[]): { items: DayItem[]; total: number; remaining: number } {
  const pending = pendingOf(rows);
  const taken = pending.slice(0, MAX_GROUP);
  return { items: taken.map(row => consumeItem(row, row.occurrence.dose, null)), total: pending.length, remaining: pending.length - taken.length };
}
export const groupItems = (rows: readonly DayRow[]): DayItem[] => groupPlan(rows).items;

function activeEvents(day: SupplementDay, operationId: string): SupplementEvent[] {
  const seen = new Map<string, SupplementEvent>();
  for (const supplement of day.supplements) {
    for (const event of [...supplement.occurrences.flatMap(o => o.events), ...supplement.additional]) {
      if (event.operationId === operationId && event.voidedAt === null) seen.set(event.id, event);
    }
  }
  return [...seen.values()];
}
/** Every active event of an operation, each with its revision: Deshacer reverts the whole operation or nothing. */
export function operationEvents(day: SupplementDay, operationId: string): { id: string; updatedAt: string }[] {
  return activeEvents(day, operationId).map(({ id, updatedAt }) => ({ id, updatedAt }));
}
/** What Deshacer asks for, plus the meals this operation created (the only ones the server may report as removed). */
export function undoPlan(day: SupplementDay, operationId: string): { events: { id: string; updatedAt: string }[]; mealIds: string[]; mealChanged: boolean } {
  const events = activeEvents(day, operationId);
  const created = events.flatMap(e => (e.nutrition?.mode === 'created' && e.nutrition.mealId ? [e.nutrition] : []));
  return {
    events: events.map(({ id, updatedAt }) => ({ id, updatedAt })), mealIds: created.map(n => n.mealId as string),
    // A meal this operation created that was edited elsewhere: the server refuses the whole undo (nothing changes).
    mealChanged: created.some(n => n.mealAvailable && n.mealChangedElsewhere),
  };
}
export function findEvent(day: SupplementDay, eventId: string): SupplementEvent | null {
  for (const supplement of day.supplements) {
    for (const event of [...supplement.occurrences.flatMap(o => o.events), ...supplement.additional]) if (event.id === eventId) return event;
  }
  return null;
}

// ----------------------------------------------------------------------------------------------------------- text

export const stateLabels: Record<DayOccurrence['state'], string> = {
  unregistered: 'Sin registrar', registered: 'Registrado', partial: 'Parcial', partial_remainder_skipped: 'Parcial · resto omitido', skipped: 'Hoy no',
};

export function occurrenceStatus(o: DayOccurrence): string {
  const unit = (q: number) => doseText(q, o.unit, o.customUnitLabel);
  switch (o.state) {
    case 'registered': return o.consumed === o.dose ? `Registrado · ${unit(o.consumed)}` : `Registrado · ${unit(o.consumed)} de ${unit(o.dose)}`;
    case 'partial': return `Parcial · ${unit(o.consumed)} de ${unit(o.dose)}`;
    case 'partial_remainder_skipped': return `Parcial · ${unit(o.consumed)} de ${unit(o.dose)}, resto omitido`;
    case 'skipped': return 'Hoy no';
    default: return o.conditional === 'pending_context' ? `${unit(o.dose)} · según tu día` : unit(o.dose);
  }
}

/** «a las 08:30» only for a time the user declared; the others say what they are. */
export function eventTimeText(event: SupplementEvent): string {
  return event.timeSource === 'declared' && event.declaredTime ? `a las ${event.declaredTime}` : event.timeSource === 'registered_at' ? 'hora de registro' : 'hora no registrada';
}

export function eventNutritionText(nutrition: EventNutrition | null): string | null {
  if (!nutrition) return null;
  if (!nutrition.mealAvailable) return 'Comida no disponible';
  if (nutrition.mode === 'linked') return 'Vinculado a una comida';
  const v = nutrition.values;
  return v ? `Comida creada · ${formatAmount(v.calories)} kcal` : 'Comida creada';
}

export function contextText(context: DayContext): string {
  const value = context.value === 'training' ? 'Día de entrenamiento' : context.value === 'rest' ? 'Día de descanso' : 'Sin definir';
  const source = context.source === 'session' ? 'por tu sesión' : context.source === 'manual' ? 'lo marcaste vos' : context.source === 'nutrition' ? 'marcado en Nutrición' : null;
  return source ? `${value} · ${source}` : value;
}
/**
 * The manual selector when it matters (a conditional schedule exists or one was set) and no real session decides the day. Priority is
 * session > manual > Nutrición's mark: a manual choice therefore beats a Nutrición mark, so the selector stays available over it.
 */
export function showContextSelector(day: SupplementDay): boolean {
  if (day.context.source === 'session') return false;
  // By the EFFECTIVE frequency of the schedule (training/rest), not by the eligibility outcome: when the day already matches the pauta the
  // server answers conditional: null, and the choice must still be possible (e.g. a Nutrición mark that makes every take eligible).
  const dependsOnDay = (s: DaySupplement) => s.version?.frequency === 'training' || s.version?.frequency === 'rest' || s.occurrences.some(o => o.conditional !== null);
  return day.context.manual !== null || day.supplements.some(dependsOnDay);
}
/** The manual choice (what the selector writes), apart from the effective value shown in the text. */
export const manualChoice = (day: SupplementDay): 'training' | 'rest' | 'none' => day.context.manual?.context ?? 'none';
export function contextChoices(day: SupplementDay): { value: SupplementContextValue | 'none'; label: string }[] {
  // «Sin definir» only removes the manual choice: with a Nutrición mark the day still resolves from it.
  return [{ value: 'none', label: day.context.source === 'nutrition' ? 'Como en Nutrición' : 'Sin definir' },
    { value: 'training', label: 'Entreno' }, { value: 'rest', label: 'Descanso' }];
}

export type SummaryView = {
  /** Fraction of the scheduled takes registered in full (null when nothing is scheduled: never 0/0). */
  fraction: number | null;
  headline: string;
  details: string[];
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/**
 * Complete, partial (open or with the remainder skipped), skipped as a whole and not registered stay apart: pending is not «total minus
 * taken», a partial take is neither zero nor complete, and «resolved» (complete + skipped + remainder skipped) is not «consumed».
 */
export function summaryView(summary: DaySummary): SummaryView {
  const { scheduled, registered, partialOpen, skipped, unregistered, resolved, pendingContext } = summary;
  const context = pendingContext > 0 ? [`${plural(pendingContext, 'toma según tu día', 'tomas según tu día')}`] : [];
  if (scheduled === null || registered === null || resolved === null || skipped === null || partialOpen === null || unregistered === null) {
    return { fraction: null, headline: 'Sin tomas programadas', details: context };
  }
  const remainderSkipped = Math.max(resolved - registered - skipped, 0);
  const withConsumption = partialOpen + remainderSkipped;
  const details = [
    ...(partialOpen > 0 ? [plural(partialOpen, 'parcial por completar', 'parciales por completar')] : []),
    ...(remainderSkipped > 0 ? [plural(remainderSkipped, 'parcial con el resto omitido', 'parciales con el resto omitido')] : []),
    ...(skipped > 0 ? [plural(skipped, 'omitida entera', 'omitidas enteras')] : []),
    ...(unregistered > 0 ? [plural(unregistered, 'sin registrar', 'sin registrar')] : partialOpen === 0 ? ['Sin pendientes'] : []),
    ...context,
  ];
  // With partial takes «registradas» would read as if they counted for nothing: the headline then counts the complete ones.
  const noun = withConsumption > 0 ? (scheduled === 1 ? 'toma completa' : 'tomas completas') : (scheduled === 1 ? 'toma registrada' : 'tomas registradas');
  return { fraction: registered / scheduled, headline: `${registered} de ${scheduled} ${noun}`, details };
}

/** The takes Nutrición's card can mark: due and still open (nothing registered, or a part of the dose), in the order of the day. */
export const isOpen = ({ occurrence: o }: DayRow) => o.eligible && (o.state === 'unregistered' || o.state === 'partial');
export const openTakes = (day: SupplementDay): DayRow[] => cardTakes(day, () => false);
/** Registered in full, by the server's reading: the only state a check stands for. An omitted or partial take is not one. */
export const isRegistered = ({ occurrence: o }: DayRow) => o.state === 'registered';
/** Those, plus the ones marked from the card that are still registered: they stay in their place with the check instead of moving the rest. */
export const cardTakes = (day: SupplementDay, marked: (row: DayRow) => boolean): DayRow[] => groupByMoment(dayRows(day)).flatMap(group => group.rows)
  .filter(row => isOpen(row) || (isRegistered(row) && marked(row)));

/** Nutrición's card in one line: «2 de 4 tomados · falta Zinc». Partial takes are still missing; an omitted one is said, never counted as taken. */
export function cardStatus(day: SupplementDay): string {
  const { scheduled, registered, skipped, pendingContext, resolved } = day.summary;
  const context = pendingContext > 0 ? [plural(pendingContext, 'toma según tu día', 'tomas según tu día')] : [];
  if (scheduled === null || registered === null) return ['Sin tomas programadas', ...context].join(' · ');
  const open = openTakes(day), remainderSkipped = Math.max((resolved ?? 0) - registered - (skipped ?? 0), 0);
  return [
    `${registered} de ${scheduled} ${scheduled === 1 ? 'tomado' : 'tomados'}`,
    ...(open.length === 1 ? [`falta ${open[0]!.supplement.name}`] : open.length > 1 ? [`faltan ${open.length}`] : []),
    ...(skipped ? [plural(skipped, 'omitido', 'omitidos')] : []),
    ...(remainderSkipped > 0 ? [plural(remainderSkipped, 'parcial', 'parciales')] : []),
    ...context,
  ].join(' · ');
}

// ----------------------------------------------------------------------------------------------------------- Inicio

export type HomeBlock =
  | { kind: 'hidden' }
  | { kind: 'unavailable' }
  | { kind: 'summary'; day: SupplementDay; view: SummaryView; stale: boolean };

/**
 * The compact block of Inicio. It exists once there is a supplement; with none (or only archived ones) it disappears unless
 * the day still has facts or a manual context. A failed read is never an empty day.
 */
export function homeBlock(entry: DayEntry | undefined): HomeBlock {
  if (!entry) return { kind: 'hidden' };
  const day = entry.day;
  if (!day) return entry.load === 'error' || entry.load === 'denied' ? { kind: 'unavailable' } : { kind: 'hidden' };
  const active = day.supplements.some(s => s.archivedAt === null);
  const facts = day.supplements.some(s => s.additional.length > 0 || s.occurrences.some(o => o.events.length > 0)) || day.context.manual !== null;
  // A retained reading that could not be refreshed is not the absence of supplements: an «empty» day that is stale says so.
  if (!active && !facts) return entry.load === 'error' || entry.load === 'denied' ? { kind: 'unavailable' } : { kind: 'hidden' };
  return { kind: 'summary', day, view: summaryView(day.summary), stale: entry.load !== 'ready' || entry.outdated };
}

/**
 * Nutrición's visibility for the chosen day. Inicio keeps its own rule (S1: hidden after the last archive); here a day that still has
 * takes from a schedule that was in force, or a valid option for an extra take, keeps the way into the (retroactive) register.
 */
export function nutritionBlock(entry: DayEntry | undefined): HomeBlock {
  const base = homeBlock(entry);
  const day = entry?.day;
  if (base.kind !== 'hidden' || !entry || !day) return base;
  if (day.supplements.some(s => s.occurrences.length > 0) || additionalOptions(day, day.date).length > 0) {
    return { kind: 'summary', day, view: summaryView(day.summary), stale: entry.load !== 'ready' || entry.outdated };
  }
  return base;
}

// --------------------------------------------------------------------------------------------------------- drafts

/** `HH:MM` as typed: empty = no declared time (null); anything else must be a real time (undefined = invalid). */
export function parseTimeInput(input: string): string | null | undefined {
  const t = input.trim();
  if (t === '') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (!m) return undefined;
  const h = Number(m[1]), min = Number(m[2]);
  return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${m[2]}` : undefined;
}
export { parseAmount };

/** The decimal text of a quantity as the form shows it (comma). */
export const amountInput = (value: number) => String(value).replace('.', ',');

/**
 * An estimate of the meal a `create` would write: the server's formula and rounding over the frozen snapshot of the version in force.
 * null when it cannot be computed or would not carry calories. It is shown as an estimate, never as the final figure.
 */
export function previewMealValues(food: SupplementFoodSnapshot, quantityPerUnit: number, quantity: number): MealValues | null {
  if (!(food.servingQuantity > 0) || !(quantity > 0) || !(quantityPerUnit > 0)) return null;
  const foodQuantity = quantity * quantityPerUnit;
  const factor = foodQuantity / food.servingQuantity;
  const macro = (value: number | null) => value === null ? null : Math.floor((value * factor + 2.220446049250313e-16) * 100 + 0.5) / 100;
  const calories = Math.floor(food.calories * factor + 0.5);
  if (calories <= 0) return null;
  // Only an estimate for the screen: the server scales with exact decimals, so a value on a rounding edge can differ by one unit. The meal
  // that is created carries the server's figures, shown as confirmed once it exists.
  return { foodQuantity: Math.round(foodQuantity * 1e6) / 1e6, foodUnit: food.servingUnit, calories, proteinG: macro(food.proteinG), carbsG: macro(food.carbsG), fatG: macro(food.fatG) };
}

export function mealValuesText(values: MealValues): string {
  const parts = [`${formatAmount(values.calories)} kcal`];
  if (values.proteinG !== null) parts.push(`${formatAmount(values.proteinG)} g prot.`);
  if (values.carbsG !== null) parts.push(`${formatAmount(values.carbsG)} g carbs`);
  if (values.fatG !== null) parts.push(`${formatAmount(values.fatG)} g grasas`);
  return parts.join(' · ');
}

/** The unit name shown next to a quantity input. */
export const unitLabelFor = (unit: SupplementUnit, custom: string | null, quantity: number) => doseText(quantity, unit, custom).replace(/^[\d.,]+\s*/, '');
