// Mobile client of the Supplements API v1, daily log (F1.2b). Contract: docs/mobile/supplements-api.md.
// Same rules as the catalogue client: strict parsers (an answer that does not match is «unavailable», never an empty day),
// receipts validated against the operation that was sent, identity from the bearer token, no userId in any body.
import type { MobileApiClient } from './client';
import type { MobileApiRequestResult } from './results';
import {
  SUPPLEMENT_ICON_KEYS, SUPPLEMENT_MOMENTS, SUPPLEMENT_UNITS, SUPPLEMENTS_API_PATH, isDate, isTime, isUuid, nullable, num, oneOf, parseSupplementIntent,
  parseVersion, record, stamp, text, mutateSupplement,
  type SupplementIntent, type SupplementMoment, type SupplementReceipt, type SupplementUnit, type SupplementVersion,
} from './supplements';

const HASH = /^[0-9a-f]{64}$/;
const isHash = (v: unknown): v is string => text(v) && HASH.test(v);

export const SUPPLEMENT_CONTEXT_VALUES = ['training', 'rest'] as const;
export type SupplementContextValue = (typeof SUPPLEMENT_CONTEXT_VALUES)[number];
export const SUPPLEMENT_CONTEXT_SOURCES = ['session', 'manual', 'nutrition'] as const;
export type SupplementContextSource = (typeof SUPPLEMENT_CONTEXT_SOURCES)[number];
export type EventKind = 'consume' | 'skip_slot' | 'skip_remainder';
export type OccurrenceState = 'unregistered' | 'registered' | 'partial' | 'partial_remainder_skipped' | 'skipped';
const OCCURRENCE_STATES: readonly OccurrenceState[] = ['unregistered', 'registered', 'partial', 'partial_remainder_skipped', 'skipped'];
/** The values written to the meal, scaled from the frozen snapshot. A macro the food does not declare stays null (missing != zero). */
export type MealValues = { foodQuantity: number; foodUnit: string; calories: number; proteinG: number | null; carbsG: number | null; fatG: number | null };
/** `created` = Suplementos wrote a meal of its own; `linked` = the user picked one of theirs. Absent = supplement only. */
export type EventNutrition = { mode: 'created' | 'linked'; mealId: string | null; mealAvailable: boolean; mealChangedElsewhere: boolean; values: MealValues | null };
export type SupplementEvent = {
  id: string; supplementId: string; date: string; kind: EventKind; slotKey: string | null; scheduleVersionId: string | null;
  quantity: number | null; unit: SupplementUnit | null; customUnitLabel: string | null; declaredTime: string | null;
  timeSource: 'declared' | 'unknown' | 'registered_at'; context: { value: SupplementContextValue | null; source: SupplementContextSource | null };
  operationId: string; voidedAt: string | null; createdAt: string; updatedAt: string; nutrition: EventNutrition | null;
};
export type DayOccurrence = {
  slotKey: string; moment: SupplementMoment; localTime: string | null; dose: number; unit: SupplementUnit; customUnitLabel: string | null; position: number;
  eligible: boolean; conditional: null | 'pending_context' | 'not_applicable'; state: OccurrenceState; consumed: number; remaining: number;
  skipEventId: string | null; events: SupplementEvent[]; revision: string; countsAsAdditional: boolean;
};
export type DaySupplement = {
  id: string; name: string; iconKey: (typeof SUPPLEMENT_ICON_KEYS)[number]; sortOrder: number; archivedAt: string | null; updatedAt: string;
  scheduleRevision: string; version: SupplementVersion | null; occurrences: DayOccurrence[]; additional: SupplementEvent[];
  consumedByUnit: { unit: SupplementUnit; customUnitLabel: string | null; quantity: number }[];
};
export type DayContext = { value: SupplementContextValue | null; source: SupplementContextSource | null; manual: { context: SupplementContextValue; updatedAt: string } | null; revision: string };
/** Every counter is null when nothing is scheduled: never 0/0. */
export type DaySummary = {
  scheduled: number | null; resolved: number | null; registered: number | null; partialOpen: number | null; skipped: number | null; unregistered: number | null; pendingContext: number;
};
export type SupplementDay = { date: string; today: string; context: DayContext; supplements: DaySupplement[]; summary: DaySummary };

// ---------------------------------------------------------------------------------------------------------------- reads

