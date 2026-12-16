import { describe, expect, it } from "vitest";
import type { RawSupplementEvent, RawVersion } from "./derive";
import {
  aggregateSupplementDays, addIsoDays, buildSupplementHistory, compareSupplementPeriods, supplementStatValue, unitLabel, type RawHistory,
} from "./history";
import { parseSupplementHistory } from "./history-contract";

const SID = "11111111-1111-4111-8111-111111111111";
const V1 = "22222222-2222-4222-8222-222222222221", V2 = "22222222-2222-4222-8222-222222222222";
const S1 = "33333333-3333-4333-8333-333333333331", S2 = "33333333-3333-4333-8333-333333333332", S3 = "33333333-3333-4333-8333-333333333333";
const TODAY = "2026-12-15";

let seq = 0;
const ev = (date: string, over: Partial<RawSupplementEvent> = {}): RawSupplementEvent => {
  seq += 1;
  const n = String(seq).padStart(12, "0");
  return { id: `44444444-4444-4444-8444-${n}`, supplementId: SID, date, kind: "consume", slotKey: S1, scheduleVersionId: V1, quantity: 1, unit: "capsule", customUnitLabel: null,
    declaredTime: null, timeSource: "unknown", context: { value: null, source: null }, operationId: `55555555-5555-4555-8555-${n}`, voidedAt: null,
    createdAt: `${date}T10:00:00Z`, updatedAt: `${date}T10:00:00Z`, ...over };
};
const version = (over: Partial<RawVersion> = {}): RawVersion => ({
  id: V1, effectiveFrom: "2026-11-01", effectiveTo: null, frequency: "daily", weekdays: null, unit: "capsule", customUnitLabel: null, equivalence: null,
  slots: [{ slotKey: S1, moment: "morning", localTime: null, dose: 1, position: 0 }], ...over,
});
const raw = (from: string, to: string, over: Partial<RawHistory> = {}): RawHistory => ({
  today: TODAY, from, to, through: to < TODAY ? to : TODAY,
  supplement: { id: SID, name: "Magnesio", iconKey: "capsule", sortOrder: 0, archivedAt: null, updatedAt: "2026-11-01T00:00:00Z" },
  versions: [version()], events: [], contexts: [], ...over,
});
const dayOf = (history: ReturnType<typeof buildSupplementHistory>, date: string) => history.days.find(d => d.date === date)!;
const dates = (from: string, n: number) => Array.from({ length: n }, (_, i) => addIsoDays(from, i));

describe("30 días de una toma diaria (ejemplo de §7)", () => {
  // 26 con consumo (25 completos + 1 parcial con el resto omitido), 2 omitidos explícitos, 2 desconocidos.
  const all = dates("2026-11-01", 30);
  const events: RawSupplementEvent[] = [];
  all.forEach((d, i) => {
    if (i < 25) events.push(ev(d));
    else if (i === 25) events.push(ev(d, { quantity: 0.5 }), ev(d, { kind: "skip_remainder", quantity: null, unit: "capsule" }));
    else if (i < 28) events.push(ev(d, { kind: "skip_slot", quantity: null }));
  });
  const history = buildSupplementHistory(raw("2026-11-01", "2026-11-30", { events }));
  const m = history.metrics;
  it("separa días con consumo, constancia y cobertura con sus denominadores", () => {
    expect(m.scheduledDays).toBe(30);
    expect(m.consumptionDays).toBe(26);
    expect(m.constancy).toEqual({ numerator: 26, denominator: 30, ratio: 26 / 30 });
    expect(m.resolution).toEqual({ numerator: 28, denominator: 30, ratio: 28 / 30 });
    expect(m.observation).toEqual({ numerator: 28, denominator: 30, ratio: 28 / 30 });
    expect(m.occurrences).toEqual({ eligible: 30, registered: 25, partialOpen: 0, partialRemainderSkipped: 1, skipped: 2, unregistered: 2 });
  });
  it("los desconocidos no son «no tomados» y la cantidad es exacta: ausencia = sin celda, omisión explícita = cero conocido", () => {
    expect(m.units).toEqual([{ unit: "capsule", customUnitLabel: null, quantity: 25.5, days: 28, partialDays: 0, zeroDays: 2 }]);
    const unknown = dayOf(history, all[28]);
    expect(unknown.status).toBe("unknown");
    expect(unknown.amounts).toEqual([]);
    expect(dayOf(history, all[26]).amounts).toEqual([{ unit: "capsule", customUnitLabel: null, quantity: 0, state: "zero" }]);
    expect(dayOf(history, all[25])).toMatchObject({ status: "partial", amounts: [{ quantity: 0.5, state: "recorded" }] });
  });
  it("el contrato estricto acepta el resultado", () => { expect(parseSupplementHistory(history)).toEqual(history); });
  it("mide en valores de Explorar sin inventar cero", () => {
    expect(supplementStatValue(m, "constancy", null)).toBeCloseTo(86.6667, 3);
    expect(supplementStatValue(m, "coverage", null)).toBeCloseTo(93.3333, 3);
    expect(supplementStatValue(m, "days", null)).toBe(26);
    expect(supplementStatValue(m, "takes", null)).toBe(25);
    expect(supplementStatValue(m, "quantity", { unit: "capsule", customUnitLabel: null })).toBe(25.5);
  });
});

