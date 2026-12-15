export type SupplementUnit =
  | 'g'
  | 'mg'
  | 'mcg'
  | 'ml'
  | 'capsule'
  | 'tablet'
  | 'scoop'
  | 'drop'
  | 'serving'
  | 'iu'
  | 'custom';
export type SupplementFrequency = 'daily' | 'weekdays' | 'training' | 'rest' | 'occasional';
export type SupplementMoment =
  | 'morning'
  | 'midday'
  | 'afternoon'
  | 'dinner'
  | 'night'
  | 'pre_workout'
  | 'post_workout'
  | 'flexible';
export type ContextValue = 'training' | 'rest' | null;
export type ContextSource = 'session' | 'manual' | 'nutrition' | null;

export type RawSupplementEvent = {
  id: string;
  supplementId: string;
  date: string;
  kind: 'consume' | 'skip_slot' | 'skip_remainder';
  slotKey: string | null;
  scheduleVersionId: string | null;
  quantity: number | null;
  unit: SupplementUnit;
  customUnitLabel: string | null;
  declaredTime: string | null;
  timeSource: 'declared' | 'unknown' | 'registered_at';
  context: { value: ContextValue; source: ContextSource };
  operationId: string;
  voidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** F1.1b: efecto nutricional. null = solo suplemento. Ausente en servidores F1.1a. */
  nutrition?: SupplementNutritionEffect | null;
};

