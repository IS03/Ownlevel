// Mobile client of the Supplements API v1 (F1.2a). Contract: docs/mobile/supplements-api.md.
// Strict parsers: an answer that does not match is "unavailable", never an empty list. Identity comes from the bearer token.
import type { MobileApiClient } from './client';

export const SUPPLEMENT_UNITS = ['g', 'mg', 'mcg', 'ml', 'capsule', 'tablet', 'scoop', 'drop', 'serving', 'iu', 'custom'] as const;
export type SupplementUnit = (typeof SUPPLEMENT_UNITS)[number];
export const SUPPLEMENT_ICON_KEYS = ['pill', 'capsule', 'tablet', 'powder', 'drop', 'bottle', 'leaf', 'bolt', 'heart', 'sun', 'moon', 'sparkles', 'generic'] as const;
export type SupplementIconKey = (typeof SUPPLEMENT_ICON_KEYS)[number];
export const SUPPLEMENT_FREQUENCIES = ['daily', 'weekdays', 'training', 'rest', 'occasional'] as const;
export type SupplementFrequency = (typeof SUPPLEMENT_FREQUENCIES)[number];
export const SUPPLEMENT_MOMENTS = ['morning', 'midday', 'afternoon', 'dinner', 'night', 'pre_workout', 'post_workout', 'flexible'] as const;
export type SupplementMoment = (typeof SUPPLEMENT_MOMENTS)[number];
/** The units an equivalence can point to (mass, volume, IU). */
export const EQUIVALENCE_UNITS = ['g', 'mg', 'mcg', 'ml', 'iu'] as const;
export type EquivalenceUnit = (typeof EQUIVALENCE_UNITS)[number];

export type SupplementSlot = { slotKey: string; moment: SupplementMoment; localTime: string | null; dose: number; position: number };
/** Frozen food of a version: the server snapshot, never the live food. */
export type SupplementFoodSnapshot = {
  foodId: string; name: string; servingQuantity: number; servingUnit: string;
  calories: number; proteinG: number | null; carbsG: number | null; fatG: number | null; precision: string | null; version: string;
};
export type SupplementNutrition = { food: SupplementFoodSnapshot; quantityPerUnit: number };
export type SupplementVersion = {
  id: string; effectiveFrom: string; effectiveTo: string | null; frequency: SupplementFrequency; weekdays: number | null;
  unit: SupplementUnit; customUnitLabel: string | null; equivalence: { quantity: number; unit: EquivalenceUnit } | null;
  nutrition: SupplementNutrition | null; slots: SupplementSlot[];
};
export type Supplement = {
  id: string; name: string; iconKey: SupplementIconKey; sortOrder: number; archivedAt: string | null;
  createdAt: string; updatedAt: string; versions: SupplementVersion[];
};
export type SupplementCatalog = { today: string; orderRevision: string; supplements: Supplement[] };

/** What the user wants for a schedule. `nutrition`: undefined = omitted (the server decides), null = remove, keep = same food. */
export type SupplementScheduleInput = {
  frequency: SupplementFrequency; weekdays: number | null; unit: SupplementUnit; customUnitLabel: string | null;
  equivalence: { quantity: number; unit: EquivalenceUnit } | null;
  slots: { slotKey: string | null; moment: SupplementMoment; localTime: string | null; dose: number }[];
  nutrition?: null | { keep: true } | { foodId: string; foodVersion: string; quantityPerUnit: number };
};

export type SupplementIntent =
  | { operation: 'create'; idempotencyKey: string; name: string; iconKey: SupplementIconKey; effectiveFrom: string; schedule: SupplementScheduleInput }
  | { operation: 'edit'; idempotencyKey: string; supplementId: string; expectedUpdatedAt: string; name: string; iconKey: SupplementIconKey }
  | { operation: 'schedule'; idempotencyKey: string; supplementId: string; expectedUpdatedAt: string; effectiveFrom: string; schedule: SupplementScheduleInput }
  | { operation: 'archive' | 'restore'; idempotencyKey: string; supplementId: string; expectedUpdatedAt: string }
  | { operation: 'delete'; idempotencyKey: string; supplementId: string; expectedUpdatedAt: string; confirmation: string }
  | { operation: 'reorder'; idempotencyKey: string; order: string[]; expectedOrderRevision: string };
