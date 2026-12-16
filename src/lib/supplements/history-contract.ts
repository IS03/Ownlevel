// Suplementos F1.3a (#787): contrato PURO del historial por período y de las métricas (sin imports de servidor; lo comparten la
// API Mobile y Expo). Definiciones: docs/product/specs/supplements.md §14.22. missing != zero: lo que no se registró es null o
// no aparece; un cero solo existe cuando el usuario lo declaró (omisión explícita) o hay un conteo real.
import type { SupplementFrequency, SupplementMoment, SupplementUnit } from "./derive";

export const HISTORY_MAX_DAYS = 366;
export const HISTORY_UNITS: readonly SupplementUnit[] = ["g", "mg", "mcg", "ml", "capsule", "tablet", "scoop", "drop", "serving", "iu", "custom"];
const FREQUENCIES: readonly SupplementFrequency[] = ["daily", "weekdays", "training", "rest", "occasional"];
const MOMENTS: readonly SupplementMoment[] = ["morning", "midday", "afternoon", "dinner", "night", "pre_workout", "post_workout", "flexible"];
export const HISTORY_DAY_STATUSES = ["none", "conditional", "unknown", "complete", "partial", "skipped", "out_of_schedule"] as const;
export type HistoryDayStatus = typeof HISTORY_DAY_STATUSES[number];
export const HISTORY_AMOUNT_STATES = ["recorded", "partial", "zero"] as const;
export type HistoryAmountState = typeof HISTORY_AMOUNT_STATES[number];

/** Unidad de medida compatible: misma unidad y, si es `custom`, la misma etiqueta. Nunca se convierte (g ≠ mg ≠ custom). */
export type HistoryUnit = { unit: SupplementUnit; customUnitLabel: string | null };
/**
 * Cantidad registrada de UNA unidad en UN día. `recorded` = suma de consumos confirmados con todas las tomas elegibles resueltas
 * (o sin tomas elegibles); `partial` = cantidad observada con tomas elegibles aún sin resolver (no es el total del día);
 * `zero` = cero conocido: todas las tomas elegibles del día se omitieron de forma explícita y no hubo consumo.
 * Un día sin celda para una unidad es AUSENCIA (null), nunca cero.
 */
export type HistoryAmount = HistoryUnit & { quantity: number; state: HistoryAmountState };
export type OccurrenceCounts = {
  /** Ocurrencias elegibles (denominador de tomas). */
  eligible: number;
  /** Tomas completas (consumo ≥ dosis). */
  registered: number;
  /** Parciales abiertas (consumo < dosis, sin decisión sobre el resto). */
  partialOpen: number;
  /** Parciales resueltas (consumo < dosis y resto omitido de forma explícita). */
  partialRemainderSkipped: number;
  /** Omisiones enteras explícitas (sin consumo). */
  skipped: number;
  /** Desconocidas: sin ningún hecho. No son «no tomadas». */
  unregistered: number;
};
export type HistoryDay = {
  date: string;
  /** Versión de pauta vigente ese día (la de la fecha, no la configuración actual); null = sin pauta. */
  versionId: string | null;
  status: HistoryDayStatus;
  context: { value: "training" | "rest"; source: "session" | "manual" | "nutrition" } | null;
  occurrences: OccurrenceCounts & { pendingContext: number };
  /** Consumo positivo de una ocurrencia elegible. */
  consumedOnSchedule: boolean;
  /** Consumo positivo fuera de pauta (adicional o de una toma no elegible por contexto). */
  consumedOffSchedule: boolean;
  /** Eventos vigentes (no anulados) del día. */
  events: number;
  amounts: HistoryAmount[];
};
/** Numerador y denominador siempre juntos; `ratio` null sin denominador (nunca 0 % ni 0/0). */
export type Ratio = { numerator: number; denominator: number; ratio: number | null };
export type HistoryUnitTotal = HistoryUnit & { quantity: number; days: number; partialDays: number; zeroDays: number };
export type SupplementMetrics = {
  /** Días calendario incluidos (hasta hoy). */
  daysRead: number;
  /** Días con al menos un evento vigente. */
  daysWithFacts: number;
  /** Días programados: ≥ 1 ocurrencia elegible. */
  scheduledDays: number;
  /** Fechas distintas con consumo positivo confirmado (incluye adicionales). */
  consumptionDays: number;
  /** Días programados con consumo positivo de una ocurrencia elegible. */
  scheduledConsumptionDays: number;
  /** Fechas con consumo fuera de pauta (pueden coincidir con días programados). */
  offScheduleDays: number;
  /** días programados con consumo / días programados. Evidencia registrada, no cumplimiento real. */
  constancy: Ratio;
  /** (completas + omitidas enteras + parciales con resto omitido) / elegibles. */
  resolution: Ratio;
  /** ocurrencias con algún hecho explícito / elegibles (incluye parciales abiertas). */
  observation: Ratio;
  occurrences: OccurrenceCounts;
  /** Tomas de contexto pendiente: fuera de todos los denominadores. */
  pendingContext: number;
  /** Cobertura por días (no intercambiable con la de ocurrencias). */
  dayCoverage: { scheduled: number; withFact: number; fullyResolved: number };
  units: HistoryUnitTotal[];
};
export type HistoryVersion = {
  id: string; effectiveFrom: string; effectiveTo: string | null; frequency: SupplementFrequency; weekdays: number | null;
  unit: SupplementUnit; customUnitLabel: string | null; equivalence: { quantity: number; unit: SupplementUnit } | null;
  slots: { slotKey: string; moment: SupplementMoment; localTime: string | null; dose: number; position: number }[];
};
export type SupplementHistory = {
  today: string;
  from: string;
  to: string;
  /** Último día leído = min(to, hoy); null si todo el rango es futuro. Los días futuros no existen. */
  through: string | null;
  includesToday: boolean;
  supplement: { id: string; name: string; iconKey: string; archivedAt: string | null };
  versions: HistoryVersion[];
  days: HistoryDay[];
  metrics: SupplementMetrics;
};

