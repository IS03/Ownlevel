// Pure presentation model of a supplement's history (F1.3b, #791). Every number comes from the API (spec §14.22): this file picks
// words and layout, it never re-derives a metric. missing != zero: what was not recorded is «—» or says so.
import type { HistoryDay, HistoryRange, HistoryUnit, HistoryVersion, SupplementHistory, SupplementMetrics } from '@/api/supplements-history';
import { frequencyLabels, doseText, momentLabels, weekdaysText } from './model';

// ----------------------------------------------------------------------------------------------- months and periods

export type Month = { year: number; month: number };
export type PeriodMonths = 1 | 3 | 12;
export const FIRST_MONTH: Month = { year: 2000, month: 1 };

const pad = (n: number) => String(n).padStart(2, '0');
export const monthOf = (date: string): Month => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) });
export function shiftMonth({ year, month }: Month, by: number): Month {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}
const monthIndex = (m: Month) => m.year * 12 + m.month;
export const daysInMonth = ({ year, month }: Month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const isoOf = (m: Month, day: number) => `${m.year}-${pad(m.month)}-${pad(day)}`;

/** The read window: `months` whole civil months ending with `anchor`. Twelve months are at most 366 days, the contract's cap. */
export function periodRange(anchor: Month, months: PeriodMonths): HistoryRange {
  return { from: isoOf(shiftMonth(anchor, 1 - months), 1), to: isoOf(anchor, daysInMonth(anchor)) };
}
export const canGoBack = (anchor: Month, months: PeriodMonths) => monthIndex(shiftMonth(anchor, -months)) >= monthIndex(FIRST_MONTH);
/** Never past the current month: days that have not arrived hold nothing to read. */
export const canGoForward = (anchor: Month, today: string) => monthIndex(anchor) < monthIndex(monthOf(today));

const utc = (date: string) => new Date(`${date}T12:00:00Z`);
const format = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', ...options }).format(utc(date));
const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase('es-AR') + text.slice(1);
export const monthLabel = (m: Month) => capitalize(format(isoOf(m, 1), { month: 'long', year: 'numeric' }).replace(' de ', ' '));
export function periodLabel(anchor: Month, months: PeriodMonths): string {
  if (months === 1) return monthLabel(anchor);
  const start = shiftMonth(anchor, 1 - months);
  const short = (m: Month, year: boolean) => format(isoOf(m, 1), { month: 'short', ...(year ? { year: 'numeric' as const } : {}) }).replace(' de ', ' ').replace(/\./g, '');
  return `${capitalize(short(start, start.year !== anchor.year))} – ${short(anchor, true)}`;
}
export const dayTitle = (date: string) => capitalize(format(date, { weekday: 'long', day: 'numeric', month: 'long' }));

// ----------------------------------------------------------------------------------------------- what a day was

export type DayKind =
  | 'complete' | 'partial' | 'partial_closed' | 'skipped' | 'partly_skipped' | 'unknown'
  | 'not_scheduled' | 'outside' | 'pending' | 'additional' | 'future';

export const DAY_KINDS: Record<DayKind, { label: string; symbol: string }> = {
  complete: { label: 'Registro completo', symbol: '●' },
  partial: { label: 'Registro parcial', symbol: '◐' },
  partial_closed: { label: 'Parcial, con el resto omitido', symbol: '◧' },
  skipped: { label: 'Omitido', symbol: '—' },
  partly_skipped: { label: 'Omitido en parte, sin consumo', symbol: '⊘' },
  unknown: { label: 'Sin registrar', symbol: '○' },
  not_scheduled: { label: 'No programado', symbol: '·' },
  outside: { label: 'Sin pauta ese día', symbol: ' ' },
  pending: { label: 'Falta saber si entrenaste', symbol: '?' },
  additional: { label: 'Consumo adicional', symbol: '+' },
  future: { label: 'Todavía no llegó', symbol: ' ' },
};

export function dayKind(day: HistoryDay): DayKind {
  switch (day.status) {
    case 'complete': return 'complete';
    case 'skipped': return 'skipped';
    case 'unknown': return 'unknown';
    case 'conditional': return 'pending';
    case 'out_of_schedule': return 'additional';
    case 'none': return day.versionId === null ? 'outside' : 'not_scheduled';
    case 'partial': {
      // The API says «partial» for any scheduled day that is neither whole, wholly skipped nor wholly unknown.
      const o = day.occurrences;
      if (!day.consumedOnSchedule && o.skipped > 0) return 'partly_skipped';
      return o.partialOpen + o.unregistered === 0 ? 'partial_closed' : 'partial';
    }
  }
}

/** Consumption outside the schedule on a day whose main state is about the schedule: said on top of it, never counted into it. */
export const hasExtra = (day: HistoryDay) => day.consumedOffSchedule && day.status !== 'out_of_schedule';

export type CalendarCell = { date: string; number: number; kind: DayKind; extra: boolean };
/** Monday-first weeks of one month; `null` pads the first and last week. Days after today are `future`, whatever was read. */
export function calendarWeeks(month: Month, today: string, days: readonly HistoryDay[]): (CalendarCell | null)[][] {
  const byDate = new Map(days.map(day => [day.date, day]));
  const cells: (CalendarCell | null)[] = Array.from({ length: (utc(isoOf(month, 1)).getUTCDay() + 6) % 7 }, () => null);
  for (let n = 1; n <= daysInMonth(month); n++) {
    const date = isoOf(month, n), day = byDate.get(date);
    cells.push(date > today || !day ? { date, number: n, kind: 'future', extra: false } : { date, number: n, kind: dayKind(day), extra: hasExtra(day) });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

export const cellLabel = (cell: CalendarCell, today: string) =>
  `${dayTitle(cell.date)}${cell.date === today ? ', hoy' : ''}. ${DAY_KINDS[cell.kind].label}${cell.extra ? '. Además, consumo fuera de la pauta' : ''}`;

// ----------------------------------------------------------------------------------------------- words for numbers

export const formatNumber = (value: number) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 4 }).format(value);
/** A ratio of the API as a percentage with one decimal. Something short of the whole is never rounded up to «100 %». */
export function percentText(ratio: number): string {
  const rounded = Math.round(ratio * 1000) / 10;
  const value = ratio < 1 && rounded >= 100 ? 99.9 : ratio > 0 && rounded === 0 ? 0.1 : rounded;
  return `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(value)} %`;
}
export const plural = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;
export const amountText = (quantity: number, unit: HistoryUnit) => doseText(quantity, unit.unit, unit.customUnitLabel);
export const unitKey = (unit: HistoryUnit) => `${unit.unit}\u0000${unit.customUnitLabel ?? ''}`;

/** What one unit total of a period is made of: partial days and known zeros are part of reading it. */
export function unitDetail(u: { days: number; partialDays: number; zeroDays: number }): string {
  return [
    `en ${plural(u.days, 'día', 'días')} con dato`,
    u.partialDays > 0 ? `${plural(u.partialDays, 'día', 'días')} con tomas sin resolver: es lo registrado, no el total` : null,
    u.zeroDays > 0 ? `${plural(u.zeroDays, 'día', 'días')} en cero por omisión` : null,
  ].filter(Boolean).join(' · ');
}

/** The takes that are not whole, each named for what it is. Empty when there is nothing to add. */
export function takesBreakdown(m: SupplementMetrics): string[] {
  const o = m.occurrences;
  return [
    o.partialOpen > 0 ? plural(o.partialOpen, 'parcial', 'parciales') : null,
    o.partialRemainderSkipped > 0 ? `${plural(o.partialRemainderSkipped, 'parcial', 'parciales')} con el resto omitido` : null,
    o.skipped > 0 ? plural(o.skipped, 'omitida', 'omitidas') : null,
    o.unregistered > 0 ? `${formatNumber(o.unregistered)} sin registrar` : null,
  ].filter((part): part is string => part !== null);
}

export type SummaryRow = { key: string; label: string; value: string; detail: string | null };

/** The period summary, straight from the API's numerators and denominators. */
export function summaryRows(m: SupplementMetrics): SummaryRow[] {
  const facts = m.daysWithFacts > 0;
  const rows: SummaryRow[] = m.units.length === 0
    ? [{ key: 'quantity', label: 'Cantidad registrada', value: '—', detail: 'Sin cantidades registradas en este período.' }]
    : m.units.map(u => ({ key: `quantity:${unitKey(u)}`, label: 'Cantidad registrada', value: amountText(u.quantity, u), detail: unitDetail(u) }));
  rows.push({
    key: 'days', label: 'Días con consumo', value: facts ? formatNumber(m.consumptionDays) : '—',
    detail: !facts ? 'Sin registros en este período.' : m.offScheduleDays > 0 ? `${plural(m.offScheduleDays, 'día', 'días')} con consumo fuera de la pauta` : null,
  });
  rows.push({
    key: 'takes', label: 'Tomas registradas', value: facts ? formatNumber(m.occurrences.registered) : '—',
    detail: m.occurrences.eligible === 0 ? 'Sin tomas programadas en este período.'
      : [`completas de ${plural(m.occurrences.eligible, 'prevista', 'previstas')}`, ...takesBreakdown(m)].join(' · '),
  });
  rows.push({
    key: 'constancy', label: 'Constancia registrada', value: facts && m.constancy.ratio !== null ? percentText(m.constancy.ratio) : '—',
    detail: m.constancy.ratio === null ? 'Sin días programados en este período.' : !facts ? 'Sin registros en este período.'
      : `${formatNumber(m.constancy.numerator)} de ${plural(m.constancy.denominator, 'día programado', 'días programados')} con consumo registrado`,
  });
  rows.push({
    key: 'coverage', label: 'Cobertura por tomas', value: m.resolution.ratio === null ? '—' : percentText(m.resolution.ratio),
    detail: m.resolution.ratio === null ? 'Sin tomas programadas: no hay porcentaje.'
      : `${formatNumber(m.resolution.numerator)} de ${plural(m.resolution.denominator, 'toma resuelta', 'tomas resueltas')}`,
  });
  rows.push({
    key: 'day-coverage', label: 'Cobertura por días', value: m.dayCoverage.scheduled === 0 ? '—' : percentText(m.dayCoverage.withFact / m.dayCoverage.scheduled),
    detail: m.dayCoverage.scheduled === 0 ? 'Sin días programados: no hay porcentaje.'
      : `${formatNumber(m.dayCoverage.withFact)} de ${plural(m.dayCoverage.scheduled, 'día programado', 'días programados')} con algún registro`,
  });
  return rows;
}

export function periodNotes(history: SupplementHistory): string[] {
  const notes: string[] = [];
  if (history.includesToday) notes.push('Incluye hoy, que todavía no terminó.');
  if (history.versions.length > 1) notes.push('La pauta cambió en este período. Cada fecha se lee con la que regía ese día.');
  if (history.metrics.pendingContext > 0) notes.push(`${plural(history.metrics.pendingContext, 'toma espera', 'tomas esperan')} saber si entrenaste o descansaste, así que no ${history.metrics.pendingContext === 1 ? 'entra' : 'entran'} en los porcentajes.`);
  return notes;
}

// ----------------------------------------------------------------------------------------------- one selected date

/** The schedule that governed a date, in words: its own version, never the current configuration. */
export function versionText(version: HistoryVersion | null): string {
  if (!version) return 'Ese día no tenía pauta.';
  const frequency = version.frequency === 'weekdays' && version.weekdays !== null ? weekdaysText(version.weekdays) : frequencyLabels[version.frequency];
  const slots = [...version.slots].sort((a, b) => a.position - b.position)
    .map(slot => `${doseText(slot.dose, version.unit, version.customUnitLabel)} (${[momentLabels[slot.moment], slot.localTime].filter(Boolean).join(', ')})`);
  return [frequency, ...slots].join(' · ');
}

const CONTEXT_SOURCES = { session: 'por una sesión', manual: 'lo marcaste vos', nutrition: 'según Nutrición' } as const;

/** What the history knows about one date. Times and individual takes are not here: they come from the day read. */
export function dayFacts(day: HistoryDay): string[] {
  const lines: string[] = [];
  const o = day.occurrences;
  if (o.eligible > 0) {
    lines.push([
      `${formatNumber(o.registered)} de ${plural(o.eligible, 'toma completa', 'tomas completas')}`,
      o.partialOpen > 0 ? plural(o.partialOpen, 'parcial', 'parciales') : null,
      o.partialRemainderSkipped > 0 ? `${plural(o.partialRemainderSkipped, 'parcial', 'parciales')} con el resto omitido` : null,
      o.skipped > 0 ? plural(o.skipped, 'omitida', 'omitidas') : null,
      o.unregistered > 0 ? `${formatNumber(o.unregistered)} sin registrar` : null,
    ].filter(Boolean).join(' · '));
  }
  for (const a of day.amounts) {
    lines.push(a.state === 'zero' ? `${amountText(0, a)}: lo marcaste como omitido.`
      : `Registrado: ${amountText(a.quantity, a)}${a.state === 'partial' ? ', con tomas sin resolver' : ''}.`);
  }
  if (hasExtra(day)) lines.push('Incluye consumo fuera de la pauta: no suma a las tomas previstas.');
  if (o.pendingContext > 0) lines.push(`${plural(o.pendingContext, 'toma depende', 'tomas dependen')} de si entrenaste o descansaste.`);
  if (day.context) lines.push(`${day.context.value === 'training' ? 'Día de entrenamiento' : 'Día de descanso'}, ${CONTEXT_SOURCES[day.context.source]}.`);
  return lines;
}

/** One line of the list by date: its state and what was recorded. */
export function dayRowText(day: HistoryDay): string {
  const kind = DAY_KINDS[dayKind(day)].label;
  const amounts = day.amounts.map(a => amountText(a.quantity, a));
  return [hasExtra(day) ? `${kind} + adicional` : kind, ...amounts].join(' · ');
}
