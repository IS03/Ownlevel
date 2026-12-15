import { describe, expect, it } from '@jest/globals';
import type { SupplementFoodSnapshot } from '@/api/supplements';
import {
  additionalItem, consumeItem, contextText, dayRows, groupByMoment, groupItems, homeBlock, occurrenceStatus, operationEvents, parseTimeInput, pendingOf, previewMealValues,
  showContextSelector, skipItem, summaryView,
} from './day-model';
import {
  DAY, dayOf, daySupplementOf, eventOf, foodId, mealId, occRevision, occurrenceOf, operationId, revision, supplementId, version,
} from './fixture.test-helper';

const second = '52200000-0000-4000-8000-000000000002';
const slot2 = '52200000-0000-4000-8000-0000000000a2';
const two = dayOf({
  supplements: [daySupplementOf(), daySupplementOf({ id: second, name: 'Zinc', sortOrder: 1, occurrences: [occurrenceOf({ slotKey: slot2, dose: 1 })] })],
  summary: { scheduled: 2, resolved: 0, registered: 0, partialOpen: 0, skipped: 0, unregistered: 2, pendingContext: 0 },
});
const rowsOf = (day = two) => dayRows(day);

describe('rows and groups', () => {
  it('shows the scheduled and the conditional-pending takes, and hides a take that does not apply and has no facts', () => {
    const day = dayOf({ supplements: [daySupplementOf({ occurrences: [
      occurrenceOf(), occurrenceOf({ slotKey: slot2, position: 1, eligible: false, conditional: 'pending_context' }),
      occurrenceOf({ slotKey: '52200000-0000-4000-8000-0000000000a3', position: 2, eligible: false, conditional: 'not_applicable' }),
    ] })] });
    expect(dayRows(day).map(r => r.occurrence.slotKey)).toEqual([occurrenceOf().slotKey, slot2]);
  });
  it('a take that does not apply but already has an event stays visible (facts are never hidden)', () => {
    const day = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ eligible: false, conditional: 'not_applicable', state: 'registered', consumed: 2, events: [eventOf()] })] })] });
    expect(dayRows(day)).toHaveLength(1);
  });
  it('groups by moment in day order', () => {
    const day = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ moment: 'night' }), occurrenceOf({ slotKey: slot2, moment: 'morning', position: 1 })] })] });
    expect(groupByMoment(dayRows(day)).map(g => g.moment)).toEqual(['morning', 'night']);
  });
  it('a group only has eligible pending takes: partial, skipped, conditional, ineligible and archived ones never join', () => {
    const day = dayOf({ supplements: [
      daySupplementOf({ occurrences: [occurrenceOf(), occurrenceOf({ slotKey: slot2, position: 1, state: 'partial', consumed: 1, remaining: 1, events: [eventOf({ quantity: 1 })] }),
        occurrenceOf({ slotKey: '52200000-0000-4000-8000-0000000000a3', position: 2, state: 'skipped', skipEventId: eventOf().id }),
        occurrenceOf({ slotKey: '52200000-0000-4000-8000-0000000000a4', position: 3, eligible: false, conditional: 'pending_context' })] }),
      daySupplementOf({ id: second, archivedAt: '2026-12-10T00:00:00Z', sortOrder: 1, occurrences: [occurrenceOf({ slotKey: '52200000-0000-4000-8000-0000000000a5' })] }),
    ] });
    expect(pendingOf(dayRows(day)).map(r => r.occurrence.slotKey)).toEqual([occurrenceOf().slotKey]);
  });
  it('a group registers each take at its own dose, with no nutrition and its own revision (never more than 20)', () => {
    const items = groupItems(rowsOf());
    expect(items).toEqual([
      { supplementId, kind: 'consume', slotKey: occurrenceOf().slotKey, quantity: 2, unit: 'capsule', customUnitLabel: null, declaredTime: null, revision: occRevision },
      { supplementId: second, kind: 'consume', slotKey: slot2, quantity: 1, unit: 'capsule', customUnitLabel: null, declaredTime: null, revision: occRevision },
    ]);
    expect(items.every(i => i.nutrition === undefined)).toBe(true);
    const many = dayOf({ supplements: Array.from({ length: 25 }, (_, n) => daySupplementOf({ id: `52200000-0000-4000-8000-${String(n + 100).padStart(12, '0')}`, sortOrder: n })) });
    expect(groupItems(dayRows(many))).toHaveLength(20);
  });
});

