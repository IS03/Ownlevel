import { describe, expect, it, jest } from '@jest/globals';
import type { MobileApiClient } from './client';
import {
  fetchSupplementDay, mutateSupplementDay, parseDayIntent, parseDayReceipt, parseSupplementDay, parseSupplementEvent, parseWriteIntent, writeSupplement,
  type DayIntent, type DayItem,
} from './supplements-day';
import {
  DAY, dayOf, daySupplementOf, eventId, eventOf, mealId, occRevision, occurrenceOf, operationId, revision, slotKey, supplementId,
} from '@/supplements/fixture.test-helper';

const wire = <T,>(value: T): unknown => JSON.parse(JSON.stringify(value));
const item: DayItem = { supplementId, kind: 'consume', slotKey, quantity: 2, unit: 'capsule', customUnitLabel: null, declaredTime: null, revision: occRevision };
const register: DayIntent = { operation: 'register', idempotencyKey: 'supplement:1', date: DAY, items: [item] };
const created = { mode: 'created', mealId, mealAvailable: true, mealChangedElsewhere: false,
  values: { foodQuantity: 3, foodUnit: 'g', calories: 12, proteinG: null, carbsG: 0, fatG: 0.5 } } as const;

describe('day parser', () => {
  it('accepts a day and keeps missing distinct from zero (null counters, null macros)', () => {
    expect(parseSupplementDay(wire(dayOf()), DAY)).toEqual(dayOf());
    const none = dayOf({ summary: { scheduled: null, resolved: null, registered: null, partialOpen: null, skipped: null, unregistered: null, pendingContext: 0 } });
    expect(parseSupplementDay(wire(none), DAY)?.summary.scheduled).toBeNull();
    const withMeal = dayOf({ supplements: [daySupplementOf({ additional: [eventOf({ slotKey: null, nutrition: created })] })] });
    const parsed = parseSupplementDay(wire(withMeal), DAY)!;
    expect(parsed.supplements[0].additional[0].nutrition?.values).toMatchObject({ proteinG: null, carbsG: 0, fatG: 0.5 });
  });
  it.each([
    ['another date than asked', { date: '2026-12-14' }],
    ['impossible date', { date: '2026-02-30' }],
    ['counters half missing', { summary: { scheduled: 1, resolved: null, registered: 0, partialOpen: 0, skipped: 0, unregistered: 1, pendingContext: 0 } }],
    ['bad context revision', { context: { value: null, source: null, manual: null, revision: 'x' } }],
    ['manual without source', { context: { value: 'rest', source: 'session', manual: { context: 'rest', updatedAt: 'nope' }, revision: 'c'.repeat(64) } }],
    ['duplicate supplement', { supplements: [daySupplementOf(), daySupplementOf()] }],
    ['occurrence state unknown', { supplements: [daySupplementOf({ occurrences: [occurrenceOf({ state: 'done' as never })] })] }],
    ['occurrence revision not a hash', { supplements: [daySupplementOf({ occurrences: [occurrenceOf({ revision: 'zz' })] })] }],
  ])('refuses %s: unavailable, never an empty day', (_name, patch) => {
    expect(parseSupplementDay(wire({ ...dayOf(), ...patch }), DAY)).toBeUndefined();
  });
  it('refuses non-objects without throwing', () => {
    for (const bad of [null, [], 'x', 3, {}]) expect(() => parseSupplementDay(bad, DAY)).not.toThrow();
    expect(parseSupplementDay({}, DAY)).toBeUndefined();
  });
  it.each([
    ['consume without quantity', { quantity: null }],
    ['consume without unit', { unit: null }],
    ['skip with a quantity', { kind: 'skip_slot', quantity: 1 }],
    ['declared time without declared source', { declaredTime: '08:30', timeSource: 'registered_at' }],
    ['declared source without time', { timeSource: 'declared' }],
    ['bad time', { declaredTime: '25:61', timeSource: 'declared' }],
    ['impossible date', { date: '2026-13-40' }],
    ['created meal without values', { nutrition: { ...created, values: null } }],
    ['linked meal with values', { nutrition: { mode: 'linked', mealId, mealAvailable: true, mealChangedElsewhere: false, values: created.values } }],
    ['unknown nutrition mode', { nutrition: { ...created, mode: 'both' } }],
  ])('refuses an event with %s', (_name, patch) => {
    expect(parseSupplementEvent(wire(eventOf(patch as never)))).toBeUndefined();
  });
  it('an event without the `nutrition` key is not an answer (absent must not read as «none»)', () => {
    const { nutrition: _n, ...legacy } = eventOf();
    expect(parseSupplementEvent(wire(legacy))).toBeUndefined();
  });
  it('accepts a declared time and the three kinds', () => {
    expect(parseSupplementEvent(wire(eventOf({ declaredTime: '08:30', timeSource: 'declared' })))?.declaredTime).toBe('08:30');
    for (const kind of ['skip_slot', 'skip_remainder'] as const) {
      expect(parseSupplementEvent(wire(eventOf({ kind, quantity: null, unit: null })))?.kind).toBe(kind);
    }
  });
});