function parseMealValues(v: unknown): MealValues | undefined {
  return record(v) && num(v.foodQuantity) && text(v.foodUnit) && num(v.calories) && nullable(v.proteinG, num) && nullable(v.carbsG, num) && nullable(v.fatG, num)
    ? { foodQuantity: v.foodQuantity, foodUnit: v.foodUnit, calories: v.calories, proteinG: v.proteinG, carbsG: v.carbsG, fatG: v.fatG } : undefined;
}

function parseEventNutrition(v: unknown): EventNutrition | null | undefined {
  if (v === null) return null;
  if (!record(v) || (v.mode !== 'created' && v.mode !== 'linked') || !nullable(v.mealId, isUuid) || typeof v.mealAvailable !== 'boolean'
    || typeof v.mealChangedElsewhere !== 'boolean') return undefined;
  const values = v.values === null ? null : parseMealValues(v.values);
  if (values === undefined || (v.mode === 'created') !== (values !== null)) return undefined;
  return { mode: v.mode, mealId: v.mealId, mealAvailable: v.mealAvailable, mealChangedElsewhere: v.mealChangedElsewhere, values };
}

export function parseSupplementEvent(v: unknown): SupplementEvent | undefined {
  if (!record(v) || !isUuid(v.id) || !isUuid(v.supplementId) || !isDate(v.date) || !oneOf(['consume', 'skip_slot', 'skip_remainder'] as const, v.kind)
    || !nullable(v.slotKey, isUuid) || !nullable(v.scheduleVersionId, isUuid) || !nullable(v.quantity, num) || !nullable(v.unit, (u): u is SupplementUnit => oneOf(SUPPLEMENT_UNITS, u))
    || !nullable(v.customUnitLabel, text) || !nullable(v.declaredTime, isTime) || !oneOf(['declared', 'unknown', 'registered_at'] as const, v.timeSource)
    || !record(v.context) || !nullable(v.context.value, (x): x is SupplementContextValue => oneOf(SUPPLEMENT_CONTEXT_VALUES, x))
    || !nullable(v.context.source, (x): x is SupplementContextSource => oneOf(SUPPLEMENT_CONTEXT_SOURCES, x))
    || !isUuid(v.operationId) || !nullable(v.voidedAt, stamp) || !stamp(v.createdAt) || !stamp(v.updatedAt) || !('nutrition' in v)) return undefined;
  // A consumption always carries a positive quantity; an omission never does.
  if (v.kind === 'consume' ? v.quantity === null || v.quantity <= 0 || v.unit === null : v.quantity !== null) return undefined;
  if ((v.kind === 'skip_slot' || v.kind === 'skip_remainder') && v.slotKey === null) return undefined;
  if ((v.declaredTime !== null) !== (v.timeSource === 'declared')) return undefined;
  const nutrition = parseEventNutrition(v.nutrition);
  if (nutrition === undefined || (nutrition !== null && v.kind !== 'consume')) return undefined;
  return { id: v.id, supplementId: v.supplementId, date: v.date, kind: v.kind, slotKey: v.slotKey, scheduleVersionId: v.scheduleVersionId, quantity: v.quantity,
    unit: v.unit, customUnitLabel: v.customUnitLabel, declaredTime: v.declaredTime, timeSource: v.timeSource,
    context: { value: v.context.value, source: v.context.source }, operationId: v.operationId, voidedAt: v.voidedAt, createdAt: v.createdAt, updatedAt: v.updatedAt, nutrition };
}

function parseEvents(v: unknown): SupplementEvent[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const events = v.map(parseSupplementEvent);
  return events.some(event => !event) ? undefined : events as SupplementEvent[];
}

function parseOccurrence(v: unknown): DayOccurrence | undefined {
  if (!record(v) || !isUuid(v.slotKey) || !oneOf(SUPPLEMENT_MOMENTS, v.moment) || !nullable(v.localTime, isTime) || !num(v.dose) || v.dose <= 0
    || !oneOf(SUPPLEMENT_UNITS, v.unit) || !nullable(v.customUnitLabel, text) || !num(v.position) || typeof v.eligible !== 'boolean'
    || !(v.conditional === null || v.conditional === 'pending_context' || v.conditional === 'not_applicable') || !oneOf(OCCURRENCE_STATES, v.state)
    || !num(v.consumed) || v.consumed < 0 || !num(v.remaining) || v.remaining < 0 || !nullable(v.skipEventId, isUuid) || !isHash(v.revision)
    || typeof v.countsAsAdditional !== 'boolean') return undefined;
  const events = parseEvents(v.events);
  if (!events) return undefined;
  return { slotKey: v.slotKey, moment: v.moment, localTime: v.localTime, dose: v.dose, unit: v.unit, customUnitLabel: v.customUnitLabel, position: v.position,
    eligible: v.eligible, conditional: v.conditional, state: v.state, consumed: v.consumed, remaining: v.remaining, skipEventId: v.skipEventId, events,
    revision: v.revision, countsAsAdditional: v.countsAsAdditional };
}

