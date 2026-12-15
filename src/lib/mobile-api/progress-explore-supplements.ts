// Explorar · medidas de suplemento (F1.3a #787). Pura: recibe el historial de cada rango y arma el resultado del motor actual
// (`ExploreResult`) sin agregar porcentajes: cada valor, serie, grupo y bloque se RECOMPUTA desde numeradores y denominadores.
import {
  aggregateSupplementDays, compareSupplementPeriods, supplementStatValue, unitKey, unitLabel,
} from "@/lib/supplements/history";
import {
  SUPPLEMENT_STAT_LABELS, SUPPLEMENT_STAT_UNITS, type HistoryDay, type HistoryUnit, type SupplementHistory, type SupplementStat,
} from "@/lib/supplements/history-contract";
import { bucketProgressRange, progressBucketForDays, progressRangeDays } from "@/lib/progress/analytics";
import type { ExploreBucket, ExploreGroup, ExploreResult, SupplementExploreDetail } from "./progress-explore-contract";

type Range = { start: string; end: string };
export type SupplementExploreInput = { stat: SupplementStat; breakdown: "weekday" | null; series: boolean };

const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const weekdayOf = (d: string) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
const inBucket = (b: Range, d: string) => d >= b.start && d <= b.end;

export function supplementExploreResults(
  histories: SupplementHistory[], ranges: Range[], allowed: string[][], input: SupplementExploreInput,
): { label: string; unit: string | null; results: ExploreResult[] } {
  const filtered = histories.map((h, i) => { const ok = new Set(allowed[i]); return h.days.filter(d => ok.has(d.date)); });
  const metrics = filtered.map(days => aggregateSupplementDays(days));
  // Una sola unidad en TODOS los períodos: su cantidad se compara y se traza. Con varias no existe un total combinado.
  const union = new Map<string, HistoryUnit>();
  for (const m of metrics) for (const u of m.units) union.set(unitKey(u), { unit: u.unit, customUnitLabel: u.customUnitLabel });
  const single = union.size === 1 ? [...union.values()][0] : null;
  const value = (days: readonly HistoryDay[]) => supplementStatValue(aggregateSupplementDays(days), input.stat, single);
  const name = histories[0].supplement.name;

  const results = histories.map((h, i): ExploreResult => {
    const range = ranges[i], days = filtered[i], m = metrics[i];
    const buckets = bucketProgressRange(range, progressBucketForDays(progressRangeDays(range)));
    const bucketSeries = (pick: (inside: HistoryDay[]) => number | null): ExploreBucket[] =>
      buckets.map(b => { const inside = days.filter(d => inBucket(b, d.date)); return { ...b, value: inside.length ? pick(inside) : null }; });
    const groups: ExploreGroup[] = input.breakdown === "weekday" ? WEEKDAYS.map((label, w) => {
      const mine = days.filter(d => weekdayOf(d.date) === w), gm = aggregateSupplementDays(mine);
      return { key: String(w + 1), label, value: mine.length ? supplementStatValue(gm, input.stat, single) : null,
        coverage: { days: gm.dayCoverage.withFact, eligible: gm.dayCoverage.scheduled }, series: null };
    }) : [];
    const detail: SupplementExploreDetail = {
      supplementId: h.supplement.id, through: h.through, includesToday: h.includesToday, metrics: m,
      versions: h.versions.map(v => ({ id: v.id, effectiveFrom: v.effectiveFrom, effectiveTo: v.effectiveTo, frequency: v.frequency, unit: v.unit, customUnitLabel: v.customUnitLabel })),
      units: m.units.map(u => ({
        unit: u.unit, customUnitLabel: u.customUnitLabel, label: unitLabel(u), quantity: u.quantity, days: u.days, partialDays: u.partialDays, zeroDays: u.zeroDays,
        series: input.series ? bucketSeries(inside => supplementStatValue(aggregateSupplementDays(inside), "quantity", u)) : null,
      })),
      comparison: i === 0 && histories.length > 1
        ? compareSupplementPeriods({ metrics: m, versions: h.versions, through: h.through, to: ranges[0].end }, { metrics: metrics[1], versions: histories[1].versions, through: histories[1].through, to: ranges[1].end })
        : null,
    };
    return {
      value: value(days), change: null, coverage: { days: m.dayCoverage.withFact, eligible: m.dayCoverage.scheduled }, unassigned: 0, groups,
      series: input.series ? bucketSeries(value) : null, supplement: detail,
    };
  });
  return { label: `${name} · ${SUPPLEMENT_STAT_LABELS[input.stat]}`, unit: input.stat === "quantity" ? (single ? unitLabel(single) : null) : SUPPLEMENT_STAT_UNITS[input.stat], results };
}