describe("varias tomas por día", () => {
  const twoSlots = version({ slots: [{ slotKey: S1, moment: "morning", localTime: null, dose: 2, position: 0 }, { slotKey: S2, moment: "night", localTime: null, dose: 1, position: 1 }] });
  it("una toma registrada no es cobertura total del día; el parcial abierto se muestra aparte", () => {
    const events = [ev("2026-12-10", { quantity: 2 }), ev("2026-12-11", { quantity: 1 }), ev("2026-12-12", { quantity: 2 }), ev("2026-12-12", { slotKey: S2 })];
    const h = buildSupplementHistory(raw("2026-12-10", "2026-12-12", { versions: [twoSlots], events }));
    expect(h.days.map(d => d.status)).toEqual(["partial", "partial", "complete"]);
    expect(h.days[0].amounts).toEqual([{ unit: "capsule", customUnitLabel: null, quantity: 2, state: "partial" }]);
    expect(h.days[2].amounts[0]).toMatchObject({ quantity: 3, state: "recorded" });
    const m = h.metrics;
    expect(m.occurrences).toEqual({ eligible: 6, registered: 3, partialOpen: 1, partialRemainderSkipped: 0, skipped: 0, unregistered: 2 });
    expect(m.scheduledDays).toBe(3);
    expect(m.constancy).toEqual({ numerator: 3, denominator: 3, ratio: 1 });
    expect(m.resolution).toEqual({ numerator: 3, denominator: 6, ratio: 0.5 });
    expect(m.observation).toEqual({ numerator: 4, denominator: 6, ratio: 4 / 6 });
    expect(m.dayCoverage).toEqual({ scheduled: 3, withFact: 3, fullyResolved: 1 });
  });
});