function parseDaySupplement(v: unknown): DaySupplement | undefined {
  if (!record(v) || !isUuid(v.id) || !text(v.name) || !oneOf(SUPPLEMENT_ICON_KEYS, v.iconKey) || !num(v.sortOrder) || !nullable(v.archivedAt, stamp) || !stamp(v.updatedAt)
    || !isHash(v.scheduleRevision) || !Array.isArray(v.occurrences) || !Array.isArray(v.consumedByUnit)) return undefined;
  const version = v.version === null ? null : parseVersion(v.version);
  const occurrences = v.occurrences.map(parseOccurrence), additional = parseEvents(v.additional);
  if (version === undefined || !additional || occurrences.some(o => !o)) return undefined;
  const consumed: DaySupplement['consumedByUnit'] = [];
  for (const row of v.consumedByUnit) {
    if (!record(row) || !oneOf(SUPPLEMENT_UNITS, row.unit) || !nullable(row.customUnitLabel, text) || !num(row.quantity)) return undefined;
    consumed.push({ unit: row.unit, customUnitLabel: row.customUnitLabel, quantity: row.quantity });
  }
  return { id: v.id, name: v.name, iconKey: v.iconKey, sortOrder: v.sortOrder, archivedAt: v.archivedAt, updatedAt: v.updatedAt, scheduleRevision: v.scheduleRevision,
    version, occurrences: occurrences as DayOccurrence[], additional, consumedByUnit: consumed };
}

export function parseDayContext(v: unknown): DayContext | undefined {
  if (!record(v) || !nullable(v.value, (x): x is SupplementContextValue => oneOf(SUPPLEMENT_CONTEXT_VALUES, x))
    || !nullable(v.source, (x): x is SupplementContextSource => oneOf(SUPPLEMENT_CONTEXT_SOURCES, x)) || !isHash(v.revision)) return undefined;
  // An unknown day has neither value nor source; a known one has both.
  if ((v.value === null) !== (v.source === null)) return undefined;
  let manual: DayContext['manual'] = null;
  if (v.manual !== null) {
    const m = v.manual;
    if (!record(m) || !oneOf(SUPPLEMENT_CONTEXT_VALUES, m.context) || !stamp(m.updatedAt)) return undefined;
    manual = { context: m.context, updatedAt: m.updatedAt };
  }
  return { value: v.value, source: v.source, manual, revision: v.revision };
}

function parseSummary(v: unknown): DaySummary | undefined {
  if (!record(v) || !num(v.pendingContext)) return undefined;
  const keys = ['scheduled', 'resolved', 'registered', 'partialOpen', 'skipped', 'unregistered'] as const;
  const values = keys.map(key => v[key]);
  const none = values.every(x => x === null), all = values.every(num);
  // Either nothing is scheduled (everything null: never 0/0) or every counter is known.
  if (!none && !all) return undefined;
  if (all && (v.scheduled as number) <= 0) return undefined;
  return { scheduled: v.scheduled as number | null, resolved: v.resolved as number | null, registered: v.registered as number | null, partialOpen: v.partialOpen as number | null,
    skipped: v.skipped as number | null, unregistered: v.unregistered as number | null, pendingContext: v.pendingContext };
}

/** `date` is the day that was asked for: an answer for another day is not this day. */
export function parseSupplementDay(v: unknown, date: string): SupplementDay | undefined {
  if (!record(v) || v.date !== date || !isDate(v.today) || !Array.isArray(v.supplements)) return undefined;
  const context = parseDayContext(v.context), summary = parseSummary(v.summary);
  const supplements = v.supplements.map(parseDaySupplement);
  if (!context || !summary || supplements.some(s => !s) || new Set((supplements as DaySupplement[]).map(s => s.id)).size !== supplements.length) return undefined;
  return { date, today: v.today, context, supplements: supplements as DaySupplement[], summary };
}

