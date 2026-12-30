import { describe, expect, it, jest } from '@jest/globals';
import type { MobileApiClient } from '@/api/client';
import { fetchSupplementHistory, historyReadKey, isHistoryRange, parseHistoryAnswer } from '@/api/supplements-history';
import { secondId, supplement, supplementId, version } from './fixture.test-helper';
import { dayKinds, historyOf, historyVersion } from './history-fixture.test-helper';
import {
  calendarWeeks, canGoBack, canGoForward, cellLabel, clampAnchor, dayFacts, dayKind, DAY_KINDS, dayRowText, hasExtra, highlights, percentText, periodLabel, periodNotes, periodRange,
  scheduleStanding, shiftMonth, standingText, summaryRows, versionText, type DayKind, type Month, type PeriodMonths,
} from './history-model';
import type { HistoryDay } from '@/api/supplements-history';

const date = '2026-12-10';
const rows = (history = historyOf()) => Object.fromEntries(summaryRows(history.metrics).map(row => [row.key.startsWith('quantity') ? 'quantity' : row.key, row]));

describe('history client', () => {
  const range = { from: '2026-12-01', to: '2026-12-31' };
  it('accepts inclusive ranges of up to 366 civil days and nothing else', () => {
    expect(isHistoryRange({ from: '2026-01-01', to: '2027-01-01' })).toBe(true);
    expect(isHistoryRange({ from: '2026-01-01', to: '2027-01-02' })).toBe(false);
    expect(isHistoryRange({ from: '2026-12-15', to: '2026-12-15' })).toBe(true);
    expect(isHistoryRange({ from: '2026-12-16', to: '2026-12-15' })).toBe(false);
    expect(isHistoryRange({ from: '2026-02-30', to: '2026-03-15' })).toBe(false);
  });
  it('accepts only a well-formed answer about the requested supplement and range', () => {
    const answer = historyOf();
    expect(parseHistoryAnswer(answer, supplementId, range)).toEqual(answer);
    expect(parseHistoryAnswer(answer, secondId, range)).toBeUndefined();
    expect(parseHistoryAnswer(answer, supplementId, { ...range, from: '2026-11-01' })).toBeUndefined();
    expect(parseHistoryAnswer(answer, supplementId, { ...range, to: '2026-12-30' })).toBeUndefined();
    expect(parseHistoryAnswer({ ...answer, extra: 1 }, supplementId, range)).toBeUndefined();
    expect(parseHistoryAnswer({ ...answer, days: answer.days.slice(1) }, supplementId, range)).toBeUndefined();
    expect(parseHistoryAnswer({ ...answer, metrics: { ...answer.metrics, constancy: { numerator: 0, denominator: 15, ratio: 1 } } }, supplementId, range)).toBeUndefined();
    expect(parseHistoryAnswer(null, supplementId, range)).toBeUndefined();
  });
  it('reads one GET for the whole period and never sends an invalid id or range', async () => {
    const read = jest.fn(async (_options: { path: string }) => ({ status: 'ok' }));
    const client = { read } as unknown as MobileApiClient;
    await fetchSupplementHistory(client, supplementId, range);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0][0].path).toBe(`/api/mobile/v1/supplements/${supplementId}/history?from=2026-12-01&to=2026-12-31`);
    expect((await fetchSupplementHistory(client, 'no', range)).status).toBe('unavailable');
    expect((await fetchSupplementHistory(client, supplementId, { from: '2024-01-01', to: '2026-12-31' })).status).toBe('unavailable');
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('keys the cache by supplement and period', () => {
    expect(new Set([historyReadKey(supplementId, range), historyReadKey(secondId, range), historyReadKey(supplementId, { ...range, from: '2026-10-01' })]).size).toBe(3);
  });
});

