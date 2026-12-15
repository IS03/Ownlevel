import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/phase2/cordoba-date", () => ({ todayInCordoba: () => "2026-12-15" }));
vi.mock("./supabase", () => ({ authenticateMobileAccessToken: vi.fn(), authenticateMobileMutationAccessToken: vi.fn() }));
vi.mock("./supplements-server", () => ({ readSupplementHistory: vi.fn() }));
import { addIsoDays, buildSupplementHistory, type RawHistory } from "@/lib/supplements/history";
import type { RawSupplementEvent, RawVersion } from "@/lib/supplements/derive";
import { exploreAggregation, exploreOptions, parseExploreMeasure, parseProgressExplore } from "./progress-explore-contract";
import { parseInfluenceMeasure } from "./progress-influence-contract";
import { parseViewDefinition } from "./progress-views-contract";
import { buildMobileProgressExplore } from "./progress-explore";
import { resolveMobileProgressPeriod } from "./progress-server";
import { readSupplementHistory } from "./supplements-server";

const SID = "11111111-1111-4111-8111-111111111111", V1 = "22222222-2222-4222-8222-222222222221", V2 = "22222222-2222-4222-8222-222222222222";
const S1 = "33333333-3333-4333-8333-333333333331", S2 = "33333333-3333-4333-8333-333333333332";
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
  id: V1, effectiveFrom: "2026-10-01", effectiveTo: null, frequency: "daily", weekdays: null, unit: "capsule", customUnitLabel: null, equivalence: null,
  slots: [{ slotKey: S1, moment: "morning", localTime: null, dose: 1, position: 0 }], ...over,
});
const rawOf = (from: string, to: string, versions: RawVersion[], events: RawSupplementEvent[]): RawHistory => ({
  today: TODAY, from, to, through: to < TODAY ? to : TODAY,
  supplement: { id: SID, name: "Magnesio", iconKey: "capsule", sortOrder: 0, archivedAt: null, updatedAt: "2026-10-01T00:00:00Z" }, versions, events, contexts: [] });

const key = (stat: string) => `supplement.${SID}.${stat}`;
const { period } = resolveMobileProgressPeriod({ period: "custom", from: "2026-12-01", to: "2026-12-10" } as never, TODAY);
const range = { start: period.start, end: period.end, preset: period.preset } as never;
const ranges = [{ start: period.start, end: period.end }, { start: period.previousStart, end: period.previousEnd }];
const context = { userId: "owner", supabase: {} } as never;
const build = (stat: string, over: Record<string, unknown> = {}, comparing = true) =>
  buildMobileProgressExplore(context, { measure: parseExploreMeasure(key(stat))!, breakdown: null, days: null, series: false, ...over } as never, range, period, comparing, TODAY);

describe("medida de suplemento: identidad y contrato cerrado", () => {
  it("se identifica por ID y solo admite las cinco medidas acordadas", () => {
    for (const stat of ["quantity", "days", "takes", "constancy", "coverage"]) expect(parseExploreMeasure(key(stat))).toMatchObject({ kind: "supplement", supplementId: SID, stat });
    for (const bad of [`supplement.${SID}`, `supplement.${SID}.adherence`, "supplement.magnesio.days", `supplement.${SID}.days.extra`, `supplement.${SID.replace("1111-4111-8111-111111111111", "AAAA-4AAA-8AAA-AAAAAAAAAAAA")}.days`]) expect(parseExploreMeasure(bad)).toBeUndefined();
  });
  it("agregación: conteos y cantidad suman; constancia y cobertura son razones (nunca suma ni promedio de porcentajes)", () => {
    expect(exploreAggregation(parseExploreMeasure(key("days"))!)).toBe("sum");
    expect(exploreAggregation(parseExploreMeasure(key("quantity"))!)).toBe("sum");
    expect(exploreAggregation(parseExploreMeasure(key("constancy"))!)).toBe("ratio");
    expect(exploreAggregation(parseExploreMeasure(key("coverage"))!)).toBe("ratio");
    expect(exploreOptions(parseExploreMeasure(key("days"))!)).toEqual({ breakdowns: ["weekday"], days: ["training", "rest", "work", "off"] });
  });
  it("no entra en Qué influye ni en vistas guardadas (llegan con F1.3b); las medidas existentes no cambian", () => {
    expect(parseInfluenceMeasure(key("days"), "split")).toBeUndefined();
    expect(parseInfluenceMeasure(key("days"), "outcome")).toBeUndefined();
    expect(parseViewDefinition({ measure: key("days"), breakdown: null, days: null, series: false })).toBeUndefined();
    expect(parseViewDefinition({ measure: "training.sets", breakdown: null, days: null, series: false })).toBeDefined();
    expect(parseExploreMeasure("training.sets")).toMatchObject({ kind: "training" });
    expect(exploreAggregation(parseExploreMeasure("nutrition.kcal")!)).toBe("average");
  });
});