export const supplementDayPath = (date: string) => `${SUPPLEMENTS_API_PATH}/days/${date}` as const;

export function fetchSupplementDay(client: MobileApiClient, date: string, signal?: AbortSignal) {
  return client.read({ path: supplementDayPath(date), signal, parse: v => parseSupplementDay(v, date) });
}

// -------------------------------------------------------------------------------------------------------------- writes

export type DayNutritionChoice = { mode: 'none' } | { mode: 'create' } | { mode: 'link'; mealId: string };
export type DayItem = {
  supplementId: string; kind: EventKind; slotKey: string | null; quantity: number | null; unit: SupplementUnit | null; customUnitLabel: string | null;
  declaredTime: string | null; revision: string; nutrition?: DayNutritionChoice;
};
/**
 * The day (`date`) is part of every day intent and fixed when it is created: navigation or midnight never moves it. For
 * `correct`/`undo` it is local data (the route does not carry it): it scopes the re-read and is never sent.
 */
export type DayIntent =
  | { operation: 'register'; idempotencyKey: string; date: string; items: DayItem[] }
  | { operation: 'correct'; idempotencyKey: string; date: string; eventId: string; expectedUpdatedAt: string; quantity: number; declaredTime: string | null; target: CorrectTarget }
  | { operation: 'undo'; idempotencyKey: string; date: string; operationId: string; events: { id: string; updatedAt: string }[]; mealIds: string[] }
  | { operation: 'context'; idempotencyKey: string; date: string; context: SupplementContextValue | null; expectedUpdatedAt: string | null };
export type DayOperation = DayIntent['operation'];
/** What the event being corrected was when it was read (local only, never sent): the receipt must be that same event. */
export type CorrectTarget = { supplementId: string; slotKey: string | null; unit: SupplementUnit | null; customUnitLabel: string | null };
/** What the server returns for each event of an undone operation (not the full event). */
export type UndoneEvent = { id: string; updatedAt: string; voidedAt: string };
export type SupplementWriteIntent = SupplementIntent | DayIntent;
export type SupplementWriteOperation = SupplementWriteIntent['operation'];

export type DayReceipt =
  | { operation: 'register'; operationId: string; date: string; events: SupplementEvent[] }
  | { operation: 'correct'; event: SupplementEvent }
  | { operation: 'undo'; operationId: string; date: string; events: UndoneEvent[]; removedMealIds: string[] }
  | { operation: 'context'; date: string; context: DayContext };
export type SupplementWriteReceipt = SupplementReceipt | DayReceipt;

export const isDayIntent = (intent: SupplementWriteIntent): intent is DayIntent =>
  intent.operation === 'register' || intent.operation === 'correct' || intent.operation === 'undo' || intent.operation === 'context';

const itemKey = (i: { supplementId: string; kind: string; slotKey: string | null }) => `${i.supplementId}|${i.kind}|${i.slotKey ?? ''}`;