describe('periods', () => {
  it('are whole civil months ending at the anchor, within the contract cap', () => {
    const december = { year: 2026, month: 12 };
    expect(periodRange(december, 1)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodRange(december, 3)).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    expect(periodRange(december, 12)).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(periodRange({ year: 2028, month: 2 }, 1)).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(periodRange({ year: 2026, month: 2 }, 3)).toEqual({ from: '2025-12-01', to: '2026-02-28' });
    for (let month = 1; month <= 12; month++) {
      expect(isHistoryRange(periodRange({ year: 2028, month }, 12))).toBe(true);
    }
  });
  it('navigate by month, never past the current one nor before the contract starts', () => {
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(canGoForward({ year: 2026, month: 12 }, '2026-12-15')).toBe(false);
    expect(canGoForward({ year: 2026, month: 11 }, '2026-12-15')).toBe(true);
    expect(canGoBack({ year: 2000, month: 1 }, 1)).toBe(false);
    expect(canGoBack({ year: 2000, month: 12 }, 12)).toBe(false);
    expect(canGoBack({ year: 2026, month: 12 }, 12)).toBe(true);
  });
  it('are labelled by their months', () => {
    expect(periodLabel({ year: 2026, month: 12 }, 1)).toBe('Diciembre 2026');
    expect(periodLabel({ year: 2026, month: 12 }, 3)).toMatch(/^Oct – dic 2026$/);
    expect(periodLabel({ year: 2026, month: 2 }, 3)).toMatch(/^Dic 2025 – feb 2026$/);
  });
});

