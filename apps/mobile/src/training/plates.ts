import { normalizeWeightMode } from '../../../../src/lib/mobile-api/weight-modes';

/**
 * Entrenamiento 2.0, idea 6 · Which plates go on each side of the bar. Always kg, and only for exercises where the noted weight is
 * the whole bar. Nothing here writes: neither a set nor a load comes out of it.
 */
export type PlateSetup = {
  /** Null until the person says it: a 20 kg bar is never assumed. */
  bar: number | null;
  /** The plates at hand, heaviest first. Enough pairs of each are assumed, and the sheet says so. */
  plates: readonly number[];
};
export const DEFAULT_PLATES: PlateSetup = { bar: null, plates: [] };
export const BAR_OPTIONS: readonly number[] = [5, 6, 7, 7.5, 8, 9, 10, 11, 12, 12.5, 15, 18, 20, 22, 25];
export const PLATE_OPTIONS: readonly number[] = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
/** Above this no bar is loaded; it also bounds the work. */
const MAX_LOAD_KG = 1000;

export function normalizePlates(value: unknown): PlateSetup {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return DEFAULT_PLATES;
  const { bar, plates } = value as Record<string, unknown>;
  return { bar: BAR_OPTIONS.find(option => option === bar) ?? null, plates: Array.isArray(plates) ? PLATE_OPTIONS.filter(option => plates.includes(option)) : [] };
}
export const togglePlate = (setup: PlateSetup, plate: number): PlateSetup =>
  ({ ...setup, plates: PLATE_OPTIONS.filter(option => option === plate ? !setup.plates.includes(plate) : setup.plates.includes(option)) });

const same = (value: string | null) => value?.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-AR') || null;
/**
 * A free bar with its whole weight noted in kg. «Total con barra» says so by itself; «Peso total» only with the implement Barra. Smith
 * and a cable bar have another bar (or none to load), and per-side, blocks, time or bodyweight are another unit: nothing is shown.
 */
export function usesPlates(implement: string | null, weightMode: string | null): boolean {
  const mode = normalizeWeightMode(weightMode), tool = same(implement);
  return mode === 'total con barra' ? tool === null || tool === 'barra' : mode === 'peso total' && tool === 'barra';
}

/** What a set field says, in kg; null for empty, zero or anything that is not a weight. */
export function loadOf(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(value) && value > 0 && value <= MAX_LOAD_KG ? value : null;
}

export type Loading = { load: number; plates: number[] };
export type PlateResult =
  | { kind: 'exact'; loading: Loading }
  /** The closest ones that can be built; `below` is null when the load is lighter than the bar. */
  | { kind: 'near'; below: Loading | null; above: Loading | null };

const grams = (kg: number) => Math.round(kg * 1000);
const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;

/** Fewest plates per side (heavier ones first on a tie); if the load cannot be built exactly, the closest below and above. */
export function platesFor(load: number, bar: number, available: readonly number[]): PlateResult {
  const loading = (side: number, plates: number[]): Loading => ({ load: (grams(bar) + 2 * side) / 1000, plates });
  const side = (grams(load) - grams(bar)) / 2;
  if (side === 0) return { kind: 'exact', loading: loading(0, []) };
  if (side < 0) return { kind: 'near', below: null, above: loading(0, []) };
  const sizes = [...new Set(available.map(grams))].filter(size => size > 0).sort((a, b) => b - a);
  if (!sizes.length) return { kind: 'near', below: loading(0, []), above: null };
  // Everything that can be built is a multiple of `unit`. The heaviest build at or below the target plus one plate is above it.
  const unit = sizes.reduce(gcd), units = sizes.map(size => size / unit), target = side / unit;
  const top = Math.floor(target) + units.at(-1)!;
  const count = new Array<number>(top + 1).fill(Infinity); count[0] = 0;
  for (let total = 1; total <= top; total++) for (const size of units) if (size <= total) count[total] = Math.min(count[total]!, count[total - size]! + 1);
  const build = (total: number): Loading => {
    const plates: number[] = [];
    for (let left = total; left > 0;) { const size = units.find(item => item <= left && count[left - item] === count[left]! - 1)!; plates.push(size * unit / 1000); left -= size; }
    return loading(total * unit, plates);
  };
  let below = Math.floor(target); while (count[below] === Infinity) below--;
  let above = Math.ceil(target); while (above <= top && count[above] === Infinity) above++;
  if (below === target) return { kind: 'exact', loading: build(below) };
  return { kind: 'near', below: build(below), above: above <= top ? build(above) : null };
}

const number = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3 });
export const kg = (value: number) => `${number.format(value)} kg`;
export const sideLabel = (plates: readonly number[]) => plates.length ? `${plates.map(plate => number.format(plate)).join(' + ')} por lado` : 'Solo la barra';
/** The value of the row in the session: short, and never a build that is not the asked load. The sheet has the closest ones. */
export function resultLabel(result: PlateResult): string {
  if (result.kind === 'exact') return sideLabel(result.loading.plates);
  if (!result.below) return 'Menos que la barra';
  return 'No da justo';
}

/** The ramp of the guide: the bar alone, then half and three quarters of the working load. */
const WARMUP = [{ share: 0, reps: 10 }, { share: 0.5, reps: 5 }, { share: 0.75, reps: 3 }] as const;
/** Only builds that exist, each heavier than the last and lighter than the working load. Reading it changes no set. */
export function warmupGuide(load: number, bar: number, available: readonly number[]): (Loading & { reps: number })[] {
  const steps: (Loading & { reps: number })[] = [];
  for (const { reps, share } of WARMUP) {
    const result = platesFor(Math.max(bar, load * share), bar, available), loading = result.kind === 'exact' ? result.loading : result.below;
    if (loading && loading.load < load && loading.load > (steps.at(-1)?.load ?? 0)) steps.push({ ...loading, reps });
  }
  return steps;
}