/** A receipt must answer exactly what was sent: same day, same operation, the events that were asked for, with what was asked. */
export function parseDayReceipt(v: unknown, intent: DayIntent): DayReceipt | undefined {
  if (!record(v)) return undefined;
  switch (intent.operation) {
    case 'register': {
      const events = parseEvents(v.events);
      if (v.status !== 'registered' || !isUuid(v.operationId) || v.date !== intent.date || !events || events.length !== intent.items.length) return undefined;
      const pending = new Map<string, DayItem[]>();
      for (const item of intent.items) pending.set(itemKey(item), [...(pending.get(itemKey(item)) ?? []), item]);
      const ids = new Set<string>();
      for (const event of events) {
        const candidates = pending.get(itemKey(event));
        const match = candidates?.shift();
        if (!match || ids.has(event.id) || event.date !== intent.date || event.operationId !== v.operationId || event.voidedAt !== null) return undefined;
        ids.add(event.id);
        if (event.kind === 'consume') {
          // The consumption that came back is the one that was sent: quantity, unit, label and declared time (no time = never «declared»).
          if (event.quantity !== match.quantity || event.unit !== match.unit || event.customUnitLabel !== match.customUnitLabel) return undefined;
          if (match.declaredTime === null ? event.timeSource === 'declared' : event.declaredTime !== match.declaredTime) return undefined;
        } else if (event.quantity !== null || event.declaredTime !== null) return undefined;
        // The mode asked for is the mode that came back: a meal is never claimed that was not requested, nor another one linked.
        const asked = match.nutrition?.mode ?? 'none';
        const got = event.nutrition?.mode === 'created' ? 'create' : event.nutrition?.mode === 'linked' ? 'link' : 'none';
        if (asked !== got) return undefined;
        if (match.nutrition?.mode === 'link' && event.nutrition?.mealId !== match.nutrition.mealId) return undefined;
        if (match.nutrition?.mode === 'create' && event.nutrition?.mealId == null) return undefined;
      }
      return { operation: 'register', operationId: v.operationId, date: intent.date, events };
    }
    case 'correct': {
      const event = parseSupplementEvent(v.event);
      const { target } = intent;
      return v.status === 'saved' && event && event.id === intent.eventId && event.date === intent.date && event.kind === 'consume' && event.voidedAt === null
        && event.quantity === intent.quantity && event.declaredTime === intent.declaredTime && event.supplementId === target.supplementId && event.slotKey === target.slotKey
        && event.unit === target.unit && event.customUnitLabel === target.customUnitLabel ? { operation: 'correct', event } : undefined;
    }
    case 'undo': {
      // The server answers an undo with {id, updatedAt, voidedAt} per event: the same ones that were asked for, each exactly once.
      if (v.status !== 'undone' || v.operationId !== intent.operationId || v.date !== intent.date || !Array.isArray(v.events) || !Array.isArray(v.removedMealIds)) return undefined;
      const events: UndoneEvent[] = [];
      for (const e of v.events) {
        if (!record(e) || !isUuid(e.id) || !stamp(e.updatedAt) || !stamp(e.voidedAt)) return undefined;
        events.push({ id: e.id, updatedAt: e.updatedAt, voidedAt: e.voidedAt });
      }
      const asked = new Set(intent.events.map(e => e.id)), got = new Set(events.map(e => e.id));
      if (events.length !== asked.size || got.size !== asked.size || !events.every(e => asked.has(e.id))) return undefined;
      // A removed meal is one this operation created: never another one, never twice.
      const removed = v.removedMealIds;
      if (!removed.every(isUuid) || new Set(removed).size !== removed.length || !removed.every(id => intent.mealIds.includes(id))) return undefined;
      return { operation: 'undo', operationId: intent.operationId, date: intent.date, events, removedMealIds: removed as string[] };
    }
    case 'context': {
      const context = parseDayContext(v.context);
      if (v.status !== 'saved' || v.date !== intent.date || !context) return undefined;
      if (intent.context === null ? context.manual !== null : context.manual?.context !== intent.context) return undefined;
      return { operation: 'context', date: intent.date, context };
    }
  }
}

function parseItem(v: unknown): DayItem | undefined {
  if (!record(v) || !isUuid(v.supplementId) || !oneOf(['consume', 'skip_slot', 'skip_remainder'] as const, v.kind) || !nullable(v.slotKey, isUuid) || !nullable(v.quantity, num)
    || !nullable(v.unit, (u): u is SupplementUnit => oneOf(SUPPLEMENT_UNITS, u)) || !nullable(v.customUnitLabel, text) || !nullable(v.declaredTime, isTime) || !isHash(v.revision)) return undefined;
  const base = { supplementId: v.supplementId, kind: v.kind, slotKey: v.slotKey, quantity: v.quantity, unit: v.unit, customUnitLabel: v.customUnitLabel, declaredTime: v.declaredTime, revision: v.revision };
  if (v.nutrition === undefined) return base;
  const n = v.nutrition;
  if (!record(n)) return undefined;
  if (n.mode === 'none' || n.mode === 'create') return Object.keys(n).length === 1 ? { ...base, nutrition: { mode: n.mode } } : undefined;
  return n.mode === 'link' && isUuid(n.mealId) && Object.keys(n).length === 2 ? { ...base, nutrition: { mode: 'link', mealId: n.mealId } } : undefined;
}