describe("cambios de pauta, unidades, archivo y restauración", () => {
  const first = version({ effectiveTo: "2026-12-05" });
  const second = version({ id: V2, effectiveFrom: "2026-12-05", frequency: "weekdays", weekdays: 0b0000101, unit: "mg", slots: [{ slotKey: S3, moment: "night", localTime: null, dose: 300, position: 0 }] });
  const events = [ev("2026-12-03"), ev("2026-12-07", { slotKey: S3, scheduleVersionId: V2, quantity: 300, unit: "mg" })];
  const h = buildSupplementHistory(raw("2026-12-01", "2026-12-08", { versions: [first, second], events }));
  it("cada fecha usa su propia versión: la pauta de la fecha, no la actual", () => {
    expect(dayOf(h, "2026-12-03").versionId).toBe(V1);
    expect(dayOf(h, "2026-12-07").versionId).toBe(V2);
    // 2026-12-07 es lunes (mask 0b101 = lunes y miércoles): elegible; 2026-12-06 domingo: sin tomas.
    expect(dayOf(h, "2026-12-07").occurrences.eligible).toBe(1);
    expect(dayOf(h, "2026-12-06").occurrences.eligible).toBe(0);
    expect(dayOf(h, "2026-12-06").status).toBe("none");
  });
  it("las unidades distintas nunca se suman ni se convierten", () => {
    expect(h.metrics.units.map(u => [u.unit, u.quantity])).toEqual([["capsule", 1], ["mg", 300]]);
    expect(supplementStatValue(h.metrics, "quantity", null)).toBeNull();
    expect(unitLabel({ unit: "mg", customUnitLabel: null })).toBe("mg");
  });
  it("archivo y restauración: el hueco no genera obligaciones y el consumo fuera de pauta suma como adicional", () => {
    const gap = buildSupplementHistory(raw("2026-12-01", "2026-12-10", {
      versions: [version({ effectiveTo: "2026-12-04" }), version({ id: V2, effectiveFrom: "2026-12-09", slots: [{ slotKey: S3, moment: "morning", localTime: null, dose: 1, position: 0 }] })],
      events: [ev("2026-12-06", { slotKey: null, scheduleVersionId: null })],
    }));
    expect(dayOf(gap, "2026-12-06")).toMatchObject({ versionId: null, status: "out_of_schedule", consumedOffSchedule: true });
    expect(gap.metrics.scheduledDays).toBe(5); // 01–03 (3 días: efectiva hasta el 04 exclusive) + 09–10
    expect(gap.metrics.consumptionDays).toBe(1);
    expect(gap.metrics.offScheduleDays).toBe(1);
  });
  it("fecha anterior a la primera pauta: nada se vuelve deuda", () => {
    const early = buildSupplementHistory(raw("2026-10-28", "2026-11-02", { events: [ev("2026-10-30", { slotKey: null, scheduleVersionId: null })] }));
    expect(early.days.slice(0, 4).every(d => d.occurrences.eligible === 0)).toBe(true);
    expect(early.metrics.scheduledDays).toBe(2);
    expect(early.metrics.consumptionDays).toBe(1);
    expect(early.metrics.constancy.numerator).toBe(0);
  });
});

