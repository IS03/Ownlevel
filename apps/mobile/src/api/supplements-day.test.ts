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
const target = { supplementId, slotKey, unit: 'capsule', customUnitLabel: null } as const;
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
  it('register: the consumption that came back is the one sent (unit, label, declared time) and a linked meal is the one picked', () => {
    expect(parseDayReceipt(registered([eventOf({ unit: 'mg' })]), register)).toBeUndefined();
    expect(parseDayReceipt(registered([eventOf({ customUnitLabel: 'sobre' })]), register)).toBeUndefined();
    // Sent with no time: a «declared» one never comes back; sent with one: exactly that one.
    expect(parseDayReceipt(registered([eventOf({ declaredTime: '08:30', timeSource: 'declared' })]), register)).toBeUndefined();
    const declared: DayIntent = { ...register, items: [{ ...item, declaredTime: '08:30' }] };
    expect(parseDayReceipt(registered([eventOf({ declaredTime: '08:30', timeSource: 'declared' })]), declared)).toBeTruthy();
    expect(parseDayReceipt(registered([eventOf({ declaredTime: '09:30', timeSource: 'declared' })]), declared)).toBeUndefined();
    expect(parseDayReceipt(registered([eventOf()]), declared)).toBeUndefined();
    const withLink: DayIntent = { ...register, items: [{ ...item, nutrition: { mode: 'link', mealId } }] };
    const other = '77777777-7777-4777-8777-777777777777';
    expect(parseDayReceipt(registered([eventOf({ nutrition: { mode: 'linked', mealId: other, mealAvailable: true, mealChangedElsewhere: false, values: null } })]), withLink)).toBeUndefined();
    const withCreate: DayIntent = { ...register, items: [{ ...item, nutrition: { mode: 'create' } }] };
    expect(parseDayReceipt(registered([eventOf({ nutrition: { ...created, mealId: null } })]), withCreate)).toBeUndefined();
  });
  it('register: an event of another day or the same event twice is not this answer', () => {
    expect(parseDayReceipt(registered([eventOf({ date: '2026-12-14' })]), register)).toBeUndefined();
    const two: DayIntent = { ...register, items: [item, { ...item, slotKey: null, revision }] };
    expect(parseDayReceipt(registered([eventOf(), eventOf({ slotKey: null })]), two)).toBeUndefined();
    const same: DayIntent = { ...register, items: [{ ...item, slotKey: null, revision }, { ...item, slotKey: null, revision }] };
    expect(parseDayReceipt(registered([eventOf({ slotKey: null }), eventOf({ slotKey: null })]), same)).toBeUndefined();
    expect(parseDayReceipt(registered([eventOf({ slotKey: null }), eventOf({ id: mealId, slotKey: null })]), same)).toBeTruthy();
  });
  const correct: DayIntent = { operation: 'correct', idempotencyKey: 'k', date: DAY, eventId, expectedUpdatedAt: 't', quantity: 1, declaredTime: '09:00', target };
  const saved = (event = eventOf({ quantity: 1, declaredTime: '09:00', timeSource: 'declared' })) => ({ status: 'saved', event: wire(event) });
  it('correct: the same event, the same day, the same supplement, take and unit, with what was asked', () => {
    expect(parseDayReceipt(saved(), correct)).toMatchObject({ operation: 'correct' });
    expect(parseDayReceipt(saved(eventOf({ quantity: 2 })), correct)).toBeUndefined();
    expect(parseDayReceipt(saved(eventOf({ id: mealId, quantity: 1, declaredTime: '09:00', timeSource: 'declared' })), correct)).toBeUndefined();
    const base = { quantity: 1, declaredTime: '09:00', timeSource: 'declared' } as const;
    expect(parseDayReceipt(saved(eventOf({ ...base, date: '2026-12-14' })), correct)).toBeUndefined();
    expect(parseDayReceipt(saved(eventOf({ ...base, supplementId: mealId })), correct)).toBeUndefined();
    expect(parseDayReceipt(saved(eventOf({ ...base, slotKey: null })), correct)).toBeUndefined();
    expect(parseDayReceipt(saved(eventOf({ ...base, unit: 'mg' })), correct)).toBeUndefined();
    expect(parseDayReceipt(saved(eventOf({ ...base, voidedAt: '2026-12-15T12:00:00Z' })), correct)).toBeUndefined();
  });
  // The server answers an undo with {id, updatedAt, voidedAt} per event, not the whole event.
  const undo: DayIntent = { operation: 'undo', idempotencyKey: 'k', date: DAY, operationId, events: [{ id: eventId, updatedAt: 't' }], mealIds: [mealId] };
  const gone = { id: eventId, updatedAt: '2026-12-15T12:00:00.000001Z', voidedAt: '2026-12-15T12:00:00.000001Z' };
  const undone = (events: unknown[] = [gone], removedMealIds: string[] = [], patch = {}) => ({ status: 'undone', operationId, date: DAY, events, removedMealIds, ...patch });
  it('undo: accepts the minimal events the server returns, exactly the ones asked for', () => {
    expect(parseDayReceipt(undone(), undo)).toMatchObject({ operation: 'undo', removedMealIds: [], events: [{ id: eventId, voidedAt: gone.voidedAt }] });
    expect(parseDayReceipt(undone([gone], [mealId]), undo)).toMatchObject({ removedMealIds: [mealId] });
    expect(parseDayReceipt(undone([{ ...gone, voidedAt: null }]), undo)).toBeUndefined();
    expect(parseDayReceipt(undone([{ ...gone, id: mealId }]), undo)).toBeUndefined();
    expect(parseDayReceipt(undone([]), undo)).toBeUndefined();
    expect(parseDayReceipt(undone([gone], ['nope']), undo)).toBeUndefined();
    expect(parseDayReceipt(undone([gone], [], { date: '2026-12-14' }), undo)).toBeUndefined();
    expect(parseDayReceipt(undone([gone], [], { operationId: mealId }), undo)).toBeUndefined();
  });
  it('undo: no id twice (a duplicate cannot stand in for a missing one) and no meal that this operation did not create', () => {
    const two: DayIntent = { ...undo, events: [{ id: eventId, updatedAt: 't' }, { id: mealId, updatedAt: 't' }] } as DayIntent;
    expect(parseDayReceipt(undone([gone, gone]), two)).toBeUndefined();
    expect(parseDayReceipt(undone([gone, { ...gone, id: mealId }]), two)).toBeTruthy();
    expect(parseDayReceipt(undone([gone], [mealId, mealId]), undo)).toBeUndefined();
    const stranger = '88888888-8888-4888-8888-888888888888';
    expect(parseDayReceipt(undone([gone], [stranger]), undo)).toBeUndefined();
    expect(parseDayReceipt(undone([gone], [mealId]), { ...undo, mealIds: [] } as DayIntent)).toBeUndefined();
  });
  it('context: the manual choice that was asked comes back', () => {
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
    { operation: 'correct', idempotencyKey: 'k', date: DAY, eventId, expectedUpdatedAt: stamp, quantity: 1.5, declaredTime: null, target },
    { operation: 'undo', idempotencyKey: 'k', date: DAY, operationId, events: [{ id: eventId, updatedAt: stamp }], mealIds: [mealId] },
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
  it.each([
    ['correct without its target', { ...others[0], target: undefined }],
    ['undo with the same event twice', { ...others[1], events: [{ id: eventId, updatedAt: stamp }, { id: eventId, updatedAt: stamp }] }],
    ['undo with a bad meal id', { ...others[1], mealIds: ['nope'] }],
  ])('refuses %s', (_name, intent) => {
    expect(parseDayIntent(wire(intent))).toBeUndefined();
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
    [{ operation: 'correct', idempotencyKey: 'k', date: DAY, eventId, expectedUpdatedAt: 't', quantity: 1, declaredTime: null, target }, 'PATCH', `/api/mobile/v1/supplements/events/${eventId}`, ['idempotencyKey', 'expectedUpdatedAt', 'quantity', 'declaredTime']],
    [{ operation: 'undo', idempotencyKey: 'k', date: DAY, operationId, events: [{ id: eventId, updatedAt: 't' }], mealIds: [] }, 'POST', `/api/mobile/v1/supplements/operations/${operationId}/undo`, ['idempotencyKey', 'events']],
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
