import type { InsightsPinnedPeriodSummary } from '@/api/performance-insights';
import { daysBetween } from '@/progress/progress-range';

type Summary = InsightsPinnedPeriodSummary;
export const exactPeriodDate = (date: string) => date.split('-').reverse().join('/');
export const exactPeriodRange = (period: { start: string; end: string }) => `${exactPeriodDate(period.start)} – ${exactPeriodDate(period.end)}`;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function periodHeading(data: Summary) {
  const [a, b, c] = data.period.months.map(month => MONTHS[Number(month.slice(5, 7)) - 1]!);
  return { range: exactPeriodRange(data.period), months: `${a!.charAt(0).toLocaleUpperCase('es-AR')}${a!.slice(1)}, ${b} y ${c}. El mes en curso no entra.` };
}

export function periodEmpty(data: Summary) {
  return !data.training.sessions && !data.nutrition.daysWithMeals && !data.weight.weighIns
    && !data.feelings.some(outcome => outcome.sessions.completed > 0);
}

export function periodLanes({ training: { strict, partial } }: Summary) {
  return [
    { key: 'strict', label: 'Comparación completa', empty: 'Sin comparaciones completas', count: strict, results: [
      { label: 'Subió', count: strict.improved }, { label: 'Igual', count: strict.observedStable }, { label: 'Bajó', count: strict.declined },
    ] },
    { key: 'partial', label: 'Con contexto parcial', empty: 'Sin comparaciones con contexto parcial', count: partial, results: [
      { label: 'Mayor', count: partial.higher }, { label: 'Igual', count: partial.same }, { label: 'Menor', count: partial.lower },
    ] },
  ] as const;
}

export const PERIOD_NUTRIENTS = [['calories', 'Calorías', 'kcal'], ['proteinG', 'Proteína', 'g'], ['carbsG', 'Carbohidratos', 'g'], ['fatG', 'Grasas', 'g']] as const;

/** Use the supplied medians and changes, without recomputing either or bridging a gap. */
export function periodWeight(data: Summary) {
  const { weeks, changes } = data.weight;
  const byWeek = new Map(changes.map(change => [change.weekStart, change]));
  return weeks.map((week, index) => {
    const previous = weeks[index - 1], change = byWeek.get(week.start);
    const consecutive = previous && daysBetween(previous.start, week.start) === 8;
    return { ...week, change: consecutive && previous.median !== null && week.median !== null &&
      change?.previousStart === previous.start ? change.change : null };
  });
}