describe("adicionales, contexto, omisiones y Deshacer", () => {
  it("un adicional suma cantidad y días con consumo, pero no entra en la constancia", () => {
    const h = buildSupplementHistory(raw("2026-12-10", "2026-12-10", { events: [ev("2026-12-10", { slotKey: null, scheduleVersionId: null, quantity: 3 })] }));
    expect(h.metrics).toMatchObject({ consumptionDays: 1, scheduledConsumptionDays: 0, offScheduleDays: 1, scheduledDays: 1 });
    expect(h.metrics.constancy).toEqual({ numerator: 0, denominator: 1, ratio: 0 });
    expect(h.metrics.units[0]).toMatchObject({ quantity: 3, partialDays: 1 });
  });
  it("un cambio de contexto saca la toma del denominador y el consumo queda como fuera de pauta", () => {
    const training = version({ frequency: "training" });
    const event = ev("2026-12-10", { context: { value: "training", source: "session" } });
    const withSession = buildSupplementHistory(raw("2026-12-10", "2026-12-11", { versions: [training], events: [event], contexts: [{ date: "2026-12-10", value: "training", source: "session" }] }));
    expect(withSession.metrics).toMatchObject({ scheduledDays: 1, scheduledConsumptionDays: 1 });
    expect(dayOf(withSession, "2026-12-10").context).toEqual({ value: "training", source: "session" });
    // Sesión descartada: contexto desconocido; el evento se conserva con su snapshot pero ya no es elegible.
    const discarded = buildSupplementHistory(raw("2026-12-10", "2026-12-11", { versions: [training], events: [event] }));
    expect(discarded.metrics).toMatchObject({ scheduledDays: 0, consumptionDays: 1, offScheduleDays: 1, scheduledConsumptionDays: 0, pendingContext: 2 });
    expect(discarded.metrics.constancy.ratio).toBeNull();
    expect(dayOf(discarded, "2026-12-11").status).toBe("conditional");
    // Descanso: una pauta de entrenamiento no es elegible.
    const rest = buildSupplementHistory(raw("2026-12-11", "2026-12-11", { versions: [training], contexts: [{ date: "2026-12-11", value: "rest", source: "manual" }] }));
    expect(rest.metrics.scheduledDays).toBe(0);
    expect(rest.days[0].status).toBe("none");
  });
  it("los eventos anulados (Deshacer) no cuentan: el día vuelve a desconocido", () => {
    const voided = ev("2026-12-10", { voidedAt: "2026-12-10T12:00:00Z" });
    const h = buildSupplementHistory(raw("2026-12-10", "2026-12-10", { events: [voided] }));
    expect(h.days[0]).toMatchObject({ status: "unknown", events: 0, amounts: [] });
    expect(h.metrics.consumptionDays).toBe(0);
    expect(supplementStatValue(h.metrics, "days", null)).toBeNull();
  });
  it("sin ningún hecho no hay conteos ni constancia (null), pero la cobertura 0 % es real", () => {
    const h = buildSupplementHistory(raw("2026-12-08", "2026-12-10"));
    expect(supplementStatValue(h.metrics, "days", null)).toBeNull();
    expect(supplementStatValue(h.metrics, "constancy", null)).toBeNull();
    expect(supplementStatValue(h.metrics, "coverage", null)).toBe(0);
    expect(supplementStatValue(h.metrics, "quantity", { unit: "capsule", customUnitLabel: null })).toBeNull();
  });
  it("solo omisiones explícitas: 0 días con consumo y cantidad 0 son valores conocidos", () => {
    const h = buildSupplementHistory(raw("2026-12-08", "2026-12-09", { events: [ev("2026-12-08", { kind: "skip_slot", quantity: null }), ev("2026-12-09", { kind: "skip_slot", quantity: null })] }));
    expect(supplementStatValue(h.metrics, "days", null)).toBe(0);
    expect(supplementStatValue(h.metrics, "quantity", { unit: "capsule", customUnitLabel: null })).toBe(0);
    expect(h.metrics.constancy).toEqual({ numerator: 0, denominator: 2, ratio: 0 });
  });
  it("sin tomas elegibles ninguna razón es null (nunca 0 % ni 0/0)", () => {
    const h = buildSupplementHistory(raw("2026-12-01", "2026-12-05", { versions: [] }));
    expect(h.metrics.resolution.ratio).toBeNull();
    expect(h.metrics.observation.ratio).toBeNull();
    expect(supplementStatValue(h.metrics, "coverage", null)).toBeNull();
  });
});

