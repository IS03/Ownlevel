// Suplementos F1.3a (#787): historial y métricas por período. Función PURA sobre los hechos crudos de la RPC
// `mobile_read_supplement_history`; reutiliza `deriveSupplementDay` (la misma derivación que la lectura por día) para estados,
// elegibilidad y contexto. Definiciones y ejemplos: docs/product/specs/supplements.md §14.22.
import {
  deriveSupplementDay, type ContextSource, type ContextValue, type RawSupplementEvent, type RawVersion, type SupplementUnit,
} from "./derive";
import { SUPPLEMENT_STATS, SUPPLEMENT_STAT_LABELS, SUPPLEMENT_STAT_UNITS, type SupplementComparison, type SupplementStat } from "./history-contract";
import type {
  HistoryAmount, HistoryDay, HistoryDayStatus, HistoryUnit, HistoryUnitTotal, HistoryVersion, OccurrenceCounts, Ratio, SupplementHistory, SupplementMetrics,
} from "./history-contract";

export type RawHistory = {
  today: string;
  from: string;
  to: string;
  through: string | null;
  supplement: { id: string; name: string; iconKey: string; sortOrder: number; archivedAt: string | null; updatedAt: string };
  versions: RawVersion[];
  events: RawSupplementEvent[];
  contexts: { date: string; value: "training" | "rest" | null; source: "session" | "manual" | "nutrition" | null }[];
};

const SCALE = 10000;
const scaled = (v: number) => Math.round(v * SCALE);
export const addIsoDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
export const unitKey = (u: HistoryUnit) => `${u.unit}\u0000${u.customUnitLabel ?? ""}`;
export const ratioOf = (numerator: number, denominator: number): Ratio => ({ numerator, denominator, ratio: denominator > 0 ? numerator / denominator : null });

const UNIT_NAMES: Record<Exclude<SupplementUnit, "custom">, [string, string]> = {
  g: ["g", "g"], mg: ["mg", "mg"], mcg: ["µg", "µg"], ml: ["ml", "ml"], capsule: ["cápsula", "cápsulas"], tablet: ["comprimido", "comprimidos"],
  scoop: ["scoop", "scoops"], drop: ["gota", "gotas"], serving: ["porción", "porciones"], iu: ["UI", "UI"],
};
/** Etiqueta de la unidad para mostrar (plural; la unidad propia usa su nombre tal cual). */
export const unitLabel = (u: HistoryUnit) => (u.unit === "custom" ? u.customUnitLabel ?? "" : UNIT_NAMES[u.unit][1]);

const emptyCounts = (): OccurrenceCounts => ({ eligible: 0, registered: 0, partialOpen: 0, partialRemainderSkipped: 0, skipped: 0, unregistered: 0 });

/** Estado resumido de un día para el calendario: por símbolo y texto, nunca solo color. */
export function historyDayStatus(counts: OccurrenceCounts, pendingContext: number, offSchedule: boolean, events: number): HistoryDayStatus {
  if (counts.eligible === 0) return offSchedule ? "out_of_schedule" : pendingContext > 0 && events === 0 ? "conditional" : "none";
  if (counts.registered === counts.eligible) return "complete";
  if (counts.skipped === counts.eligible) return "skipped";
  if (counts.unregistered === counts.eligible && events === 0) return "unknown";
  return "partial";
}