/** Valores de la comida propia, escalados con el snapshot congelado del alimento (no se suman en Suplementos). */
export type SupplementMealValues = {
  foodQuantity: number;
  foodUnit: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

export type SupplementNutritionEffect = {
  mode: 'created' | 'linked';
  /** null si la comida fue eliminada definitivamente; nunca se recrea. */
  mealId: string | null;
  /** false = «comida no disponible» (borrada en Nutrición). */
  mealAvailable: boolean;
  /** Solo created: la comida propia fue editada en Nutrición; corregir o deshacer devuelve conflicto. */
  mealChangedElsewhere: boolean;
  values: SupplementMealValues | null;
};

export type SupplementNutritionConfig = {
  food: {
    foodId: string;
    name: string;
    servingQuantity: number;
    servingUnit: string;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    precision: string | null;
    version: string;
  };
  /** Cantidad del alimento (en servingUnit) por 1 unidad del suplemento. */
  quantityPerUnit: number;
};

export type RawSlot = {
  slotKey: string;
  moment: SupplementMoment;
  localTime: string | null;
  dose: number;
  position: number;
};

export type RawVersion = {
  id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  frequency: SupplementFrequency;
  weekdays: number | null;
  unit: SupplementUnit;
  customUnitLabel: string | null;
  equivalence: { quantity: number; unit: SupplementUnit } | null;
  /** F1.1b: vínculo nutricional de la versión. Ausente en servidores F1.1a. */
  nutrition?: SupplementNutritionConfig | null;
  slots: RawSlot[];
};

export type RawDaySupplement = {
  id: string;
  name: string;
  iconKey: string;
  sortOrder: number;
  archivedAt: string | null;
  updatedAt: string;
  scheduleRevision: string;
  version: RawVersion | null;
  slotRevisions: Record<string, string>;
  /** Active events only (not voided). */
  events: RawSupplementEvent[];
};

export type RawSupplementDay = {
  date: string;
  today: string;
  context: {
    value: ContextValue;
    source: ContextSource;
    manual: { context: 'training' | 'rest'; updatedAt: string } | null;
    revision: string;
  };
  supplements: RawDaySupplement[];
};

export type OccurrenceState =
  | 'unregistered'
  | 'registered'
  | 'partial'
  | 'partial_remainder_skipped'
  | 'skipped';

export type DerivedOccurrence = {
  slotKey: string;
  moment: SupplementMoment;
  localTime: string | null;
  dose: number;
  unit: SupplementUnit;
  customUnitLabel: string | null;
  position: number;
  eligible: boolean;
  conditional: null | 'pending_context' | 'not_applicable';
  state: OccurrenceState;
  consumed: number;
  remaining: number;
  skipEventId: string | null;
  events: RawSupplementEvent[];
  revision: string;
  countsAsAdditional: boolean;
};

export type DerivedSupplement = {
  id: string;
  name: string;
  iconKey: string;
  sortOrder: number;
  archivedAt: string | null;
  updatedAt: string;
  scheduleRevision: string;
  version: RawVersion | null;
  occurrences: DerivedOccurrence[];
  additional: RawSupplementEvent[];
  consumedByUnit: { unit: SupplementUnit; customUnitLabel: string | null; quantity: number }[];
};

export type DerivedSupplementDay = {
  date: string;
  today: string;
  context: RawSupplementDay['context'];
  supplements: DerivedSupplement[];
  summary: {
    scheduled: number | null;
    resolved: number | null;
    registered: number | null;
    partialOpen: number | null;
    skipped: number | null;
    unregistered: number | null;
    pendingContext: number;
  };
};

const SCALE = 10000;
const toScaled = (value: number): number => Math.round(value * SCALE);
const fromScaled = (scaled: number): number => scaled / SCALE;

function isoWeekday(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 0 ? 7 : dow;
}

export function isSlotEligible(
  version: RawVersion,
  date: string,
  context: ContextValue,
): { eligible: boolean; conditional: null | 'pending_context' | 'not_applicable' } {
  switch (version.frequency) {
    case 'daily':
      return { eligible: true, conditional: null };
    case 'weekdays': {
      const mask = version.weekdays ?? 0;
      const on = (mask & (1 << (isoWeekday(date) - 1))) !== 0;
      return { eligible: on, conditional: null };
    }
    case 'training':
    case 'rest': {
      if (context === null) return { eligible: false, conditional: 'pending_context' };
      return context === version.frequency
        ? { eligible: true, conditional: null }
        : { eligible: false, conditional: 'not_applicable' };
    }
    case 'occasional':
    default:
      return { eligible: false, conditional: null };
  }
}

function unitKey(unit: SupplementUnit, label: string | null): string {
  return `${unit}\u0000${label ?? ''}`;
}

function deriveSupplement(raw: RawDaySupplement, date: string, context: ContextValue): DerivedSupplement {
  const events = raw.events.filter((e) => e.voidedAt === null);
  const version = raw.version;
  const occurrences: DerivedOccurrence[] = [];

  if (version) {
    const { eligible, conditional } = isSlotEligible(version, date, context);
    const slots = [...version.slots].sort((a, b) => a.position - b.position);
    for (const slot of slots) {
      const slotEvents = events.filter((e) => e.slotKey === slot.slotKey);
      const consumeEvents = slotEvents.filter((e) => e.kind === 'consume');
      const consumedScaled = consumeEvents.reduce((acc, e) => acc + toScaled(e.quantity ?? 0), 0);
      const doseScaled = toScaled(slot.dose);
      const skipSlot = slotEvents.find((e) => e.kind === 'skip_slot') ?? null;
      const skipRemainder = slotEvents.some((e) => e.kind === 'skip_remainder');

      let state: OccurrenceState;
      if (skipSlot && consumedScaled === 0) state = 'skipped';
      else if (consumedScaled >= doseScaled) state = 'registered';
      else if (consumedScaled > 0 && skipRemainder) state = 'partial_remainder_skipped';
      else if (consumedScaled > 0) state = 'partial';
      else state = 'unregistered';

      occurrences.push({
        slotKey: slot.slotKey,
        moment: slot.moment,
        localTime: slot.localTime,
        dose: slot.dose,
        unit: version.unit,
        customUnitLabel: version.customUnitLabel,
        position: slot.position,
        eligible,
        conditional,
        state,
        consumed: fromScaled(consumedScaled),
        remaining: fromScaled(Math.max(doseScaled - consumedScaled, 0)),
        skipEventId: skipSlot ? skipSlot.id : null,
        events: slotEvents,
        revision: raw.slotRevisions[slot.slotKey] ?? '',
        countsAsAdditional: !eligible && consumeEvents.length > 0,
      });
    }
  }

  const totals = new Map<string, { unit: SupplementUnit; customUnitLabel: string | null; scaled: number }>();
  for (const e of events) {
    if (e.kind !== 'consume') continue;
    const key = unitKey(e.unit, e.customUnitLabel);
    const entry = totals.get(key) ?? { unit: e.unit, customUnitLabel: e.customUnitLabel, scaled: 0 };
    entry.scaled += toScaled(e.quantity ?? 0);
    totals.set(key, entry);
  }

  return {
    id: raw.id,
    name: raw.name,
    iconKey: raw.iconKey,
    sortOrder: raw.sortOrder,
    archivedAt: raw.archivedAt,
    updatedAt: raw.updatedAt,
    scheduleRevision: raw.scheduleRevision,
    version,
    occurrences,
    additional: events.filter((e) => e.slotKey === null),
    consumedByUnit: [...totals.values()].map((t) => ({
      unit: t.unit,
      customUnitLabel: t.customUnitLabel,
      quantity: fromScaled(t.scaled),
    })),
  };
}

export function deriveSupplementDay(raw: RawSupplementDay): DerivedSupplementDay {
  const supplements = raw.supplements.map((s) => deriveSupplement(s, raw.date, raw.context.value));

  let scheduled = 0;
  let registered = 0;
  let partialOpen = 0;
  let skipped = 0;
  let remainderSkipped = 0;
  let unregistered = 0;
  let pendingContext = 0;
  for (const s of supplements) {
    for (const o of s.occurrences) {
      if (o.conditional === 'pending_context') pendingContext += 1;
      if (!o.eligible) continue;
      scheduled += 1;
      if (o.state === 'registered') registered += 1;
      else if (o.state === 'partial') partialOpen += 1;
      else if (o.state === 'skipped') skipped += 1;
      else if (o.state === 'partial_remainder_skipped') remainderSkipped += 1;
      else unregistered += 1;
    }
  }

  const summary: DerivedSupplementDay['summary'] =
    scheduled === 0
      ? {
          scheduled: null,
          resolved: null,
          registered: null,
          partialOpen: null,
          skipped: null,
          unregistered: null,
          pendingContext,
        }
      : {
          scheduled,
          resolved: registered + skipped + remainderSkipped,
          registered,
          partialOpen,
          skipped,
          unregistered,
          pendingContext,
        };

  return { date: raw.date, today: raw.today, context: raw.context, supplements, summary };
}

export function pendingGroup(
  day: DerivedSupplementDay,
  moment: SupplementMoment,
): Array<{
  supplementId: string;
  slotKey: string;
  quantity: number;
  unit: SupplementUnit;
  customUnitLabel: string | null;
  revision: string;
}> {
  const out: ReturnType<typeof pendingGroup> = [];
  for (const s of day.supplements) {
    for (const o of s.occurrences) {
      if (!o.eligible || o.state !== 'unregistered' || o.moment !== moment) continue;
      out.push({
        supplementId: s.id,
        slotKey: o.slotKey,
        quantity: o.dose,
        unit: o.unit,
        customUnitLabel: o.customUnitLabel,
        revision: o.revision,
      });
    }
  }
  return out;
}
