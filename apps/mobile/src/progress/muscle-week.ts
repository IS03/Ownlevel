import type { MobileApiClient } from '@/api/client';
import { fetchProgressTraining, type ProgressTraining, type ProgressTrainingStory } from '@/api/progress';
import type { MobileApiReadResult } from '@/api/results';
import { fetchTrainingHistoryMonth, type TrainingHistoryExercise } from '@/api/training-history';
import { formatDecimal, formatTrainingMinutes, plural } from '@/home/format';
import { mondayOf } from '@/home/home-day';
import { muscleRecency, recencyLabel } from './muscle-recency';
import { addDays, shortRange, type DateRange } from './progress-range';

/**
 * «Tu semana» in Músculos (docs/product/specs/training-p2-tu-semana.md): a Monday–Sunday week in Córdoba beside the average of
 * the four closed weeks before it. Only counts of what was recorded: no difference, no percentage, no target.
 */
export type WeekChoice = 'current' | 'previous';
export const REFERENCE_WEEKS = 4;
export type MuscleWeek = {
  choice: WeekChoice;
  /** What is read: Monday to Sunday, or to today while the week is open (Sunday included: it closes on Monday). */
  range: DateRange;
  open: boolean;
  /** The four whole weeks before the one looked at, which never counts in its own reference. */
  reference: DateRange;
};
export function muscleWeek(choice: WeekChoice, today: string): MuscleWeek {
  const start = addDays(mondayOf(today), choice === 'current' ? 0 : -7), open = choice === 'current';
  return { choice, open, range: { start, end: open ? today : addDays(start, 6) }, reference: { start: addDays(start, -7 * REFERENCE_WEEKS), end: addDays(start, -1) } };
}

export type MuscleWeekReading = {
  week: MuscleWeek;
  sessions: number; sets: number;
  /** null: some session has no valid duration, so the total would be partial. */
  minutes: number | null;
  records: number;
  /** Cardio is in the totals above and is not a row. */
  cardio: boolean;
  /** Some session in the first of the four weeks, or before it within what was read. Without it there is no average. */
  hasReference: boolean;
  muscles: ProgressTrainingStory['muscles'];
};

export function muscleWeekReading(week: MuscleWeek, data: ProgressTraining, story: ProgressTrainingStory, trainedDays: readonly string[]): MuscleWeekReading {
  const firstWeekEnd = addDays(week.reference.start, 6), cardio = story.muscles.find(muscle => muscle.key === 'cardio');
  return { week, sessions: data.summary.sessions, sets: data.summary.sets, records: data.personalRecords.length, muscles: story.muscles,
    minutes: story.routines.some(routine => routine.sessions > 0 && routine.averageMinutes === null) ? null : data.summary.minutes,
    cardio: !!cardio && (cardio.sets > 0 || cardio.sessions > 0), hasReference: trainedDays.some(date => date <= firstWeekEnd) };
}

const INVALID = { status: 'unavailable' as const, reason: 'invalid_response' as const };
/** The week with its four weeks as the comparison, and the calendar of when those four weeks began. All of it or nothing. */
export async function fetchMuscleWeek(client: MobileApiClient, week: MuscleWeek, signal?: AbortSignal): Promise<MobileApiReadResult<MuscleWeekReading>> {
  const { range, reference } = week;
  const months = [...new Set([reference.start.slice(0, 7), addDays(reference.start, 6).slice(0, 7)])];
  const [training, ...days] = await Promise.all([
    fetchProgressTraining(client, { period: 'custom', from: range.start, to: range.end }, signal, reference),
    ...months.map(month => fetchTrainingHistoryMonth(client, month, signal)),
  ]);
  if (training.status !== 'ok') return training;
  const failed = days.find(read => read.status !== 'ok');
  if (failed) return failed;
  if (!training.data.story) return { ...INVALID, meta: { ...training.meta, outcome: 'unavailable' } };
  const trained = days.flatMap(read => read.status === 'ok' ? read.data.days.map(day => day.date) : []);
  return { ...training, data: muscleWeekReading(week, training.data, training.data.story, trained) };
}

export type MuscleRow = {
  key: string; label: string;
  /** null: the week could not be read. Never 0 in its place. */
  sets: number | null;
  /** null: not read, or still without a reference. */
  average: number | null;
  /** When it last had sets, in words; null when nothing read says so. */
  last: string | null; lastDate: string | null;
};
const UNASSIGNED = 'unassigned';