/** Strict parse of a persisted day intent (durable storage is not trusted): the same shapes the server accepts. */
export function parseDayIntent(v: unknown): DayIntent | undefined {
  if (!record(v) || !text(v.idempotencyKey) || !/^[A-Za-z0-9._:-]{1,128}$/.test(v.idempotencyKey) || !isDate(v.date)) return undefined;
  const key = v.idempotencyKey, date = v.date;
  switch (v.operation) {
    case 'register': {
      if (!Array.isArray(v.items) || v.items.length < 1 || v.items.length > 20) return undefined;
      const items = v.items.map(parseItem);
      return items.some(i => !i) ? undefined : { operation: 'register', idempotencyKey: key, date, items: items as DayItem[] };
    }
    case 'correct': {
      const t = v.target;
      if (!isUuid(v.eventId) || !stamp(v.expectedUpdatedAt) || !num(v.quantity) || !nullable(v.declaredTime, isTime) || !record(t) || !isUuid(t.supplementId) || !nullable(t.slotKey, isUuid)
        || !nullable(t.unit, (u): u is SupplementUnit => oneOf(SUPPLEMENT_UNITS, u)) || !nullable(t.customUnitLabel, text)) return undefined;
      return { operation: 'correct', idempotencyKey: key, date, eventId: v.eventId, expectedUpdatedAt: v.expectedUpdatedAt, quantity: v.quantity, declaredTime: v.declaredTime,
        target: { supplementId: t.supplementId, slotKey: t.slotKey, unit: t.unit, customUnitLabel: t.customUnitLabel } };
    }
    case 'undo': {
      if (!isUuid(v.operationId) || !Array.isArray(v.events) || v.events.length < 1 || v.events.length > 20 || !Array.isArray(v.mealIds) || !v.mealIds.every(isUuid)) return undefined;
      const events = v.events.map(e => record(e) && isUuid(e.id) && stamp(e.updatedAt) ? { id: e.id, updatedAt: e.updatedAt } : undefined);
      if (events.some(e => !e) || new Set(events.map(e => e!.id)).size !== events.length) return undefined;
      return { operation: 'undo', idempotencyKey: key, date, operationId: v.operationId, events: events as { id: string; updatedAt: string }[], mealIds: v.mealIds as string[] };
    }
    case 'context':
      return nullable(v.context, (x): x is SupplementContextValue => oneOf(SUPPLEMENT_CONTEXT_VALUES, x)) && nullable(v.expectedUpdatedAt, stamp)
        ? { operation: 'context', idempotencyKey: key, date, context: v.context, expectedUpdatedAt: v.expectedUpdatedAt } : undefined;
    default: return undefined;
  }
}

/** Either family of intent: catalogue or day. */
export function parseWriteIntent(v: unknown): SupplementWriteIntent | undefined {
  return parseSupplementIntent(v) ?? parseDayIntent(v);
}

export function mutateSupplementDay(client: MobileApiClient, intent: DayIntent, signal?: AbortSignal) {
  const parse = (v: unknown) => parseDayReceipt(v, intent);
  switch (intent.operation) {
    case 'register': {
      const items = intent.items.map(item => item.nutrition && item.nutrition.mode !== 'none' ? item : { ...item, nutrition: undefined });
      return client.request({ method: 'POST', path: `${supplementDayPath(intent.date)}/events`, body: { idempotencyKey: intent.idempotencyKey, items }, signal, parse });
    }
    case 'correct':
      return client.request({ method: 'PATCH', path: `${SUPPLEMENTS_API_PATH}/events/${intent.eventId}`, signal, parse,
        body: { idempotencyKey: intent.idempotencyKey, expectedUpdatedAt: intent.expectedUpdatedAt, quantity: intent.quantity, declaredTime: intent.declaredTime } });  // target: local only
    case 'undo':
      return client.request({ method: 'POST', path: `${SUPPLEMENTS_API_PATH}/operations/${intent.operationId}/undo`, signal, parse, body: { idempotencyKey: intent.idempotencyKey, events: intent.events } });
    case 'context':
      return client.request({ method: 'PUT', path: `${supplementDayPath(intent.date)}/context`, signal, parse,
        body: { idempotencyKey: intent.idempotencyKey, context: intent.context, expectedUpdatedAt: intent.expectedUpdatedAt } });
  }
}

/** One entry point for the controller: the route and verb come from the operation. */
export function writeSupplement(client: MobileApiClient, intent: SupplementWriteIntent, signal?: AbortSignal): Promise<MobileApiRequestResult<SupplementWriteReceipt>> {
  return isDayIntent(intent) ? mutateSupplementDay(client, intent, signal) : mutateSupplement(client, intent, signal);
}