describe('window limits and civil dates', () => {
  const today = '2026-12-15';
  const at = (year: number, month: number): Month => ({ year, month });
  it.each([
    [1, at(2000, 1), '2000-01-01', '2000-01-31'],
    [3, at(2000, 3), '2000-01-01', '2000-03-31'],
    [12, at(2000, 12), '2000-01-01', '2000-12-31'],
  ] as [PeriodMonths, Month, string, string][])('the earliest window of %i months is reachable and nothing before it is', (months, first, from, to) => {
    expect(periodRange(first, months)).toEqual({ from, to });
    expect(canGoBack(first, months)).toBe(false);
    expect(canGoBack(shiftMonth(first, 1), months)).toBe(true);
  });
  it('every step the arrows allow lands on a window inside the contract', () => {
    for (const months of [1, 3, 12] as const) {
      for (let anchor = at(2002, 6); canGoBack(anchor, months);) {
        anchor = shiftMonth(anchor, -1);
        const range = periodRange(anchor, months);
        expect(range.from >= '2000-01-01').toBe(true);
        expect(isHistoryRange(range)).toBe(true);
      }
    }
  });
  it.each([
    [1, at(2000, 1), at(2000, 1)], [3, at(2000, 1), at(2000, 3)], [3, at(2000, 2), at(2000, 3)],
    [12, at(2000, 1), at(2000, 12)], [12, at(2000, 11), at(2000, 12)], [12, at(1999, 5), at(2000, 12)], [12, at(2001, 4), at(2001, 4)],
  ] as [PeriodMonths, Month, Month][])('%i months asked to end in %o ends in %o', (months, wanted, expected) => {
    expect(clampAnchor(wanted, months, today)).toEqual(expected);
  });
  it('a month after the one of today, or after the contract, is brought back', () => {
    expect(clampAnchor(at(2027, 3), 1, today)).toEqual(at(2026, 12));
    expect(clampAnchor(at(2101, 2), 1, '2101-06-01')).toEqual(at(2100, 12));
    expect(canGoForward(at(2100, 12), '2101-06-01')).toBe(false);
    expect(periodRange(at(2100, 12), 12)).toEqual({ from: '2100-01-01', to: '2100-12-31' });
  });
  it.each([[2000, '29'], [2024, '29'], [2026, '28'], [2028, '29'], [2100, '28']])('February %i ends on the %s', (year, last) => {
    expect(periodRange(at(year, 2), 1).to).toBe(`${year}-02-${last}`);
  });
  it('twelve months that contain a 29 February are 366 days, the cap', () => {
    const range = periodRange(at(2028, 2), 12);
    expect(range).toEqual({ from: '2027-03-01', to: '2028-02-29' });
    expect((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000 + 1).toBe(366);
    expect(isHistoryRange(range)).toBe(true);
  });
  it('stepping over a year and over a leap February changes one month at a time', () => {
    expect(periodRange(shiftMonth(at(2028, 3), -1), 1)).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(periodRange(shiftMonth(at(2028, 1), -1), 3)).toEqual({ from: '2027-10-01', to: '2027-12-31' });
  });
});

describe('where the schedule stands', () => {
  const today = '2026-12-15';
  const of = (versions: [string, string | null][], archivedAt: string | null = null) =>
    scheduleStanding({ archivedAt, versions: versions.map(([effectiveFrom, effectiveTo], i) => ({ ...version, id: `v${i}`, effectiveFrom, effectiveTo })) }, today);
  const words = (standing: ReturnType<typeof of>) => standingText(standing, today);
  it('a schedule in force is the current one, with the day it started', () => {
    const s = of([['2026-11-01', null]]);
    expect(s).toMatchObject({ kind: 'current', next: null });
    expect(words(s)).toEqual({ title: 'Pauta actual', lines: ['Rige desde el 01/11/2026.'] });
  });
  it('a supplement created to start later has no current schedule', () => {
    const s = of([['2026-12-20', null]]);
    expect(s).toMatchObject({ kind: 'upcoming' });
    expect(words(s)).toEqual({ title: 'Próxima pauta', lines: ['Empieza el 20/12/2026. Hoy no tiene pauta vigente.'] });
  });
  it('a scheduled change keeps today’s version as current and names the next apart', () => {
    const s = of([['2026-12-20', null], ['2026-11-01', '2026-12-20']]);
    expect(s).toMatchObject({ kind: 'current', version: { effectiveFrom: '2026-11-01' }, next: { effectiveFrom: '2026-12-20' } });
    expect(words(s).lines).toEqual(['Rige desde el 01/11/2026 hasta el 19/12/2026 inclusive.']);
  });
  it('the end is exclusive: a version that ends today no longer rules, one that ends tomorrow still does', () => {
    expect(of([['2026-11-01', '2026-12-15']]).kind).toBe('none');
    expect(of([['2026-11-01', '2026-12-16']]).kind).toBe('current');
  });
  it('an ended schedule with nothing after it is not the current one', () => {
    expect(words(of([['2026-10-01', '2026-11-01'], ['2026-11-01', '2026-12-01']]))).toEqual({ title: 'Sin pauta vigente', lines: ['La última rigió del 01/11/2026 al 30/11/2026.'] });
    expect(words(of([]))).toEqual({ title: 'Sin pauta vigente', lines: ['Todavía no tiene una pauta.'] });
  });
  it('archived: the last schedule that governed days, with its dates', () => {
    expect(words(of([['2026-11-01', '2026-12-10']], '2026-12-10T12:00:00Z'))).toEqual({ title: 'Última pauta', lines: ['Rigió del 01/11/2026 al 09/12/2026.'] });
  });
  it('archived on a day that already had takes: it rules through today', () => {
    expect(words(of([['2026-11-01', '2026-12-16']], '2026-12-15T12:00:00Z'))).toEqual({ title: 'Última pauta', lines: ['Rige hasta el 15/12/2026 inclusive.'] });
  });
  it('archived before it ever started: the version kept for restoring governed nothing', () => {
    const s = of([['2026-12-15', '2026-12-15']], '2026-12-15T12:00:00Z');
    expect(s).toMatchObject({ kind: 'archived', governed: false });
    expect(words(s)).toEqual({ title: 'Última pauta', lines: ['No llegó a regir antes de archivarse.'] });
  });
  it('restored today: the restored version is current and the closed one is history', () => {
    expect(of([['2026-11-01', '2026-12-10'], ['2026-12-15', null]])).toMatchObject({ kind: 'current', version: { effectiveFrom: '2026-12-15' } });
  });
  it('restored to start tomorrow, after being archived with takes today: current until today, next from tomorrow', () => {
    expect(of([['2026-11-01', '2026-12-16'], ['2026-12-16', null]])).toMatchObject({ kind: 'current', version: { effectiveFrom: '2026-11-01' }, next: { effectiveFrom: '2026-12-16' } });
  });
  it('restored to start later, with a gap: upcoming', () => {
    expect(of([['2026-11-01', '2026-12-10'], ['2026-12-18', null]]).kind).toBe('upcoming');
  });
  it('an empty version is never current nor next', () => {
    expect(of([['2026-12-15', '2026-12-15'], ['2026-12-20', '2026-12-20']]).kind).toBe('none');
  });
  it('uses the same supplement shape as the catalogue', () => {
    expect(scheduleStanding(supplement, today).kind).toBe('current');
  });
});

describe('mixed days', () => {
  const day = (patch: Partial<HistoryDay['occurrences']>, over: Partial<HistoryDay> = {}): HistoryDay => {
    const o = { registered: 0, partialOpen: 0, partialRemainderSkipped: 0, skipped: 0, unregistered: 0, pendingContext: 0, ...patch };
    return { ...dayKinds.complete(date), status: 'partial', occurrences: { ...o, eligible: o.registered + o.partialOpen + o.partialRemainderSkipped + o.skipped + o.unregistered }, ...over };
  };
  it.each([
    ['whole + skipped, no partial take', { registered: 1, skipped: 1 }, 'mixed'],
    ['whole + unrecorded', { registered: 1, unregistered: 1 }, 'incomplete'],
    ['whole + skipped + unrecorded', { registered: 1, skipped: 1, unregistered: 1 }, 'incomplete'],
    ['whole + partial closed', { registered: 1, partialRemainderSkipped: 1 }, 'partial_closed'],
    ['skipped + partial closed', { skipped: 1, partialRemainderSkipped: 1 }, 'partial_closed'],
    ['whole + partial open', { registered: 1, partialOpen: 1 }, 'partial'],
    ['partial open + partial closed', { partialOpen: 1, partialRemainderSkipped: 1 }, 'partial'],
    ['partial closed + unrecorded', { partialRemainderSkipped: 1, unregistered: 1 }, 'partial'],
    ['skipped + unrecorded', { skipped: 1, unregistered: 1 }, 'partly_skipped'],
  ] as [string, Partial<HistoryDay['occurrences']>, DayKind][])('%s → %s', (_name, counts, kind) => {
    expect(dayKind(day(counts))).toBe(kind);
  });
  it('nothing recorded for the schedule, with consumption outside it, is unrecorded plus an extra', () => {
    const extra = day({ unregistered: 2 }, { consumedOnSchedule: false, consumedOffSchedule: true });
    expect(dayKind(extra)).toBe('unknown');
    expect(hasExtra(extra)).toBe(true);
  });
  it('only the two partial states speak of a partial take', () => {
    for (const [kind, { label }] of Object.entries(DAY_KINDS)) expect(/parcial/i.test(label)).toBe(kind === 'partial' || kind === 'partial_closed');
  });
  it('every state has its own words, and every visible state its own symbol', () => {
    const all = Object.values(DAY_KINDS);
    expect(new Set(all.map(k => k.label)).size).toBe(all.length);
    const symbols = all.map(k => k.symbol).filter(s => s.trim() !== '');
    expect(new Set(symbols).size).toBe(symbols.length);
  });
  it('a day that arrived but is not in the reading is unread, not future', () => {
    const history = historyOf({ today: '2026-12-14' });
    const cells = calendarWeeks({ year: 2026, month: 12 }, '2026-12-15', history.days).flat();
    expect(cells.find(c => c?.date === '2026-12-15')?.kind).toBe('unread');
    expect(cells.find(c => c?.date === '2026-12-16')?.kind).toBe('future');
  });
  it('known zero, absence and pending context stay three different things', () => {
    expect(dayKind(dayKinds.skipped(date))).toBe('skipped');
    expect(dayKind(dayKinds.unknown(date))).toBe('unknown');
    expect(dayKind(dayKinds.pending(date))).toBe('pending');
  });
});

describe('what a day was', () => {
  const kinds: [DayKind, (date: string) => HistoryDay][] = [
    ['complete', dayKinds.complete], ['partial', dayKinds.partial], ['partial_closed', dayKinds.partialClosed], ['partly_skipped', dayKinds.partlySkipped],
    ['skipped', dayKinds.skipped], ['unknown', dayKinds.unknown], ['not_scheduled', dayKinds.notScheduled], ['outside', dayKinds.outside],
    ['pending', dayKinds.pending], ['additional', dayKinds.additional],
  ];
  it.each(kinds)('%s', (kind, make) => {
    expect(dayKind(make(date))).toBe(kind);
  });
  it('a partial day with a take still unregistered stays open even if another take was closed', () => {
    const day = dayKinds.partialClosed(date);
    expect(dayKind({ ...day, occurrences: { ...day.occurrences, eligible: 2, unregistered: 1 } })).toBe('partial');
  });
  it('extra consumption is said on top of a scheduled day, not twice on an additional one', () => {
    expect(hasExtra(dayKinds.completeWithExtra(date))).toBe(true);
    expect(hasExtra(dayKinds.additional(date))).toBe(false);
    expect(dayRowText(dayKinds.completeWithExtra(date))).toBe('Registro completo + adicional · 3 cápsulas');
  });
  it('the month grid starts on Monday and leaves days after today as future', () => {
    const history = historyOf({ days: [dayKinds.complete(date)] });
    const weeks = calendarWeeks({ year: 2026, month: 12 }, '2026-12-15', history.days);
    expect(weeks.every(week => week.length === 7)).toBe(true);
    expect(weeks[0][0]).toBeNull();
    expect(weeks[0][1]?.date).toBe('2026-12-01');
    const cells = weeks.flat().filter(cell => cell !== null);
    expect(cells).toHaveLength(31);
    expect(cells.find(cell => cell.date === date)?.kind).toBe('complete');
    expect(cells.find(cell => cell.date === '2026-12-15')?.kind).toBe('unknown');
    expect(cells.filter(cell => cell.kind === 'future')).toHaveLength(16);
  });
  it('each cell says its state in words', () => {
    expect(cellLabel({ date, number: 10, kind: 'complete', extra: true }, '2026-12-15')).toBe('Jueves, 10 de diciembre. Registro completo. Además, consumo fuera de la pauta');
    expect(cellLabel({ date: '2026-12-15', number: 15, kind: 'unknown', extra: false }, '2026-12-15')).toBe('Martes, 15 de diciembre, hoy. Sin registrar');
  });
});

describe('period summary (spec §14.22)', () => {
  it('no facts: no quantity, no counts and no constancy; coverage 0 % is shown with its denominator', () => {
    const r = rows();
    expect(r.quantity.value).toBe('—');
    expect(r.days.value).toBe('—');
    expect(r.takes.value).toBe('—');
    expect(r.constancy.value).toBe('—');
    expect(r.constancy.detail).toBe('Sin registros en este período.');
    expect(r.resolution).toMatchObject({ value: '0 %', detail: '0 de 15 tomas previstas: completas, omitidas o parciales con el resto omitido' });
    expect(r.observation).toMatchObject({ value: '0 %', detail: '0 de 15 tomas previstas con algún registro, incluidas las parciales abiertas' });
    expect(r['day-coverage']).toMatchObject({ value: '0 de 15', detail: 'días programados con algún registro · 0 con todas sus tomas resueltas' });
  });
  it('an explicit skip is a known zero', () => {
    const r = rows(historyOf({ days: [dayKinds.skipped(date)] }));
    expect(r.quantity).toMatchObject({ value: '0 cápsulas', detail: 'en 1 día con dato · 1 día en cero por omisión' });
    expect(r.days.value).toBe('0');
  });
  it('a partial day is observed quantity, flagged as not the total', () => {
    const r = rows(historyOf({ days: [dayKinds.partial(date)] }));
    expect(r.quantity.value).toBe('1 cápsula');
    expect(r.quantity.detail).toContain('es lo registrado, no el total');
    expect(r.takes).toMatchObject({ value: '0', detail: 'completas de 15 previstas · 1 parcial · 14 sin registrar' });
  });
  it('additional consumption adds quantity and days but not compliance', () => {
    const r = rows(historyOf({ days: [dayKinds.additional(date)] }));
    expect(r.quantity.value).toBe('1 cápsula');
    expect(r.days).toMatchObject({ value: '1', detail: '1 día con consumo fuera de la pauta' });
    expect(r.constancy).toMatchObject({ value: '0 %', detail: '0 de 14 días programados con consumo registrado' });
  });
  it('without scheduled days there is no percentage at all', () => {
    const days = Array.from({ length: 15 }, (_, i) => dayKinds.outside(`2026-12-${String(i + 1).padStart(2, '0')}`));
    const r = rows(historyOf({ days, versions: [] }));
    expect(r.constancy).toMatchObject({ value: '—', detail: 'Sin días programados en este período.' });
    expect(r.resolution).toMatchObject({ value: '—', detail: 'Sin tomas programadas: no hay porcentaje.' });
    expect(r.observation).toMatchObject({ value: '—', detail: 'Sin tomas programadas: no hay porcentaje.' });
    expect(r['day-coverage']).toMatchObject({ value: '—', detail: 'Sin días programados.' });
  });
  it('resolution, observation and day coverage are three figures, each with its own numerator and denominator', () => {
    const r = rows(historyOf({ from: '2026-12-10', to: '2026-12-12', days: [dayKinds.partial(date), dayKinds.complete('2026-12-11'), dayKinds.unknown('2026-12-12')] }));
    expect(r.resolution).toMatchObject({ value: '33,3 %', detail: expect.stringContaining('1 de 3 tomas previstas') });
    expect(r.observation).toMatchObject({ value: '66,7 %', detail: expect.stringContaining('2 de 3 tomas previstas') });
    expect(r['day-coverage']).toMatchObject({ value: '2 de 3', detail: expect.stringContaining('1 con todas sus tomas resueltas') });
  });
  it('shows the ratios the server sent and derives none for days', () => {
    const metrics = historyOf().metrics;
    const served = { ...metrics, resolution: { numerator: 1, denominator: 8, ratio: 0.125 }, observation: { numerator: 7, denominator: 8, ratio: 0.875 }, dayCoverage: { scheduled: 3, withFact: 1, fullyResolved: 0 } };
    const r = Object.fromEntries(summaryRows(served).map(row => [row.key, row]));
    expect(r.resolution.value).toBe('12,5 %');
    expect(r.observation.value).toBe('87,5 %');
    expect(r['day-coverage'].value).not.toContain('%');
  });
  it('incompatible units are separate rows and are never added up', () => {
    const grams = { ...dayKinds.complete('2026-12-11'), amounts: [{ unit: 'g' as const, customUnitLabel: null, quantity: 5, state: 'recorded' as const }] };
    const custom = { ...dayKinds.complete('2026-12-12'), amounts: [{ unit: 'custom' as const, customUnitLabel: 'gomita', quantity: 2, state: 'recorded' as const }] };
    const list = summaryRows(historyOf({ days: [dayKinds.complete(date), grams, custom] }).metrics).filter(row => row.key.startsWith('quantity'));
    expect(list).toHaveLength(3);
    expect(list.map(row => row.value).join('|')).toContain('5 g');
    expect(list.map(row => row.value).join('|')).toContain('2 cápsulas');
    expect(list.map(row => row.value).join('|')).not.toContain('9');
  });
  it('a ratio short of the whole is never rounded to 100 %, nor a positive one to 0 %', () => {
    expect(percentText(364.9 / 365)).toBe('99,9 %');
    expect(percentText(0.9999)).toBe('99,9 %');
    expect(percentText(1)).toBe('100 %');
    expect(percentText(0.0001)).toBe('0,1 %');
    expect(percentText(2 / 3)).toBe('66,7 %');
  });
  it('notes today, a schedule change and takes waiting for context', () => {
    const second = { ...historyVersion, id: '52200000-0000-4000-8000-0000000000b2', effectiveFrom: '2026-12-10' };
    expect(periodNotes(historyOf({ versions: [historyVersion, second], days: [dayKinds.pending(date)] }))).toEqual([
      'Incluye hoy, que todavía no terminó.',
      'La pauta cambió en este período. Cada fecha se lee con la que regía ese día.',
      '1 toma espera saber si entrenaste o descansaste, así que no entra en los porcentajes.',
    ]);
    expect(periodNotes(historyOf({ from: '2026-11-01', to: '2026-11-30' }))).toEqual([]);
  });
});

describe('one date', () => {
  it('describes what was recorded, its context and nothing else', () => {
    expect(dayFacts(dayKinds.partial(date))).toEqual(['0 de 1 toma completa · 1 parcial', 'Registrado: 1 cápsula, con tomas sin resolver.']);
    expect(dayFacts(dayKinds.skipped(date))).toEqual(['0 de 1 toma completa · 1 omitida', '0 cápsulas: lo marcaste como omitido.']);
    expect(dayFacts(dayKinds.outside(date))).toEqual([]);
    expect(dayFacts({ ...dayKinds.complete(date), context: { value: 'training', source: 'session' } })).toContain('Día de entrenamiento, por una sesión.');
  });
  it('words the schedule of that date from its own version', () => {
    expect(versionText(null)).toBe('Ese día no tenía pauta.');
    expect(versionText(historyVersion)).toBe('Todos los días · 2 cápsulas (Mañana, 08:30)');
    expect(versionText({ ...historyVersion, unit: 'custom', customUnitLabel: 'gomita', slots: [{ ...historyVersion.slots[0], dose: 1, localTime: null }] })).toMatch(/1 gomita \(Mañana\)$/);
  });
});

it('las cifras de la ficha repiten el resumen, sin recalcular nada', () => {
  const { metrics } = historyOf();
  const all = Object.fromEntries(summaryRows(metrics).map(row => [row.key, row.value]));
  for (const item of highlights(metrics)) expect(item.value).toBe(all[item.key]);
});
