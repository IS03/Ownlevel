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

/** Only occurrences that are due, with no consumption and no decision: partial, skipped, conditional and out-of-schedule ones never join a group. */
export const isPendingEligible = (row: DayRow) => row.occurrence.eligible && row.occurrence.state === 'unregistered' && row.supplement.archivedAt === null;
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
/** An extra take outside the schedule: the revision is the supplement's `scheduleRevision`, the unit the one of the day's version. */
export function additionalItem(supplement: DaySupplement, quantity: number, declaredTime: string | null, nutrition?: DayItem['nutrition']): DayItem | null {
  const version = supplement.version;
  if (!version || supplement.archivedAt) return null;
  return { supplementId: supplement.id, kind: 'consume', slotKey: null, quantity, unit: version.unit, customUnitLabel: version.customUnitLabel, declaredTime,
    revision: supplement.scheduleRevision, ...(nutrition && nutrition.mode !== 'none' ? { nutrition } : {}) };
}
export function groupItems(rows: readonly DayRow[]): DayItem[] {
  return pendingOf(rows).slice(0, MAX_GROUP).map(row => consumeItem(row, row.occurrence.dose, null));
}

/** Every active event of an operation, each with its revision: Deshacer reverts the whole operation or nothing. */
export function operationEvents(day: SupplementDay, operationId: string): { id: string; updatedAt: string }[] {
  const seen = new Map<string, string>();
  for (const supplement of day.supplements) {
    for (const event of [...supplement.occurrences.flatMap(o => o.events), ...supplement.additional]) {
      if (event.operationId === operationId && event.voidedAt === null) seen.set(event.id, event.updatedAt);
    }
  }
  return [...seen].map(([id, updatedAt]) => ({ id, updatedAt }));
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
/** The manual selector only when it matters (a conditional schedule exists or one was set) and no real session/Nutrición mark decides the day. */
export function showContextSelector(day: SupplementDay): boolean {
  if (day.context.source === 'session' || day.context.source === 'nutrition') return false;
  return day.context.source === 'manual' || day.supplements.some(s => s.archivedAt === null && s.occurrences.some(o => o.conditional !== null));
}
export const contextChoices: { value: SupplementContextValue | null; label: string }[] = [
  { value: null, label: 'Sin definir' }, { value: 'training', label: 'Entreno' }, { value: 'rest', label: 'Descanso' },
];

export type SummaryView = {
  /** Fraction of the scheduled takes registered in full (null when nothing is scheduled: never 0/0). */
  fraction: number | null;
  headline: string;
  details: string[];
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Registered, partial, skipped and pending stay apart: pending is not «total minus taken». */
export function summaryView(summary: DaySummary): SummaryView {
  const { scheduled, registered, partialOpen, skipped, unregistered, resolved, pendingContext } = summary;
  const context = pendingContext > 0 ? [`${plural(pendingContext, 'toma según tu día', 'tomas según tu día')}`] : [];
  if (scheduled === null || registered === null || resolved === null || skipped === null || partialOpen === null || unregistered === null) {
    return { fraction: null, headline: 'Sin tomas programadas', details: context };
  }
  const remainderSkipped = Math.max(resolved - registered - skipped, 0);
  const details = [
    ...(partialOpen > 0 ? [plural(partialOpen, 'parcial', 'parciales')] : []),
    ...(skipped + remainderSkipped > 0 ? [plural(skipped + remainderSkipped, 'omitida', 'omitidas')] : []),
    ...(unregistered > 0 ? [plural(unregistered, 'pendiente', 'pendientes')] : ['Sin pendientes']),
    ...context,
  ];
  return { fraction: registered / scheduled, headline: `${registered} de ${scheduled} ${scheduled === 1 ? 'toma registrada' : 'tomas registradas'}`, details };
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
  if (!active && !facts) return { kind: 'hidden' };
  return { kind: 'summary', day, view: summaryView(day.summary), stale: entry.load !== 'ready' || entry.outdated };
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
 * The meal a `create` would write, with the server's scaling (same formula and rounding as a food by quantity in Nutrición) over the
 * frozen snapshot of the version in force. null when it cannot be computed or would not carry calories: no estimate is invented.
 */
export function previewMealValues(food: SupplementFoodSnapshot, quantityPerUnit: number, quantity: number): MealValues | null {
  if (!(food.servingQuantity > 0) || !(quantity > 0) || !(quantityPerUnit > 0)) return null;
  const foodQuantity = Math.round(quantity * quantityPerUnit * 10000) / 10000;
  const factor = foodQuantity / food.servingQuantity;
  const macro = (value: number | null) => value === null ? null : Math.floor((value * factor + 2.220446049250313e-16) * 100 + 0.5) / 100;
  const calories = Math.floor(food.calories * factor + 0.5);
  if (calories <= 0) return null;
  return { foodQuantity, foodUnit: food.servingUnit, calories, proteinG: macro(food.proteinG), carbsG: macro(food.carbsG), fatG: macro(food.fatG) };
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