export type SupplementOperation = SupplementIntent['operation'];

export type SupplementReceipt =
  | { operation: 'create' | 'edit' | 'schedule' | 'archive' | 'restore'; supplement: Supplement }
  | { operation: 'delete'; supplementId: string }
  | { operation: 'reorder'; orderRevision: string };

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const text = (v: unknown): v is string => typeof v === 'string';
export const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => text(v) && (list as readonly string[]).includes(v);
export const stamp = (v: unknown): v is string => text(v) && !Number.isNaN(Date.parse(v));
export const nullable = <T>(v: unknown, ok: (x: unknown) => x is T): v is T | null => v === null || ok(v);
// A well-formed string can still be an impossible date (2026-99-99): Date#toISOString throws on it, so check the value first.
export const isDate = (v: unknown): v is string => {
  if (!text(v) || !DATE.test(v)) return false;
  const time = new Date(`${v}T00:00:00Z`).getTime();
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === v;
};
export const isUuid = (v: unknown): v is string => text(v) && UUID.test(v);
export const isTime = (v: unknown): v is string => text(v) && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

function parseFood(v: unknown): SupplementFoodSnapshot | undefined {
  if (!record(v) || !isUuid(v.foodId) || !text(v.name) || !num(v.servingQuantity) || v.servingQuantity <= 0 || !text(v.servingUnit)
    || !num(v.calories) || !nullable(v.proteinG, num) || !nullable(v.carbsG, num) || !nullable(v.fatG, num)
    || !nullable(v.precision, text) || !text(v.version)) return undefined;
  return { foodId: v.foodId, name: v.name, servingQuantity: v.servingQuantity, servingUnit: v.servingUnit, calories: v.calories,
    proteinG: v.proteinG, carbsG: v.carbsG, fatG: v.fatG, precision: v.precision, version: v.version };
}

function parseSlot(v: unknown): SupplementSlot | undefined {
  if (!record(v) || !isUuid(v.slotKey) || !oneOf(SUPPLEMENT_MOMENTS, v.moment) || !nullable(v.localTime, isTime) || !num(v.dose) || v.dose <= 0
    || !num(v.position) || !Number.isInteger(v.position)) return undefined;
  return { slotKey: v.slotKey, moment: v.moment, localTime: v.localTime, dose: v.dose, position: v.position };
}

export function parseVersion(v: unknown): SupplementVersion | undefined {
  if (!record(v) || !isUuid(v.id) || !isDate(v.effectiveFrom) || !nullable(v.effectiveTo, isDate) || !oneOf(SUPPLEMENT_FREQUENCIES, v.frequency)
    || !nullable(v.weekdays, num) || !oneOf(SUPPLEMENT_UNITS, v.unit) || !nullable(v.customUnitLabel, text) || !Array.isArray(v.slots)) return undefined;
  if ((v.frequency === 'weekdays') !== (v.weekdays !== null) || (v.unit === 'custom') !== (v.customUnitLabel !== null)) return undefined;
  let equivalence: SupplementVersion['equivalence'] = null;
  if (v.equivalence !== null) {
    const e = v.equivalence;
    if (!record(e) || !num(e.quantity) || e.quantity <= 0 || !oneOf(EQUIVALENCE_UNITS, e.unit)) return undefined;
    equivalence = { quantity: e.quantity, unit: e.unit };
  }
  // The F1.1b backend is active: `nutrition` is always present (null or an object). Reading an absent key as «no linked
  // food» could make a later schedule change drop a link that exists, so a version without it is not a valid answer.
  let nutrition: SupplementNutrition | null = null;
  if (!('nutrition' in v)) return undefined;
  if (v.nutrition !== null) {
    const n = v.nutrition, food = record(n) ? parseFood(n.food) : undefined;
    if (!record(n) || !food || !num(n.quantityPerUnit) || n.quantityPerUnit <= 0) return undefined;
    nutrition = { food, quantityPerUnit: n.quantityPerUnit };
  }
  const slots = v.slots.map(parseSlot);
  if (slots.some(slot => !slot)) return undefined;
  return { id: v.id, effectiveFrom: v.effectiveFrom, effectiveTo: v.effectiveTo, frequency: v.frequency, weekdays: v.weekdays, unit: v.unit,
    customUnitLabel: v.customUnitLabel, equivalence, nutrition, slots: slots as SupplementSlot[] };
}