describe('items', () => {
  const row = rowsOf()[0];
  it('consume keeps the usual dose, unit and revision; a nutritional choice only travels when it is not «none»', () => {
    expect(consumeItem(row, 2, null)).not.toHaveProperty('nutrition');
    expect(consumeItem(row, 2, '08:30', { mode: 'none' })).not.toHaveProperty('nutrition');
    expect(consumeItem(row, 1.5, null, { mode: 'link', mealId })).toMatchObject({ quantity: 1.5, nutrition: { mode: 'link', mealId }, revision: occRevision });
  });
  it('«Hoy no» skips the whole take; with consumption only the remainder; never over a registered one', () => {
    expect(skipItem(row)).toMatchObject({ kind: 'skip_slot', quantity: null, unit: null, declaredTime: null });
    const partial = { ...row, occurrence: occurrenceOf({ state: 'partial', consumed: 1, remaining: 1 }) };
    expect(skipItem(partial)).toMatchObject({ kind: 'skip_remainder' });
    expect(skipItem({ ...row, occurrence: occurrenceOf({ state: 'registered', consumed: 2, remaining: 0 }) })).toBeNull();
    expect(skipItem({ ...row, occurrence: occurrenceOf({ state: 'skipped' }) })).toBeNull();
  });
  it('an additional take uses the supplement revision and the unit of the version, and never exists for an archived or unconfigured one', () => {
    expect(additionalItem(daySupplementOf(), 1, null)).toMatchObject({ slotKey: null, unit: 'capsule', revision, quantity: 1 });
    expect(additionalItem(daySupplementOf({ archivedAt: '2026-12-10T00:00:00Z' }), 1, null)).toBeNull();
    expect(additionalItem(daySupplementOf({ version: null }), 1, null)).toBeNull();
  });
  it('undo collects every active event of the original operation, each with its revision, across supplements', () => {
    const a = eventOf(), b = eventOf({ id: '52200000-0000-4000-8000-0000000000e2', supplementId: second, updatedAt: '2026-12-15T11:00:00.000002Z' });
    const day = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ events: [a] })] }), daySupplementOf({ id: second, sortOrder: 1, occurrences: [occurrenceOf({ slotKey: slot2, events: [b] })],
      additional: [eventOf({ id: '52200000-0000-4000-8000-0000000000e3', operationId: '52200000-0000-4000-8000-0000000000c9' })] })] });
    expect(operationEvents(day, operationId)).toEqual([{ id: a.id, updatedAt: a.updatedAt }, { id: b.id, updatedAt: b.updatedAt }]);
  });
});

describe('summary: registered, partial, skipped and pending stay apart', () => {
  it('reads the counters; pending is not «total minus taken»', () => {
    const view = summaryView({ scheduled: 4, resolved: 3, registered: 2, partialOpen: 1, skipped: 1, unregistered: 0, pendingContext: 0 });
    expect(view.headline).toBe('2 de 4 tomas registradas');
    expect(view.details).toEqual(['1 parcial', '1 omitida', 'Sin pendientes']);
    expect(view.fraction).toBe(0.5);
  });
  it('counts a take with its remainder omitted as omitted, and says pending plainly', () => {
    const view = summaryView({ scheduled: 3, resolved: 2, registered: 1, partialOpen: 0, skipped: 0, unregistered: 1, pendingContext: 0 });
    expect(view.details).toEqual(['1 omitida', '1 pendiente']);
  });
  it('a single take uses the singular, and takes waiting on the day context are neutral, not pending', () => {
    const view = summaryView({ scheduled: 1, resolved: 1, registered: 1, partialOpen: 0, skipped: 0, unregistered: 0, pendingContext: 2 });
    expect(view.headline).toBe('1 de 1 toma registrada');
    expect(view.details).toContain('2 tomas según tu día');
    expect(view.details.join(' ')).not.toMatch(/\d+ pendiente/);
  });
  it('nothing scheduled is not 0/0: no figures, no arc', () => {
    const view = summaryView({ scheduled: null, resolved: null, registered: null, partialOpen: null, skipped: null, unregistered: null, pendingContext: 0 });
    expect(view).toEqual({ fraction: null, headline: 'Sin tomas programadas', details: [] });
    expect(view.headline).not.toMatch(/0 de 0/);
  });
  it('zero registered of some scheduled is a real 0 (a fraction of 0), different from nothing scheduled', () => {
    expect(summaryView({ scheduled: 2, resolved: 0, registered: 0, partialOpen: 0, skipped: 0, unregistered: 2, pendingContext: 0 }).fraction).toBe(0);
  });
});

