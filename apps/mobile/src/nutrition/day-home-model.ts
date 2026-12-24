import type { MobileNutritionDayResponse, NutritionNutrientTotal } from '@/api/nutrition-day';
import type { ReportDailyRow } from '@/api/nutrition-report';
import { shiftNutritionDate } from './day-format';

export type RingReading = { value: number | null; target: number | null; partial: boolean };
export type DayRings = { calories: RingReading; protein: RingReading };
const unknown = (): RingReading => ({ value: null, target: null, partial: false });

export function nutrientReading(total: NutritionNutrientTotal, entries: number, target: number | null): RingReading {
  return { value: entries > 0 && total.missingCount === entries ? null : total.knownTotal,
    target, partial: total.missingCount > 0 && total.missingCount < entries };
}
type RecordedDay = Extract<Extract<MobileNutritionDayResponse['nutrition'], { status: 'ok' }>['data'], { dayState: 'recorded' }>;
/**
 * The server counts a day without meals as 0 kcal eaten, which reads as a full-day deficit: without any known calories, what is
 * worked out from them is missing (#894). A meal of 0 kcal is a real zero.
 */
const fromKnownCalories = ({ summary }: Pick<RecordedDay, 'summary'>, value: number | null) =>
  summary.calories.missingCount === summary.entryCount ? null : value;
/** Intake minus expenditure. */
export const dayBalance = (day: Pick<RecordedDay, 'summary' | 'context'>) => fromKnownCalories(day, day.context.energyBalanceKcal);
/** Intake minus target. */
export const dayTargetDelta = (day: Pick<RecordedDay, 'summary' | 'context'>) => fromKnownCalories(day, day.context.deltaVsTargetKcal);
export function dayRings(data?: MobileNutritionDayResponse): DayRings {
  const n = data?.nutrition.status === 'ok' && data.nutrition.data.dayState === 'recorded' ? data.nutrition.data : null;
  return n ? { calories: nutrientReading(n.summary.calories, n.summary.entryCount, n.context.calorieTarget),
    protein: nutrientReading(n.summary.proteinG, n.summary.entryCount, n.context.proteinTargetG) }
    : { calories: unknown(), protein: unknown() };
}
export function reportRings(row?: ReportDailyRow): DayRings {
  if (!row?.hasNutrition) return { calories: unknown(), protein: unknown() };
  const read = (key: 'calories' | 'protein', target: number | null): RingReading => ({
    value: row.nutrients[key].value, target, partial: row.nutrients[key].status === 'partial',
  });
  return { calories: read('calories', row.targetCalories), protein: read('protein', row.targetProteinG) };
}
/** No arc is inferred from an absent/non-positive target, missing intake or a negative value. */
export function ringFraction(reading: RingReading): number | null {
  return reading.value !== null && reading.value >= 0 && reading.target !== null && reading.target > 0
    ? reading.value / reading.target : null;
}
/** E5: the last seven days ending today; a date outside that window becomes the window's last day. */
export function nutritionWeek(date: string, today: string = date): string[] {
  const end = date <= today && date > shiftNutritionDate(today, -7)! ? today : date;
  return Array.from({ length: 7 }, (_, i) => shiftNutritionDate(end, i - 6)!);
}
export function nutritionMonth(date: string) {
  const start = `${date.slice(0, 7)}-01`;
  const endDate = new Date(`${start}T12:00:00Z`);
  endDate.setUTCMonth(endDate.getUTCMonth() + 1, 0);
  return { start, end: endDate.toISOString().slice(0, 10),
    offset: (new Date(`${start}T12:00:00Z`).getUTCDay() + 6) % 7,
    days: endDate.getUTCDate() };
}