/** Every group with recorded exercises or sets, the longest ago first; «Sin grupo» last. Cardio is not one of them. */
export function muscleRows(exercises: readonly TrainingHistoryExercise[], reading: MuscleWeekReading | null, today: string): MuscleRow[] {
  const recency = muscleRecency(exercises).map(row => ({ key: row.group as string, label: row.label, lastDate: row.lastDate }));
  const loose = exercises.filter(exercise => exercise.muscleGroup === null).map(exercise => exercise.lastDate).filter(date => date !== null).sort().at(-1) ?? null;
  const read = new Map((reading?.muscles ?? []).filter(muscle => muscle.sets > 0 || muscle.previousSets > 0).map(muscle => [muscle.key, muscle]));
  const known = new Set(recency.map(row => row.key));
  const groups = [...recency, ...[...read.values()].filter(muscle => !known.has(muscle.key))
    .map(({ key, label }) => ({ key, label: key === UNASSIGNED ? 'Sin grupo' : label, lastDate: key === UNASSIGNED ? loose : null }))];
  return groups.filter(group => group.key !== 'cardio').map(group => {
    const muscle = read.get(group.key), sets = reading ? muscle?.sets ?? 0 : null;
    return { row: { ...group, sets, average: reading?.hasReference ? (muscle?.previousSets ?? 0) / REFERENCE_WEEKS : null, ...lastTime(group, muscle, reading, today) }, sets };
  }).map(({ row }) => row).sort((a, b) => Number(a.key === UNASSIGNED) - Number(b.key === UNASSIGNED)
    || (a.lastDate === b.lastDate ? 0 : a.lastDate === null ? 1 : b.lastDate === null ? -1 : a.lastDate.localeCompare(b.lastDate)));
}

/**
 * The last time comes from finished exercises under their latest group; the sets, from every work set under the group it was
 * saved with. When they disagree, the last time is never older than sets the same screen shows.
 */
function lastTime(group: { key: string; lastDate: string | null }, muscle: { sets: number; previousSets: number } | undefined, reading: MuscleWeekReading | null, today: string) {
  const { lastDate } = group;
  if (reading && muscle?.sets && (!lastDate || lastDate < reading.week.range.start))
    return { lastDate: reading.week.range.start, last: reading.week.open ? 'Esta semana' : 'La semana pasada' };
  if (reading && muscle?.previousSets && (!lastDate || lastDate < reading.week.reference.start)) return { lastDate: reading.week.reference.start, last: null };
  return { lastDate, last: recencyLabel(lastDate, today) };
}

const weekday = (date: string) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', weekday: 'long' }).format(new Date(`${date}T12:00:00Z`));
/**
 * «3 sesiones · 48 series · 2 h 30 min · 1 récord». A missing duration is said, never added as zero. The goal goes beside the sessions,
 * only while the week is open and the same whether it was reached, passed or not.
 */
export function weekSummary({ week, sessions, sets, minutes, records }: MuscleWeekReading, goal: number | null = null): string {
  return [plural(sessions, 'sesión', 'sesiones'), week.open && goal !== null ? `objetivo ${goal}` : null, plural(sets, 'serie'), sessions === 0 ? null : minutes === null ? 'Duración incompleta' : formatTrainingMinutes(minutes),
    records > 0 ? plural(records, 'récord') : null].filter(Boolean).join(' · ');
}
/** «Hasta hoy, jueves», or the dates of a closed week; and, once for the whole list, that there is no average yet. */
export function weekNote({ week, hasReference }: MuscleWeekReading, today: string): string {
  return [week.open ? `Hasta hoy, ${weekday(today)}` : shortRange(week.range, today), hasReference ? null : 'Todavía sin referencia'].filter(Boolean).join(' · ');
}
export const averageText = (average: number) => `promedio ${formatDecimal(average)} por semana`;
export function rowSpoken({ label, sets, average, last }: MuscleRow, watched = false): string {
  return `${label}: ${[sets === null ? null : plural(sets, 'serie'), average === null ? null : averageText(average), last, watched ? 'en tus avisos' : null].filter(Boolean).join(', ')}`;
}