function buildDay(raw: RawHistory, date: string): HistoryDay {
  const version = raw.versions.find(v => v.effectiveFrom <= date && (v.effectiveTo === null || v.effectiveTo > date)) ?? null;
  const ctx = raw.contexts.find(c => c.date === date);
  const context = { value: (ctx?.value ?? null) as ContextValue, source: (ctx?.source ?? null) as ContextSource };
  const events = raw.events.filter(e => e.date === date && e.voidedAt === null);
  const derived = deriveSupplementDay({
    date, today: raw.today, context: { ...context, manual: null, revision: "" },
    supplements: [{ ...raw.supplement, scheduleRevision: "", version, slotRevisions: {}, events }],
  }).supplements[0];

  const eligible = derived.occurrences.filter(o => o.eligible);
  const counts = emptyCounts();
  for (const o of eligible) {
    counts.eligible += 1;
    if (o.state === "registered") counts.registered += 1;
    else if (o.state === "partial") counts.partialOpen += 1;
    else if (o.state === "partial_remainder_skipped") counts.partialRemainderSkipped += 1;
    else if (o.state === "skipped") counts.skipped += 1;
    else counts.unregistered += 1;
  }
  const pendingContext = derived.occurrences.filter(o => o.conditional === "pending_context").length;
  const eligibleSlots = new Set(eligible.map(o => o.slotKey));
  const consumes = events.filter(e => e.kind === "consume" && (e.quantity ?? 0) > 0);
  const consumedOnSchedule = consumes.some(e => e.slotKey !== null && eligibleSlots.has(e.slotKey));
  const consumedOffSchedule = consumes.some(e => e.slotKey === null || !eligibleSlots.has(e.slotKey));
  const unresolved = counts.unregistered + counts.partialOpen > 0;

  const amounts: HistoryAmount[] = derived.consumedByUnit.filter(c => c.quantity > 0)
    .map(c => ({ unit: c.unit, customUnitLabel: c.customUnitLabel, quantity: c.quantity, state: unresolved ? "partial" as const : "recorded" as const }));
  // Cero conocido: solo para la unidad de la pauta de ese día y solo con resolución íntegra sin consumo (todas las tomas elegibles omitidas).
  if (version && counts.eligible > 0 && counts.skipped === counts.eligible) {
    const scheduled: HistoryUnit = { unit: version.unit, customUnitLabel: version.customUnitLabel };
    if (!amounts.some(a => unitKey(a) === unitKey(scheduled))) amounts.push({ ...scheduled, quantity: 0, state: "zero" });
  }
  amounts.sort((a, b) => unitKey(a).localeCompare(unitKey(b)));

  return {
    date, versionId: version?.id ?? null,
    status: historyDayStatus(counts, pendingContext, consumedOffSchedule, events.length),
    context: context.value && context.source ? { value: context.value, source: context.source } : null,
    occurrences: { ...counts, pendingContext },
    consumedOnSchedule, consumedOffSchedule, events: events.length, amounts,
  };
}

/** Métricas de un conjunto de días: SIEMPRE se recomputan desde numeradores y denominadores, nunca promediando porcentajes por día. */
export function aggregateSupplementDays(days: readonly HistoryDay[]): SupplementMetrics {
  const occ = emptyCounts();
  let pendingContext = 0, withFacts = 0, scheduled = 0, consumption = 0, scheduledConsumption = 0, offSchedule = 0, dayFact = 0, dayResolved = 0;
  const totals = new Map<string, HistoryUnit & { scaled: number; days: number; partialDays: number; zeroDays: number }>();
  for (const d of days) {
    for (const k of Object.keys(occ) as (keyof OccurrenceCounts)[]) occ[k] += d.occurrences[k];
    pendingContext += d.occurrences.pendingContext;
    if (d.events > 0) withFacts += 1;
    if (d.consumedOnSchedule || d.consumedOffSchedule) consumption += 1;
    if (d.consumedOffSchedule) offSchedule += 1;
    if (d.occurrences.eligible > 0) {
      scheduled += 1;
      if (d.consumedOnSchedule) scheduledConsumption += 1;
      if (d.occurrences.unregistered < d.occurrences.eligible) dayFact += 1;
      if (d.occurrences.unregistered + d.occurrences.partialOpen === 0) dayResolved += 1;
    }
    for (const a of d.amounts) {
      const entry = totals.get(unitKey(a)) ?? { unit: a.unit, customUnitLabel: a.customUnitLabel, scaled: 0, days: 0, partialDays: 0, zeroDays: 0 };
      entry.scaled += scaled(a.quantity); entry.days += 1;
      if (a.state === "partial") entry.partialDays += 1;
      if (a.state === "zero") entry.zeroDays += 1;
      totals.set(unitKey(a), entry);
    }
  }
  const units: HistoryUnitTotal[] = [...totals.values()].sort((a, b) => unitKey(a).localeCompare(unitKey(b)))
    .map(t => ({ unit: t.unit, customUnitLabel: t.customUnitLabel, quantity: t.scaled / SCALE, days: t.days, partialDays: t.partialDays, zeroDays: t.zeroDays }));
  return {
    daysRead: days.length, daysWithFacts: withFacts, scheduledDays: scheduled, consumptionDays: consumption, scheduledConsumptionDays: scheduledConsumption, offScheduleDays: offSchedule,
    constancy: ratioOf(scheduledConsumption, scheduled),
    resolution: ratioOf(occ.registered + occ.skipped + occ.partialRemainderSkipped, occ.eligible),
    observation: ratioOf(occ.eligible - occ.unregistered, occ.eligible),
    occurrences: occ, pendingContext,
    dayCoverage: { scheduled, withFact: dayFact, fullyResolved: dayResolved },
    units,
  };
}

