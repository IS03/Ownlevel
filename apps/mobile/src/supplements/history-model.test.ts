import { describe, expect, it, jest } from '@jest/globals';
import type { MobileApiClient } from '@/api/client';
import { fetchSupplementHistory, historyReadKey, isHistoryRange, parseHistoryAnswer } from '@/api/supplements-history';
import { secondId, supplementId } from './fixture.test-helper';
import { dayKinds, historyOf, historyVersion } from './history-fixture.test-helper';
import {
  calendarWeeks, canGoBack, canGoForward, cellLabel, dayFacts, dayKind, dayRowText, hasExtra, percentText, periodLabel, periodNotes, periodRange,
  shiftMonth, summaryRows, versionText, type DayKind,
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
    expect(r.coverage).toMatchObject({ value: '0 %', detail: '0 de 15 tomas resueltas' });
    expect(r['day-coverage']).toMatchObject({ value: '0 %', detail: '0 de 15 días programados con algún registro' });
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
    expect(r.coverage).toMatchObject({ value: '—', detail: 'Sin tomas programadas: no hay porcentaje.' });
    expect(r['day-coverage'].value).toBe('—');
  });
  it('coverage by takes and by days are different figures', () => {
    const r = rows(historyOf({ from: '2026-12-10', to: '2026-12-11', days: [dayKinds.partial(date), dayKinds.complete('2026-12-11')] }));
    expect(r.coverage.value).toBe('50 %');
    expect(r['day-coverage'].value).toBe('100 %');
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