describe("Explorar de un suplemento: valores, cobertura, series y A/B", () => {
  // A = 1–10 dic: 6 completos + 1 parcial con resto omitido (dosis 2), 1 omitido; B = 21–30 nov: 3 completos.
  const doubled = version({ slots: [{ slotKey: S1, moment: "morning", localTime: null, dose: 2, position: 0 }] });
  const eventsA = [...["01", "02", "03", "04", "05", "06"].map(d => ev(`2026-12-${d}`, { quantity: 2 })), ev("2026-12-07", { quantity: 1 }),
    ev("2026-12-07", { kind: "skip_remainder", quantity: null }), ev("2026-12-08", { kind: "skip_slot", quantity: null })];
  const eventsB = ["21", "22", "23"].map(d => ev(`2026-11-${d}`, { quantity: 2 }));
  beforeEach(() => {
    vi.mocked(readSupplementHistory).mockReset();
    vi.mocked(readSupplementHistory).mockImplementation(async (_c, _id, r) => buildSupplementHistory(rawOf(r.start, r.end, [doubled], [...eventsA, ...eventsB].filter(e => e.date >= r.start && e.date <= r.end))));
  });
  it("lee un historial por rango (A y B), no una lectura por día", async () => {
    await build("days");
    expect(readSupplementHistory).toHaveBeenCalledTimes(2);
    expect(vi.mocked(readSupplementHistory).mock.calls.map(c => ({ start: c[2].start, end: c[2].end }))).toEqual(ranges);
  });
  it("constancia y cobertura se recomputan de numerador/denominador y la cobertura de resolución no se confunde con la de observación", async () => {
    const c = await build("constancy");
    expect(c.measure).toMatchObject({ unit: "%", aggregation: "ratio", valueType: "decimal", label: "Magnesio · Constancia registrada" });
    expect(c.current.value).toBeCloseTo(70, 6); // 7 días con consumo / 10 programados
    expect(c.current.supplement!.metrics.constancy).toEqual({ numerator: 7, denominator: 10, ratio: 0.7 });
    expect(c.current.coverage).toEqual({ days: 8, eligible: 10 }); // días: programados con algún hecho (no tomas)
    const cov = await build("coverage");
    expect(cov.current.value).toBeCloseTo(80, 6); // (6 completas + 1 resto omitido + 1 omitida) / 10 tomas
    expect(cov.current.supplement!.metrics.observation.ratio).toBeCloseTo(0.8, 6);
    expect(cov.current.supplement!.metrics.occurrences).toMatchObject({ eligible: 10, registered: 6, partialRemainderSkipped: 1, skipped: 1, unregistered: 2 });
  });
  it("A/B: cada período se recomputa; la referencia no promedia ni hereda; el detalle de comparación está solo en el actual", async () => {
    const e = await build("days");
    expect(e.current.value).toBe(7);
    expect(e.reference!.value).toBe(3);
    expect(e.reference!.supplement!.comparison).toBeNull();
    expect(e.current.supplement!.comparison).toMatchObject({ unitsCompatible: true, scheduleChanged: false, currentPartial: false, referencePartial: false, samples: { current: 8, reference: 3 } });
    expect(await build("days", {}, false).then(x => [x.reference, x.current.supplement!.comparison])).toEqual([null, null]);
  });
  it("cantidad: una sola unidad se suma exacta; ausencia ≠ cero en las series y en el día de la semana", async () => {
    const e = await build("quantity", { series: true });
    expect(e.measure).toMatchObject({ unit: "cápsulas", aggregation: "sum" });
    expect(e.current.value).toBe(13); // 6×2 + 1
    expect(e.current.series!.map(b => b.value)).toEqual([2, 2, 2, 2, 2, 2, 1, 0, null, null]); // omitida explícita = 0 conocido; sin registro = null
    const w = await build("quantity", { breakdown: "weekday" });
    expect(w.current.groups).toHaveLength(7);
    expect(w.current.groups.reduce((s, g) => s + (g.value ?? 0), 0)).toBe(13);
    expect(w.current.groups.some(g => g.value === null)).toBe(false); // 10 días cubren los 7 días de la semana
    expect(w.current.groups.every(g => g.coverage.days <= g.coverage.eligible)).toBe(true);
  });
  it("unidades que conviven en los períodos: no hay total combinado, quedan separadas con su propia serie", async () => {
    const mg = version({ id: V2, effectiveFrom: "2026-12-01", unit: "mg", slots: [{ slotKey: S2, moment: "morning", localTime: null, dose: 100, position: 0 }] });
    vi.mocked(readSupplementHistory).mockImplementation(async (_c, _id, r) => r.start === ranges[0].start
      ? buildSupplementHistory(rawOf(r.start, r.end, [mg], [ev("2026-12-02", { slotKey: S2, scheduleVersionId: V2, quantity: 100, unit: "mg" })]))
      : buildSupplementHistory(rawOf(r.start, r.end, [doubled], eventsB)));
    const e = await build("quantity", { series: true });
    expect(e.measure.unit).toBeNull();
    expect(e.current.value).toBeNull();
    expect(e.reference!.value).toBeNull();
    expect(e.current.series!.every(b => b.value === null)).toBe(true);
    expect(e.current.supplement!.units).toMatchObject([{ unit: "mg", label: "mg", quantity: 100 }]);
    expect(e.current.supplement!.units[0].series!.map(b => b.value)).toEqual([null, 100, null, null, null, null, null, null, null, null]);
    expect(e.reference!.supplement!.units[0]).toMatchObject({ unit: "capsule", quantity: 6 });
    expect(e.current.supplement!.comparison).toMatchObject({ unitsCompatible: false, scheduleChanged: true });
    expect(parseProgressExplore(e)).toEqual(e);
  });
  it("sin tomas elegibles ni hechos: todo es null, nunca 0 %", async () => {
    vi.mocked(readSupplementHistory).mockImplementation(async (_c, _id, r) => buildSupplementHistory(rawOf(r.start, r.end, [], [])));
    for (const stat of ["quantity", "days", "takes", "constancy", "coverage"]) {
      const e = await build(stat);
      expect([e.current.value, e.reference!.value]).toEqual([null, null]);
      expect(e.current.coverage).toEqual({ days: 0, eligible: 0 });
    }
  });
  it("un período futuro no inventa obligaciones", async () => {
    vi.mocked(readSupplementHistory).mockImplementation(async (_c, _id, r) => buildSupplementHistory({ ...rawOf(r.start, r.end, [version()], []), through: null }));
    const e = await build("constancy");
    expect(e.current.value).toBeNull();
    expect(e.current.supplement!.through).toBeNull();
  });
  it("la respuesta cumple el contrato estricto (con y sin series, desglose y A/B)", async () => {
    for (const stat of ["quantity", "days", "takes", "constancy", "coverage"]) {
      for (const over of [{}, { series: true }, { breakdown: "weekday" }]) {
        const e = await build(stat, over);
        expect(parseProgressExplore(JSON.parse(JSON.stringify(e)))).toEqual(e);
      }
    }
  });
  it("el parser rechaza un detalle alterado: otra identidad, razón inconsistente o clave ausente", async () => {
    const e = JSON.parse(JSON.stringify(await build("constancy")));
    const mutate = (fn: (x: any) => void) => { const copy = JSON.parse(JSON.stringify(e)); fn(copy); return parseProgressExplore(copy); }; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(mutate(x => { x.current.supplement.supplementId = "99999999-9999-4999-8999-999999999999"; })).toBeUndefined();
    expect(mutate(x => { x.current.supplement.metrics.constancy.ratio = 0.9; })).toBeUndefined();
    expect(mutate(x => { x.current.supplement.metrics.constancy.denominator = 9; })).toBeUndefined();
    expect(mutate(x => { delete x.current.supplement; })).toBeUndefined();
    expect(mutate(x => { x.current.supplement.comparison = null; })).toBeUndefined();
    expect(mutate(x => { x.measure.aggregation = "sum"; })).toBeUndefined();
    expect(mutate(x => { x.current.supplement.units.push({ unit: "g", customUnitLabel: null, label: "g", quantity: 1, days: 1, partialDays: 0, zeroDays: 0, series: null }); })).toBeUndefined();
  });
  it("una medida existente no recibe la clave supplement (compatibilidad de clientes actuales)", () => {
    const stub = { today: TODAY, period, measure: { key: "training.sets", label: "Series", unit: "series", valueType: "integer", aggregation: "sum", derived: false }, breakdown: null, days: null, series: false,
      current: { value: 3, change: null, coverage: { days: 1, eligible: 1 }, unassigned: 0, groups: [], series: null }, reference: null };
    expect(parseProgressExplore(stub)).toBeDefined();
    expect(parseProgressExplore({ ...stub, current: { ...stub.current, supplement: {} } })).toBeUndefined();
  });
  it("el helper de fechas sigue siendo civil", () => { expect(addIsoDays("2026-12-31", 1)).toBe("2027-01-01"); });
});