describe("fechas futuras, rangos y agregación", () => {
  it("los días que no llegaron no existen: ni obligaciones ni consumo", () => {
    const h = buildSupplementHistory(raw("2026-12-13", "2026-12-20"));
    expect(h.through).toBe(TODAY);
    expect(h.includesToday).toBe(true);
    expect(h.days.map(d => d.date)).toEqual(["2026-12-13", "2026-12-14", "2026-12-15"]);
    expect(h.metrics.daysRead).toBe(3);
    const future = buildSupplementHistory({ ...raw("2026-12-20", "2026-12-25"), through: null });
    expect(future.days).toEqual([]);
    expect(future.metrics.constancy.ratio).toBeNull();
    expect(parseSupplementHistory(future)).toEqual(future);
  });
  it("un rango de 366 días se resuelve sin lecturas por día", () => {
    const from = addIsoDays(TODAY, -365);
    const events = dates(from, 366).filter((_, i) => i % 3 !== 0).map(d => ev(d));
    const started = performance.now();
    const h = buildSupplementHistory(raw(from, TODAY, { versions: [version({ effectiveFrom: from })], events }));
    expect(h.days).toHaveLength(366);
    expect(h.metrics.consumptionDays).toBe(events.length);
    expect(performance.now() - started).toBeLessThan(2000);
  });
  it("bloques y A/B recomputan numerador y denominador: nunca el promedio de porcentajes", () => {
    const events = [ev("2026-12-01"), ev("2026-12-05"), ev("2026-12-06")];
    const h = buildSupplementHistory(raw("2026-12-01", "2026-12-10", { events }));
    const first = aggregateSupplementDays(h.days.slice(0, 1)), second = aggregateSupplementDays(h.days.slice(1));
    expect(first.constancy.ratio).toBe(1);
    expect(second.constancy).toEqual({ numerator: 2, denominator: 9, ratio: 2 / 9 });
    const pooled = aggregateSupplementDays(h.days);
    expect(pooled.constancy).toEqual({ numerator: 3, denominator: 10, ratio: 0.3 });
    expect(pooled.constancy.ratio).not.toBeCloseTo((1 + 2 / 9) / 2);
  });
  it("A/B: cantidades solo se comparan con la misma unidad; muestras, período parcial y cambio de pauta quedan visibles", () => {
    const mg = version({ id: V2, effectiveFrom: "2026-12-05", unit: "mg", slots: [{ slotKey: S3, moment: "morning", localTime: null, dose: 100, position: 0 }] });
    const a = buildSupplementHistory(raw("2026-12-05", "2026-12-20", { versions: [mg], events: [ev("2026-12-06", { slotKey: S3, scheduleVersionId: V2, quantity: 100, unit: "mg" })] }));
    const b = buildSupplementHistory(raw("2026-11-20", "2026-12-04", { versions: [version({ effectiveTo: "2026-12-05" })], events: [ev("2026-11-25")] }));
    const cmp = compareSupplementPeriods({ metrics: a.metrics, versions: a.versions, through: a.through, to: a.to }, { metrics: b.metrics, versions: b.versions, through: b.through, to: b.to });
    expect(cmp).toMatchObject({ unitsCompatible: false, scheduleChanged: true, currentPartial: true, referencePartial: false, samples: { current: 1, reference: 1 } });
    expect(cmp.commonUnits).toEqual([]);
    expect(cmp.onlyCurrent).toEqual([{ unit: "mg", customUnitLabel: null }]);
    const same = compareSupplementPeriods({ metrics: b.metrics, versions: b.versions, through: b.through, to: b.to }, { metrics: b.metrics, versions: b.versions, through: b.through, to: b.to });
    expect(same).toMatchObject({ unitsCompatible: true, scheduleChanged: false });
  });
  it("la unidad propia solo es compatible con la misma etiqueta", () => {
    const custom = (label: string) => buildSupplementHistory(raw("2026-12-01", "2026-12-01", {
      versions: [version({ unit: "custom", customUnitLabel: label })], events: [ev("2026-12-01", { unit: "custom", customUnitLabel: label })] }));
    const a = custom("medida"), b = custom("sobre");
    const both = aggregateSupplementDays([...a.days, ...b.days]);
    expect(both.units.map(u => u.customUnitLabel)).toEqual(["medida", "sobre"]);
    expect(unitLabel({ unit: "custom", customUnitLabel: "sobre" })).toBe("sobre");
  });
});

describe("parser: fechas inválidas", () => {
  it("rechaza fechas imposibles sin lanzar RangeError", () => {
    const valid = buildSupplementHistory({
      today: "2026-12-16", from: "2026-12-16", to: "2026-12-16", through: "2026-12-16",
      supplement: { id: "11111111-1111-4111-8111-111111111111", name: "Prueba", iconKey: "capsule", sortOrder: 0, archivedAt: null, updatedAt: "2026-12-16T00:00:00Z" },
      versions: [], events: [], contexts: [],
    });
    expect(parseSupplementHistory(valid)).toBeDefined();
    for (const bad of ["2026-13-01", "2026-12-99", "0000-00-00"]) {
      for (const key of ["today", "from", "to", "through"]) expect(parseSupplementHistory({ ...valid, [key]: bad }), `${key}=${bad}`).toBeUndefined();
      expect(parseSupplementHistory({ ...valid, days: [{ ...valid.days[0], date: bad }] }), `day=${bad}`).toBeUndefined();
    }
  });
});