export const SUPPLEMENT_STATS = ["quantity", "days", "takes", "constancy", "coverage"] as const;
export type SupplementStat = typeof SUPPLEMENT_STATS[number];
export const SUPPLEMENT_STAT_LABELS: Record<SupplementStat, string> = {
  quantity: "Cantidad registrada", days: "Días con consumo", takes: "Tomas registradas", constancy: "Constancia registrada", coverage: "Cobertura de resolución",
};
export const SUPPLEMENT_STAT_UNITS: Record<SupplementStat, string | null> = { quantity: null, days: "días", takes: "tomas", constancy: "%", coverage: "%" };

/** Qué cambió entre dos períodos A/B de un mismo suplemento: nada se compara si las unidades no son compatibles. */
export type SupplementComparison = {
  unitsCompatible: boolean;
  commonUnits: HistoryUnit[];
  onlyCurrent: HistoryUnit[];
  onlyReference: HistoryUnit[];
  /** La pauta (frecuencia, unidad o tomas) no fue la misma en los dos períodos, o cambió dentro de alguno. */
  scheduleChanged: boolean;
  currentPartial: boolean;
  referencePartial: boolean;
  samples: { current: number; reference: number };
};
// ---- parser (estricto) ----
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const keys = (v: Record<string, unknown>, names: readonly string[]) => Object.keys(v).length === names.length && names.every(n => n in v);
const count = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const amount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const isDate = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);
const addDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export function parseHistoryUnit(v: Record<string, unknown>): HistoryUnit | undefined {
  if (!oneOf(HISTORY_UNITS, v.unit)) return;
  const label = v.customUnitLabel;
  if ((v.unit === "custom") !== (typeof label === "string" && label.length >= 1 && label.length <= 24)) return;
  if (v.unit !== "custom" && label !== null) return;
  return { unit: v.unit, customUnitLabel: label as string | null };
}
function parseRatio(v: unknown): Ratio | undefined {
  if (!record(v) || !keys(v, ["numerator", "denominator", "ratio"]) || !count(v.numerator) || !count(v.denominator) || v.numerator > v.denominator) return;
  if (v.denominator === 0 ? v.ratio !== null : typeof v.ratio !== "number" || Math.abs(v.ratio - v.numerator / v.denominator) > 1e-12) return;
  return { numerator: v.numerator, denominator: v.denominator, ratio: v.ratio as number | null };
}
const OCCURRENCE_KEYS = ["eligible", "registered", "partialOpen", "partialRemainderSkipped", "skipped", "unregistered"] as const;
function parseOccurrences(v: unknown, extra: readonly string[] = []): (OccurrenceCounts & { pendingContext?: number }) | undefined {
  if (!record(v) || !keys(v, [...OCCURRENCE_KEYS, ...extra]) || ![...OCCURRENCE_KEYS, ...extra].every(k => count(v[k]))) return;
  const sum = (v.registered as number) + (v.partialOpen as number) + (v.partialRemainderSkipped as number) + (v.skipped as number) + (v.unregistered as number);
  return sum === v.eligible ? v as OccurrenceCounts & { pendingContext?: number } : undefined;
}
function parseUnitTotal(v: unknown): HistoryUnitTotal | undefined {
  if (!record(v) || !keys(v, ["unit", "customUnitLabel", "quantity", "days", "partialDays", "zeroDays"])) return;
  const unit = parseHistoryUnit(v);
  if (!unit || !amount(v.quantity) || !count(v.days) || !count(v.partialDays) || !count(v.zeroDays) || v.partialDays + v.zeroDays > v.days) return;
  return { ...unit, quantity: v.quantity, days: v.days, partialDays: v.partialDays, zeroDays: v.zeroDays };
}
export function parseSupplementMetrics(v: unknown): SupplementMetrics | undefined {
  if (!record(v) || !keys(v, ["daysRead", "daysWithFacts", "scheduledDays", "consumptionDays", "scheduledConsumptionDays", "offScheduleDays", "constancy", "resolution",
    "observation", "occurrences", "pendingContext", "dayCoverage", "units"])) return;
  const constancy = parseRatio(v.constancy), resolution = parseRatio(v.resolution), observation = parseRatio(v.observation);
  const occurrences = parseOccurrences(v.occurrences);
  const cov = v.dayCoverage;
  if (!constancy || !resolution || !observation || !occurrences || !record(cov) || !keys(cov, ["scheduled", "withFact", "fullyResolved"])
    || !count(cov.scheduled) || !count(cov.withFact) || !count(cov.fullyResolved) || cov.withFact > cov.scheduled || cov.fullyResolved > cov.scheduled) return;
  if (!["daysRead", "daysWithFacts", "scheduledDays", "consumptionDays", "scheduledConsumptionDays", "offScheduleDays", "pendingContext"].every(k => count(v[k]))) return;
  if ((v.daysWithFacts as number) > (v.daysRead as number) || (v.scheduledDays as number) > (v.daysRead as number) || (v.consumptionDays as number) > (v.daysRead as number)
    || (v.scheduledConsumptionDays as number) > (v.scheduledDays as number) || (v.scheduledConsumptionDays as number) > (v.consumptionDays as number)
    || (v.offScheduleDays as number) > (v.consumptionDays as number)) return;
  // Los denominadores de días y tomas no se intercambian y deben coincidir con sus fuentes.
  if (constancy.denominator !== v.scheduledDays || constancy.numerator !== v.scheduledConsumptionDays || cov.scheduled !== v.scheduledDays
    || resolution.denominator !== occurrences.eligible || observation.denominator !== occurrences.eligible
    || resolution.numerator !== occurrences.registered + occurrences.skipped + occurrences.partialRemainderSkipped
    || observation.numerator !== occurrences.eligible - occurrences.unregistered) return;
  const units = Array.isArray(v.units) ? v.units.map(parseUnitTotal) : undefined;
  if (!units || units.some(u => !u) || new Set(units.map(u => `${u!.unit}\u0000${u!.customUnitLabel ?? ""}`)).size !== units.length) return;
  return {
    daysRead: v.daysRead as number, daysWithFacts: v.daysWithFacts as number, scheduledDays: v.scheduledDays as number, consumptionDays: v.consumptionDays as number,
    scheduledConsumptionDays: v.scheduledConsumptionDays as number, offScheduleDays: v.offScheduleDays as number, constancy, resolution, observation,
    occurrences, pendingContext: v.pendingContext as number,
    dayCoverage: { scheduled: cov.scheduled, withFact: cov.withFact, fullyResolved: cov.fullyResolved }, units: units as HistoryUnitTotal[],
  };
}
function parseVersion(v: unknown): HistoryVersion | undefined {
  if (!record(v) || !keys(v, ["id", "effectiveFrom", "effectiveTo", "frequency", "weekdays", "unit", "customUnitLabel", "equivalence", "slots"])
    || typeof v.id !== "string" || !UUID.test(v.id) || !isDate(v.effectiveFrom) || !(v.effectiveTo === null || (isDate(v.effectiveTo) && v.effectiveTo > v.effectiveFrom))
    || !oneOf(FREQUENCIES, v.frequency) || !(v.weekdays === null || count(v.weekdays)) || !parseHistoryUnit(v) || !Array.isArray(v.slots)) return;
  const eq = v.equivalence;
  if (!(eq === null || (record(eq) && keys(eq, ["quantity", "unit"]) && amount(eq.quantity) && oneOf(HISTORY_UNITS, eq.unit)))) return;
  const slots = v.slots.map(s => record(s) && keys(s, ["slotKey", "moment", "localTime", "dose", "position"]) && typeof s.slotKey === "string" && UUID.test(s.slotKey)
    && oneOf(MOMENTS, s.moment) && (s.localTime === null || typeof s.localTime === "string") && amount(s.dose) && count(s.position) ? s : undefined);
  if (slots.some(s => !s)) return;
  return v as unknown as HistoryVersion;
}
function parseDay(v: unknown): HistoryDay | undefined {
  if (!record(v) || !keys(v, ["date", "versionId", "status", "context", "occurrences", "consumedOnSchedule", "consumedOffSchedule", "events", "amounts"]) || !isDate(v.date)
    || !(v.versionId === null || (typeof v.versionId === "string" && UUID.test(v.versionId))) || !oneOf(HISTORY_DAY_STATUSES, v.status)
    || typeof v.consumedOnSchedule !== "boolean" || typeof v.consumedOffSchedule !== "boolean" || !count(v.events) || !Array.isArray(v.amounts)) return;
  const ctx = v.context;
  if (!(ctx === null || (record(ctx) && keys(ctx, ["value", "source"]) && oneOf(["training", "rest"] as const, ctx.value) && oneOf(["session", "manual", "nutrition"] as const, ctx.source)))) return;
  const occ = parseOccurrences(v.occurrences, ["pendingContext"]);
  if (!occ) return;
  const amounts = v.amounts.map(a => {
    if (!record(a) || !keys(a, ["unit", "customUnitLabel", "quantity", "state"]) || !parseHistoryUnit(a) || !amount(a.quantity) || !oneOf(HISTORY_AMOUNT_STATES, a.state)) return;
    return (a.state === "zero") === (a.quantity === 0) ? a : undefined;
  });
  if (amounts.some(a => !a) || new Set(amounts.map(a => `${a!.unit}\u0000${a!.customUnitLabel ?? ""}`)).size !== amounts.length) return;
  return v as unknown as HistoryDay;
}
export function parseSupplementHistory(v: unknown): SupplementHistory | undefined {
  if (!record(v) || !keys(v, ["today", "from", "to", "through", "includesToday", "supplement", "versions", "days", "metrics"]) || !isDate(v.today) || !isDate(v.from) || !isDate(v.to)
    || v.from > v.to || typeof v.includesToday !== "boolean" || !(v.through === null || isDate(v.through))) return;
  const s = v.supplement;
  if (!record(s) || !keys(s, ["id", "name", "iconKey", "archivedAt"]) || typeof s.id !== "string" || !UUID.test(s.id) || typeof s.name !== "string" || typeof s.iconKey !== "string"
    || !(s.archivedAt === null || typeof s.archivedAt === "string")) return;
  const versions = Array.isArray(v.versions) ? v.versions.map(parseVersion) : undefined;
  const days = Array.isArray(v.days) ? v.days.map(parseDay) : undefined;
  const metrics = parseSupplementMetrics(v.metrics);
  if (!versions || versions.some(x => !x) || !days || days.some(x => !x) || !metrics) return;
  // Días contiguos de `from` a `through`, ninguno futuro; `through` null = sin días.
  const through = v.through as string | null;
  if (through === null ? days.length !== 0 || v.from <= v.today : through !== (v.to < v.today ? v.to : v.today) || v.from > through) return;
  if (through !== null) {
    let expected = v.from;
    for (const d of days as HistoryDay[]) { if (d.date !== expected) return; expected = addDay(expected); }
    if (expected !== addDay(through) || days.length > HISTORY_MAX_DAYS) return;
  }
  if (v.includesToday !== (through === v.today) || metrics.daysRead !== days.length) return;
  return { today: v.today, from: v.from, to: v.to, through, includesToday: v.includesToday, supplement: { id: s.id, name: s.name, iconKey: s.iconKey, archivedAt: s.archivedAt as string | null },
    versions: versions as HistoryVersion[], days: days as HistoryDay[], metrics };
}