describe('day receipts answer what was sent', () => {
  const registered = (events = [eventOf()], patch = {}) => ({ status: 'registered', operationId, date: DAY, events: wire(events), ...patch });
  it('register: same day, same items, same nutrition mode', () => {
    expect(parseDayReceipt(registered(), register)).toMatchObject({ operation: 'register', operationId, date: DAY });
    expect(parseDayReceipt(registered(), { ...register, date: '2026-12-14' })).toBeUndefined();
    expect(parseDayReceipt(registered([eventOf({ quantity: 1 })]), register)).toBeUndefined();
    expect(parseDayReceipt(registered([]), register)).toBeUndefined();
    expect(parseDayReceipt(registered([eventOf(), eventOf({ id: mealId })]), register)).toBeUndefined();
    expect(parseDayReceipt(registered([eventOf({ operationId: mealId })]), register)).toBeUndefined();
    expect(parseDayReceipt(registered([eventOf({ voidedAt: '2026-12-15T12:00:00Z' })]), register)).toBeUndefined();
    expect(parseDayReceipt({ ...registered(), status: 'saved' }, register)).toBeUndefined();
  });
  it('register: a meal is never claimed that was not asked for, nor dropped when it was', () => {
    expect(parseDayReceipt(registered([eventOf({ nutrition: created })]), register)).toBeUndefined();
    const withCreate: DayIntent = { ...register, items: [{ ...item, nutrition: { mode: 'create' } }] };
    expect(parseDayReceipt(registered([eventOf({ nutrition: created })]), withCreate)).toBeTruthy();
    expect(parseDayReceipt(registered([eventOf()]), withCreate)).toBeUndefined();
    const withLink: DayIntent = { ...register, items: [{ ...item, nutrition: { mode: 'link', mealId } }] };
    expect(parseDayReceipt(registered([eventOf({ nutrition: { mode: 'linked', mealId, mealAvailable: true, mealChangedElsewhere: false, values: null } })]), withLink)).toBeTruthy();
    expect(parseDayReceipt(registered([eventOf({ nutrition: created })]), withLink)).toBeUndefined();
  });
  it('correct, undo and context validate their own shape', () => {
    const correct: DayIntent = { operation: 'correct', idempotencyKey: 'k', date: DAY, eventId, expectedUpdatedAt: 't', quantity: 1, declaredTime: '09:00' };
    const saved = (event = eventOf({ quantity: 1, declaredTime: '09:00', timeSource: 'declared' })) => ({ status: 'saved', event: wire(event) });
    expect(parseDayReceipt(saved(), correct)).toMatchObject({ operation: 'correct' });
    expect(parseDayReceipt(saved(eventOf({ quantity: 2 })), correct)).toBeUndefined();
    expect(parseDayReceipt(saved(eventOf({ id: mealId, quantity: 1, declaredTime: '09:00', timeSource: 'declared' })), correct)).toBeUndefined();
    const undo: DayIntent = { operation: 'undo', idempotencyKey: 'k', date: DAY, operationId, events: [{ id: eventId, updatedAt: 't' }] };
    const undone = (events = [eventOf({ voidedAt: '2026-12-15T12:00:00Z' })], removedMealIds: string[] = []) => ({ status: 'undone', operationId, date: DAY, events: wire(events), removedMealIds });
    expect(parseDayReceipt(undone(), undo)).toMatchObject({ operation: 'undo', removedMealIds: [] });
    expect(parseDayReceipt(undone([eventOf()]), undo)).toBeUndefined();
    expect(parseDayReceipt(undone([eventOf({ id: mealId, voidedAt: '2026-12-15T12:00:00Z' })]), undo)).toBeUndefined();
    expect(parseDayReceipt(undone(undefined, ['nope']), undo)).toBeUndefined();
    expect(parseDayReceipt(undone(undefined, [mealId]), undo)).toMatchObject({ removedMealIds: [mealId] });
    const context: DayIntent = { operation: 'context', idempotencyKey: 'k', date: DAY, context: 'rest', expectedUpdatedAt: null };
    const answered = (manual: unknown) => ({ status: 'saved', date: DAY, context: { value: 'rest', source: 'manual', manual, revision: 'c'.repeat(64) } });
    expect(parseDayReceipt(answered({ context: 'rest', updatedAt: '2026-12-15T11:00:00.000001Z' }), context)).toMatchObject({ operation: 'context' });
    expect(parseDayReceipt(answered({ context: 'training', updatedAt: '2026-12-15T11:00:00.000001Z' }), context)).toBeUndefined();
    expect(parseDayReceipt(answered(null), context)).toBeUndefined();
    expect(parseDayReceipt(answered(null), { ...context, context: null })).toBeTruthy();
  });
});