describe('Inicio block', () => {
  const entry = (patch = {}) => ({ load: 'ready' as const, day: dayOf(), outdated: false, ...patch });
  it('appears once there is a supplement, with its summary', () => {
    expect(homeBlock(entry())).toMatchObject({ kind: 'summary', stale: false });
  });
  it('is absent before the first read and with no supplement at all (no placeholder)', () => {
    expect(homeBlock(undefined)).toEqual({ kind: 'hidden' });
    expect(homeBlock(entry({ day: dayOf({ supplements: [] }) }))).toEqual({ kind: 'hidden' });
    expect(homeBlock({ load: 'loading', day: null, outdated: false })).toEqual({ kind: 'hidden' });
  });
  it('disappears when the last supplement is archived and the day has no facts or context, but not when it has them', () => {
    const archived = daySupplementOf({ archivedAt: '2026-12-10T00:00:00Z', occurrences: [] });
    expect(homeBlock(entry({ day: dayOf({ supplements: [archived] }) }))).toEqual({ kind: 'hidden' });
    const withFact = daySupplementOf({ archivedAt: '2026-12-10T00:00:00Z', occurrences: [occurrenceOf({ state: 'registered', consumed: 2, events: [eventOf()] })] });
    expect(homeBlock(entry({ day: dayOf({ supplements: [withFact] }) })).kind).toBe('summary');
    const withContext = dayOf({ supplements: [archived], context: { value: 'rest', source: 'manual', manual: { context: 'rest', updatedAt: '2026-12-15T11:00:00.000001Z' }, revision: 'c'.repeat(64) } });
    expect(homeBlock(entry({ day: withContext })).kind).toBe('summary');
  });
  it('a failed read with nothing confirmed is «unavailable», never empty; with a confirmed day it keeps it marked as stale', () => {
    expect(homeBlock({ load: 'error', day: null, outdated: false })).toEqual({ kind: 'unavailable' });
    expect(homeBlock({ load: 'denied', day: null, outdated: false })).toEqual({ kind: 'unavailable' });
    expect(homeBlock(entry({ load: 'error' }))).toMatchObject({ kind: 'summary', stale: true });
    expect(homeBlock(entry({ outdated: true }))).toMatchObject({ kind: 'summary', stale: true });
  });
});

describe('context, statuses and previews', () => {
  it('unknown is not rest: the selector only shows when it matters and no real session decides the day', () => {
    expect(contextText(dayOf().context)).toBe('Sin definir');
    expect(showContextSelector(dayOf())).toBe(false);
    const conditional = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ eligible: false, conditional: 'pending_context' })] })] });
    expect(showContextSelector(conditional)).toBe(true);
    const bySession = { ...conditional, context: { value: 'training' as const, source: 'session' as const, manual: null, revision: 'c'.repeat(64) } };
    expect(showContextSelector(bySession)).toBe(false);
    expect(contextText(bySession.context)).toBe('Día de entrenamiento · por tu sesión');
    const manual = { ...conditional, context: { value: 'rest' as const, source: 'manual' as const, manual: { context: 'rest' as const, updatedAt: '2026-12-15T11:00:00.000001Z' }, revision: 'c'.repeat(64) } };
    expect(showContextSelector(manual)).toBe(true);
  });
  it('states are readable in text', () => {
    expect(occurrenceStatus(occurrenceOf())).toBe('2 cápsulas');
    expect(occurrenceStatus(occurrenceOf({ eligible: false, conditional: 'pending_context' }))).toBe('2 cápsulas · según tu día');
    expect(occurrenceStatus(occurrenceOf({ state: 'registered', consumed: 2, remaining: 0 }))).toBe('Registrado · 2 cápsulas');
    expect(occurrenceStatus(occurrenceOf({ state: 'registered', consumed: 3, remaining: 0 }))).toBe('Registrado · 3 cápsulas de 2 cápsulas');
    expect(occurrenceStatus(occurrenceOf({ state: 'partial', consumed: 1, remaining: 1 }))).toBe('Parcial · 1 cápsula de 2 cápsulas');
    expect(occurrenceStatus(occurrenceOf({ state: 'partial_remainder_skipped', consumed: 1, remaining: 1 }))).toContain('resto omitido');
    expect(occurrenceStatus(occurrenceOf({ state: 'skipped' }))).toBe('Hoy no');
  });
  it('time input: empty is no declared time; a real HH:MM is normalised; anything else is invalid', () => {
    expect(parseTimeInput('')).toBeNull();
    expect(parseTimeInput(' 8:05 ')).toBe('08:05');
    for (const bad of ['24:00', '8', '08:60', 'ab:cd', '8:5']) expect(parseTimeInput(bad)).toBeUndefined();
  });
  const food: SupplementFoodSnapshot = { foodId, name: 'Creatina', servingQuantity: 5, servingUnit: 'g', calories: 20, proteinG: null, carbsG: 0, fatG: 0.123, precision: 'label', version: 'b'.repeat(64) };
  it('the contribution preview scales the frozen snapshot with the server rounding and never invents what the food does not declare', () => {
    const values = previewMealValues(food, 2.5, 2)!;
    expect(values).toMatchObject({ foodQuantity: 5, foodUnit: 'g', calories: 20, proteinG: null, carbsG: 0, fatG: 0.12 });
    expect(previewMealValues(food, 1, 0)).toBeNull();
    expect(previewMealValues({ ...food, calories: 0 }, 1, 1)).toBeNull();
    expect(previewMealValues({ ...food, calories: 0.1 }, 1, 1)).toBeNull();
    expect(previewMealValues({ ...food, servingQuantity: 0 }, 1, 1)).toBeNull();
  });
  it('the version in the fixture stays unlinked, so a quick registration never carries nutrition', () => {
    expect(version.nutrition).toBeNull();
    expect(rowsOf()[0].supplement.version?.nutrition ?? null).toBeNull();
    expect(DAY).toBe('2026-12-15');
  });
});