export function parseSupplement(v: unknown): Supplement | undefined {
  if (!record(v) || !isUuid(v.id) || !text(v.name) || !oneOf(SUPPLEMENT_ICON_KEYS, v.iconKey) || !num(v.sortOrder) || !nullable(v.archivedAt, stamp)
    || !stamp(v.createdAt) || !stamp(v.updatedAt) || !Array.isArray(v.versions)) return undefined;
  const versions = v.versions.map(parseVersion);
  if (versions.some(version => !version)) return undefined;
  return { id: v.id, name: v.name, iconKey: v.iconKey, sortOrder: v.sortOrder, archivedAt: v.archivedAt, createdAt: v.createdAt, updatedAt: v.updatedAt,
    versions: versions as SupplementVersion[] };
}

export function parseSupplementCatalog(v: unknown): SupplementCatalog | undefined {
  if (!record(v) || !isDate(v.today) || !text(v.orderRevision) || !/^[0-9a-f]{64}$/.test(v.orderRevision) || !Array.isArray(v.supplements)) return undefined;
  const supplements = v.supplements.map(parseSupplement);
  if (supplements.some(s => !s) || new Set((supplements as Supplement[]).map(s => s.id)).size !== supplements.length) return undefined;
  return { today: v.today, orderRevision: v.orderRevision, supplements: supplements as Supplement[] };
}

/** The receipt must answer the operation that was sent (and the same supplement): another shape is not a confirmation. */
export function parseSupplementReceipt(v: unknown, intent: SupplementIntent): SupplementReceipt | undefined {
  if (!record(v)) return undefined;
  if (intent.operation === 'delete') {
    return v.status === 'deleted' && v.supplementId === intent.supplementId ? { operation: 'delete', supplementId: intent.supplementId } : undefined;
  }
  if (intent.operation === 'reorder') {
    return v.status === 'saved' && text(v.orderRevision) && /^[0-9a-f]{64}$/.test(v.orderRevision) ? { operation: 'reorder', orderRevision: v.orderRevision } : undefined;
  }
  const supplement = parseSupplement(v.supplement);
  if (!supplement || v.status !== (intent.operation === 'create' ? 'created' : 'saved')) return undefined;
  if (intent.operation !== 'create' && supplement.id !== intent.supplementId) return undefined;
  return { operation: intent.operation, supplement };
}

/** Strict parse of a persisted intent (durable storage is not trusted): the same shapes the server accepts. */
export function parseSupplementIntent(v: unknown): SupplementIntent | undefined {
  if (!record(v) || !text(v.idempotencyKey) || !/^[A-Za-z0-9._:-]{1,128}$/.test(v.idempotencyKey)) return undefined;
  const key = v.idempotencyKey;
  switch (v.operation) {
    case 'create': {
      const schedule = parseScheduleInput(v.schedule);
      return text(v.name) && oneOf(SUPPLEMENT_ICON_KEYS, v.iconKey) && isDate(v.effectiveFrom) && schedule
        ? { operation: 'create', idempotencyKey: key, name: v.name, iconKey: v.iconKey, effectiveFrom: v.effectiveFrom, schedule } : undefined;
    }
    case 'edit':
      return isUuid(v.supplementId) && stamp(v.expectedUpdatedAt) && text(v.name) && oneOf(SUPPLEMENT_ICON_KEYS, v.iconKey)
        ? { operation: 'edit', idempotencyKey: key, supplementId: v.supplementId, expectedUpdatedAt: v.expectedUpdatedAt, name: v.name, iconKey: v.iconKey } : undefined;
    case 'schedule': {
      const schedule = parseScheduleInput(v.schedule);
      return isUuid(v.supplementId) && stamp(v.expectedUpdatedAt) && isDate(v.effectiveFrom) && schedule
        ? { operation: 'schedule', idempotencyKey: key, supplementId: v.supplementId, expectedUpdatedAt: v.expectedUpdatedAt, effectiveFrom: v.effectiveFrom, schedule } : undefined;
    }
    case 'archive':
    case 'restore':
      return isUuid(v.supplementId) && stamp(v.expectedUpdatedAt)
        ? { operation: v.operation, idempotencyKey: key, supplementId: v.supplementId, expectedUpdatedAt: v.expectedUpdatedAt } : undefined;
    case 'delete':
      return isUuid(v.supplementId) && stamp(v.expectedUpdatedAt) && text(v.confirmation)
        ? { operation: 'delete', idempotencyKey: key, supplementId: v.supplementId, expectedUpdatedAt: v.expectedUpdatedAt, confirmation: v.confirmation } : undefined;
    case 'reorder':
      return Array.isArray(v.order) && v.order.length > 0 && v.order.every(isUuid) && text(v.expectedOrderRevision) && /^[0-9a-f]{64}$/.test(v.expectedOrderRevision)
        ? { operation: 'reorder', idempotencyKey: key, order: v.order as string[], expectedOrderRevision: v.expectedOrderRevision } : undefined;
    default: return undefined;
  }
}