describe('persisted day intents', () => {
  const stamp = '2026-12-15T11:00:00.000001Z';
  const others: DayIntent[] = [
    { operation: 'correct', idempotencyKey: 'k', date: DAY, eventId, expectedUpdatedAt: stamp, quantity: 1.5, declaredTime: null },
    { operation: 'undo', idempotencyKey: 'k', date: DAY, operationId, events: [{ id: eventId, updatedAt: stamp }] },
    { operation: 'context', idempotencyKey: 'k', date: DAY, context: null, expectedUpdatedAt: stamp },
  ];
  it('round-trips through JSON, keeping the day it was created for', () => {
    for (const intent of [register, { ...register, items: [{ ...item, nutrition: { mode: 'create' as const } }] }]) expect(parseDayIntent(wire(intent))).toEqual(intent);
    for (const intent of others) expect(parseWriteIntent(wire(intent))).toEqual(intent);
  });
  it.each([
    ['impossible date', { date: '2026-02-30' }], ['no items', { items: [] }], ['21 items', { items: Array.from({ length: 21 }, () => item) }],
    ['bad key', { idempotencyKey: 'has space' }], ['unknown operation', { operation: 'wipe' }],
    ['nutrition with extra keys', { items: [{ ...item, nutrition: { mode: 'create', mealId } }] }],
    ['link without a meal id', { items: [{ ...item, nutrition: { mode: 'link' } }] }],
    ['revision not a hash', { items: [{ ...item, revision: 'abc' }] }],
  ])('refuses %s', (_name, patch) => {
    expect(parseDayIntent(wire({ ...register, ...patch }))).toBeUndefined();
  });
  it('catalogue intents still parse through the shared entry point', () => {
    const archive = { operation: 'archive', idempotencyKey: 'k', supplementId, expectedUpdatedAt: '2026-12-01T10:00:00.123456Z' };
    expect(parseWriteIntent(archive)).toEqual(archive);
    expect(parseWriteIntent({ operation: 'nope' })).toBeUndefined();
  });
});

describe('day adapter', () => {
  const client = () => {
    const read = jest.fn(async (o: { path: string; parse: (v: unknown) => unknown }) => ({ status: 'ok', data: o.parse(wire(dayOf())) }));
    const request = jest.fn(async (o: { parse: (v: unknown) => unknown }) => ({ status: 'ok', data: o.parse(null) }));
    return { read, request, api: { read, request } as unknown as MobileApiClient };
  };
  it('reads one day by its date with the strict parser (one GET)', async () => {
    const c = client();
    await fetchSupplementDay(c.api, DAY);
    expect(c.read).toHaveBeenCalledTimes(1);
    expect(c.read.mock.calls[0][0].path).toBe(`/api/mobile/v1/supplements/days/${DAY}`);
    expect(c.read.mock.calls[0][0].parse(wire(dayOf({ date: '2026-12-14' })))).toBeUndefined();
  });
  it.each([
    [register, 'POST', `/api/mobile/v1/supplements/days/${DAY}/events`, ['idempotencyKey', 'items']],
    [{ operation: 'correct', idempotencyKey: 'k', date: DAY, eventId, expectedUpdatedAt: 't', quantity: 1, declaredTime: null }, 'PATCH', `/api/mobile/v1/supplements/events/${eventId}`, ['idempotencyKey', 'expectedUpdatedAt', 'quantity', 'declaredTime']],
    [{ operation: 'undo', idempotencyKey: 'k', date: DAY, operationId, events: [{ id: eventId, updatedAt: 't' }] }, 'POST', `/api/mobile/v1/supplements/operations/${operationId}/undo`, ['idempotencyKey', 'events']],
    [{ operation: 'context', idempotencyKey: 'k', date: DAY, context: 'rest', expectedUpdatedAt: null }, 'PUT', `/api/mobile/v1/supplements/days/${DAY}/context`, ['idempotencyKey', 'context', 'expectedUpdatedAt']],
  ] as unknown as [DayIntent, string, string, string[]][])('%#: routes %s and sends only what the contract accepts (the day of correct/undo stays local)', async (intent, method, path, keys) => {
    const c = client();
    await mutateSupplementDay(c.api, intent);
    const call = c.request.mock.calls[0][0] as unknown as { method: string; path: string; body: Record<string, unknown> };
    expect(call.method).toBe(method);
    expect(call.path).toBe(path);
    expect(Object.keys(call.body).sort()).toEqual([...keys].sort());
    expect(JSON.stringify(call.body)).not.toMatch(/userId|user_id/);
  });
  it('a plain register omits `nutrition`; an explicit choice sends exactly it', async () => {
    const c = client();
    await mutateSupplementDay(c.api, { ...register, items: [{ ...item, nutrition: { mode: 'none' } }, { ...item, supplementId: eventId, nutrition: { mode: 'link', mealId } }] });
    const body = (c.request.mock.calls[0][0] as unknown as { body: { items: { nutrition?: unknown }[] } }).body;
    expect(body.items[0].nutrition).toBeUndefined();
    expect(body.items[1].nutrition).toEqual({ mode: 'link', mealId });
  });
  it('writeSupplement sends catalogue intents to the catalogue routes', async () => {
    const c = client();
    await writeSupplement(c.api, { operation: 'archive', idempotencyKey: 'k', supplementId, expectedUpdatedAt: 't' });
    expect((c.request.mock.calls[0][0] as unknown as { path: string }).path).toBe(`/api/mobile/v1/supplements/${supplementId}/archive`);
    void revision;
  });
});