const toVersion = (v: RawVersion): HistoryVersion => ({
  id: v.id, effectiveFrom: v.effectiveFrom, effectiveTo: v.effectiveTo, frequency: v.frequency, weekdays: v.weekdays, unit: v.unit, customUnitLabel: v.customUnitLabel,
  equivalence: v.equivalence, slots: [...v.slots].sort((a, b) => a.position - b.position).map(s => ({ slotKey: s.slotKey, moment: s.moment, localTime: s.localTime, dose: s.dose, position: s.position })),
});

/** Hechos crudos → historial: un día por fecha civil de `from` a `through`, derivado con la misma función pura que la lectura por día. */
export function buildSupplementHistory(raw: RawHistory): SupplementHistory {
  const days: HistoryDay[] = [];
  if (raw.through !== null) for (let d = raw.from; d <= raw.through; d = addIsoDays(d, 1)) days.push(buildDay(raw, d));
  return {
    today: raw.today, from: raw.from, to: raw.to, through: raw.through, includesToday: raw.through === raw.today,
    supplement: { id: raw.supplement.id, name: raw.supplement.name, iconKey: raw.supplement.iconKey, archivedAt: raw.supplement.archivedAt },
    versions: raw.versions.map(toVersion), days, metrics: aggregateSupplementDays(days),
  };
}

// ---------------------------------------------------------------------------------------------------- medidas de Explorar

/**
 * Valor de una medida sobre un conjunto de días ya agregado. `unit` fija la unidad de la cantidad: sin ella (varias unidades
 * conviviendo) la cantidad no tiene total combinado y es null. Sin ningún hecho registrado no hay conteos ni constancia (null, no 0).
 */
export function supplementStatValue(m: SupplementMetrics, stat: SupplementStat, unit: HistoryUnit | null): number | null {
  const facts = m.daysWithFacts > 0;
  switch (stat) {
    case "quantity": return unit ? m.units.find(u => unitKey(u) === unitKey(unit))?.quantity ?? null : null;
    case "days": return facts ? m.consumptionDays : null;
    case "takes": return facts ? m.occurrences.registered : null;
    case "constancy": return facts && m.constancy.ratio !== null ? m.constancy.ratio * 100 : null;
    case "coverage": return m.resolution.ratio !== null ? m.resolution.ratio * 100 : null;
  }
}

const scheduleSignature = (v: HistoryVersion) => JSON.stringify([v.frequency, v.weekdays, v.unit, v.customUnitLabel, v.slots.map(s => [s.moment, s.dose])]);
export function compareSupplementPeriods(
  current: { metrics: SupplementMetrics; versions: HistoryVersion[]; through: string | null; to: string },
  reference: { metrics: SupplementMetrics; versions: HistoryVersion[]; through: string | null; to: string },
): SupplementComparison {
  const keys = (m: SupplementMetrics) => new Map(m.units.map(u => [unitKey(u), { unit: u.unit, customUnitLabel: u.customUnitLabel }] as const));
  const a = keys(current.metrics), b = keys(reference.metrics);
  const common = [...a].filter(([k]) => b.has(k)).map(([, u]) => u);
  const onlyCurrent = [...a].filter(([k]) => !b.has(k)).map(([, u]) => u);
  const onlyReference = [...b].filter(([k]) => !a.has(k)).map(([, u]) => u);
  const signatures = new Set([...current.versions, ...reference.versions].map(scheduleSignature));
  return {
    unitsCompatible: onlyCurrent.length === 0 && onlyReference.length === 0 && common.length > 0,
    commonUnits: common, onlyCurrent, onlyReference,
    scheduleChanged: signatures.size > 1,
    currentPartial: current.through !== current.to, referencePartial: reference.through !== reference.to,
    samples: { current: current.metrics.daysWithFacts, reference: reference.metrics.daysWithFacts },
  };
}

export { SUPPLEMENT_STATS, SUPPLEMENT_STAT_LABELS, SUPPLEMENT_STAT_UNITS };
export type { SupplementComparison, SupplementStat };