function parseScheduleInput(v: unknown): SupplementScheduleInput | undefined {
  if (!record(v) || !oneOf(SUPPLEMENT_FREQUENCIES, v.frequency) || !nullable(v.weekdays, num) || !oneOf(SUPPLEMENT_UNITS, v.unit)
    || !nullable(v.customUnitLabel, text) || !Array.isArray(v.slots)) return undefined;
  let equivalence: SupplementScheduleInput['equivalence'] = null;
  if (v.equivalence !== null) {
    const e = v.equivalence;
    if (!record(e) || !num(e.quantity) || !oneOf(EQUIVALENCE_UNITS, e.unit)) return undefined;
    equivalence = { quantity: e.quantity, unit: e.unit };
  }
  const slots: SupplementScheduleInput['slots'] = [];
  for (const slot of v.slots) {
    if (!record(slot) || !nullable(slot.slotKey, isUuid) || !oneOf(SUPPLEMENT_MOMENTS, slot.moment) || !nullable(slot.localTime, isTime) || !num(slot.dose)) return undefined;
    slots.push({ slotKey: slot.slotKey, moment: slot.moment, localTime: slot.localTime, dose: slot.dose });
  }
  const base = { frequency: v.frequency, weekdays: v.weekdays, unit: v.unit, customUnitLabel: v.customUnitLabel, equivalence, slots };
  if (v.nutrition === undefined) return base;
  if (v.nutrition === null) return { ...base, nutrition: null };
  const n = v.nutrition;
  if (record(n) && Object.keys(n).length === 1 && n.keep === true) return { ...base, nutrition: { keep: true } };
  if (record(n) && isUuid(n.foodId) && text(n.foodVersion) && num(n.quantityPerUnit)) {
    return { ...base, nutrition: { foodId: n.foodId, foodVersion: n.foodVersion, quantityPerUnit: n.quantityPerUnit } };
  }
  return undefined;
}

export const SUPPLEMENTS_API_PATH = '/api/mobile/v1/supplements';

export function fetchSupplementCatalog(client: MobileApiClient, signal?: AbortSignal) {
  return client.read({ path: SUPPLEMENTS_API_PATH, signal, parse: parseSupplementCatalog });
}

/** The route and verb come from the operation; the body is the intent without the operation and the id the route carries. */
export function mutateSupplement(client: MobileApiClient, intent: SupplementIntent, signal?: AbortSignal) {
  const body: Record<string, unknown> = { ...intent };
  delete body.operation;
  let path: `/${string}` = SUPPLEMENTS_API_PATH;
  let method: 'POST' | 'PATCH' | 'DELETE' = 'POST';
  if (intent.operation === 'reorder') path = `${SUPPLEMENTS_API_PATH}/order`;
  else if (intent.operation !== 'create') {
    delete body.supplementId;
    const id = intent.supplementId;
    path = intent.operation === 'edit' || intent.operation === 'delete' ? `${SUPPLEMENTS_API_PATH}/${id}` : `${SUPPLEMENTS_API_PATH}/${id}/${intent.operation}`;
    method = intent.operation === 'edit' ? 'PATCH' : intent.operation === 'delete' ? 'DELETE' : 'POST';
  }
  return client.request({ method, path, body, signal, parse: v => parseSupplementReceipt(v, intent) });
}
