import { describe, expect, it } from '@jest/globals';
import type { SupplementFoodSnapshot } from '@/api/supplements';
import {
  additionalItem, additionalOptions, consumeItem, contextChoices, contextText, dayRows, groupByMoment, groupItems, groupPlan, homeBlock, manualChoice, occurrenceStatus, operationEvents,
  nutritionBlock, parseTimeInput, pendingOf, previewMealValues, showContextSelector, skipItem, summaryView, undoPlan,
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
  it('a group only has eligible pending takes: partial, skipped, conditional and ineligible ones never join (eligibility is the server\'s for that day)', () => {
    const day = dayOf({ supplements: [
      daySupplementOf({ occurrences: [occurrenceOf(), occurrenceOf({ slotKey: slot2, position: 1, state: 'partial', consumed: 1, remaining: 1, events: [eventOf({ quantity: 1 })] }),
        occurrenceOf({ slotKey: '52200000-0000-4000-8000-0000000000a3', position: 2, state: 'skipped', skipEventId: eventOf().id }),
        occurrenceOf({ slotKey: '52200000-0000-4000-8000-0000000000a4', position: 3, eligible: false, conditional: 'pending_context' })] }),
      daySupplementOf({ id: second, archivedAt: '2026-12-10T00:00:00Z', sortOrder: 1, occurrences: [occurrenceOf({ slotKey: '52200000-0000-4000-8000-0000000000a5' })] }),
    ] });
    // The archived supplement still had its schedule on this day (the server derived it eligible): archiving today does not rewrite the past.
    expect(pendingOf(dayRows(day)).map(r => r.occurrence.slotKey)).toEqual([occurrenceOf().slotKey, '52200000-0000-4000-8000-0000000000a5']);
    const gone = dayOf({ supplements: [daySupplementOf({ id: second, archivedAt: '2026-12-10T00:00:00Z', occurrences: [occurrenceOf({ eligible: false })] })] });
    expect(pendingOf(dayRows(gone))).toEqual([]);
  });
  it('more than 20 pending takes are never split silently: the plan says what goes now and what stays', () => {
    const many = dayOf({ supplements: Array.from({ length: 21 }, (_, n) => daySupplementOf({ id: `52200000-0000-4000-8000-${String(n + 100).padStart(12, '0')}`, sortOrder: n })) });
    const plan = groupPlan(dayRows(many));
    expect(plan).toMatchObject({ total: 21, remaining: 1 });
    expect(plan.items).toHaveLength(20);
    expect(groupPlan(rowsOf())).toMatchObject({ total: 2, remaining: 0 });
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
  it('an additional take uses the supplement revision and the unit of the version; with no version in force it needs an explicit unit', () => {
    expect(additionalItem(daySupplementOf(), 1, null)).toMatchObject({ slotKey: null, unit: 'capsule', revision, quantity: 1 });
    // A schedule archived today still counts for a day it was in force.
    expect(additionalItem(daySupplementOf({ archivedAt: '2026-12-10T00:00:00Z' }), 1, null)).toMatchObject({ unit: 'capsule' });
    expect(additionalItem(daySupplementOf({ version: null }), 1, null)).toBeNull();
    expect(additionalItem(daySupplementOf({ version: null }), 1, '08:00', undefined, { unit: 'scoop', customUnitLabel: null }))
      .toEqual({ supplementId, kind: 'consume', slotKey: null, quantity: 1, unit: 'scoop', customUnitLabel: null, declaredTime: '08:00', revision });
    // The version of the day wins over a suggestion; a linked food of a future schedule never travels with the item.
    expect(additionalItem(daySupplementOf(), 1, null, undefined, { unit: 'mg', customUnitLabel: null })?.unit).toBe('capsule');
  });
  it('an extra take is offered for active supplements (even before their first schedule) and for archived ones only where they had a schedule or the day passed', () => {
    const active = daySupplementOf({ version: null }), archivedWithPlan = daySupplementOf({ id: second, archivedAt: '2026-12-10T00:00:00Z' });
    const archivedNoPlan = daySupplementOf({ id: '52200000-0000-4000-8000-000000000003', archivedAt: '2026-12-10T00:00:00Z', version: null });
    const day = dayOf({ supplements: [active, archivedWithPlan, archivedNoPlan] });
    expect(additionalOptions(day, DAY).map(s => s.id)).toEqual([supplementId, second]);
    expect(additionalOptions(day, '2026-12-14').map(s => s.id)).toEqual([supplementId, second, archivedNoPlan.id]);
  });
  it('undo plans the whole operation, the meals it created, and flags a created meal edited elsewhere (the server refuses it)', () => {
    const created = { mode: 'created' as const, mealId, mealAvailable: true, mealChangedElsewhere: false, values: { foodQuantity: 1, foodUnit: 'g', calories: 5, proteinG: null, carbsG: null, fatG: null } };
    const day = (nutrition: typeof created) => dayOf({ supplements: [daySupplementOf({ occurrences: [], additional: [eventOf({ slotKey: null, nutrition })] })] });
    expect(undoPlan(day(created), operationId)).toMatchObject({ events: [{ id: eventOf().id }], mealIds: [mealId], mealChanged: false });
    expect(undoPlan(day({ ...created, mealChangedElsewhere: true }), operationId).mealChanged).toBe(true);
    expect(undoPlan(day({ ...created, mealAvailable: false, mealChangedElsewhere: true }), operationId).mealChanged).toBe(false);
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
    // A partial take is neither zero nor complete: the headline counts the complete ones and says so, and an open partial is never «no pending».
    expect(view.headline).toBe('2 de 4 tomas completas');
    expect(view.details).toEqual(['1 parcial por completar', '1 omitida entera']);
    expect(view.details.join(' ')).not.toMatch(/Sin pendientes/);
    expect(view.fraction).toBe(0.5);
  });
  it('a take with its remainder omitted is not a skipped take: it has consumption', () => {
    const view = summaryView({ scheduled: 3, resolved: 2, registered: 1, partialOpen: 0, skipped: 0, unregistered: 1, pendingContext: 0 });
    expect(view.details).toEqual(['1 parcial con el resto omitido', '1 sin registrar']);
    expect(view.headline).toBe('1 de 3 tomas completas');
    const all = summaryView({ scheduled: 2, resolved: 2, registered: 1, partialOpen: 0, skipped: 1, unregistered: 0, pendingContext: 0 });
    expect(all.details).toEqual(['1 omitida entera', 'Sin pendientes']);
    expect(all.headline).toBe('1 de 2 tomas registradas');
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
    // A retained EMPTY reading that could not be refreshed is not the absence of supplements.
    expect(homeBlock(entry({ load: 'error', day: dayOf({ supplements: [] }) }))).toEqual({ kind: 'unavailable' });
    expect(homeBlock(entry({ load: 'denied', day: dayOf({ supplements: [] }) }))).toEqual({ kind: 'unavailable' });
    expect(homeBlock(entry({ outdated: true, day: dayOf({ supplements: [] }) }))).toEqual({ kind: 'hidden' });
    expect(homeBlock(entry({ outdated: true }))).toMatchObject({ kind: 'summary', stale: true });
  });
});

describe('Nutrición visibility (apart from Inicio)', () => {
  const entry = (day: ReturnType<typeof dayOf>) => ({ load: 'ready' as const, day, outdated: false });
  const archived = (patch = {}) => daySupplementOf({ archivedAt: '2026-12-10T00:00:00Z', ...patch });
  it('an all-archived day keeps the way into a retroactive register when a past pauta was in force, while Inicio stays hidden', () => {
    const past = dayOf({ date: '2026-12-08', supplements: [archived()] });
    expect(homeBlock(entry(past))).toEqual({ kind: 'hidden' });
    expect(nutritionBlock(entry(past)).kind).toBe('summary');
    const gone = dayOf({ date: '2026-12-08', supplements: [archived({ occurrences: [], version: null })] });
    // A past day also admits an extra take of an archived supplement with no pauta that day.
    expect(nutritionBlock(entry(gone)).kind).toBe('summary');
  });
  it('today, with everything archived and nothing registered, is empty in both (no placeholder)', () => {
    const today = dayOf({ supplements: [archived({ occurrences: [], version: null })] });
    expect(nutritionBlock(entry(today))).toEqual({ kind: 'hidden' });
    expect(nutritionBlock(undefined)).toEqual({ kind: 'hidden' });
    expect(nutritionBlock(entry(dayOf({ supplements: [] })))).toEqual({ kind: 'hidden' });
  });
  it('failures keep saying so', () => {
    expect(nutritionBlock({ load: 'error', day: null, outdated: false })).toEqual({ kind: 'unavailable' });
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
  it('the selector follows the EFFECTIVE frequency, not the eligibility outcome: a training-only schedule made eligible by a Nutrición mark keeps it (server answers conditional: null)', () => {
    const trainingVersion = { ...version, frequency: 'training' as const };
    const day = dayOf({
      supplements: [daySupplementOf({ version: trainingVersion, occurrences: [occurrenceOf({ eligible: true, conditional: null })] })],
      context: { value: 'training', source: 'nutrition', manual: null, revision: 'c'.repeat(64) },
    });
    expect(showContextSelector(day)).toBe(true);
    // Manual rest over the mark, and removing it again.
    const manual = { ...day, context: { value: 'rest' as const, source: 'manual' as const, manual: { context: 'rest' as const, updatedAt: '2026-12-15T11:00:00.000001Z' }, revision: 'd'.repeat(64) } };
    expect(showContextSelector(manual)).toBe(true);
    expect(manualChoice(manual)).toBe('rest');
    expect(manualChoice(day)).toBe('none');
    expect(contextChoices(day)[0].label).toBe('Como en Nutrición');
    // A real session still decides, and a daily/weekday schedule never needs it.
    expect(showContextSelector({ ...day, context: { ...day.context, source: 'session' as const } })).toBe(false);
    expect(showContextSelector(dayOf())).toBe(false);
  });
  it('a Nutrición mark does not take the choice away: priority is session > manual > Nutrición, and the effective source is shown', () => {
    const conditional = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ eligible: false, conditional: 'not_applicable' })] })] });
    const gym = { ...conditional, context: { value: 'training' as const, source: 'nutrition' as const, manual: null, revision: 'c'.repeat(64) } };
    expect(showContextSelector(gym)).toBe(true);
    expect(contextText(gym.context)).toBe('Día de entrenamiento · marcado en Nutrición');
    expect(manualChoice(gym)).toBe('none');
    expect(contextChoices(gym)[0].label).toBe('Como en Nutrición');
    // A manual rest beats the Nutrición mark; going back removes only the manual choice.
    const manualRest = { ...gym, context: { value: 'rest' as const, source: 'manual' as const, manual: { context: 'rest' as const, updatedAt: '2026-12-15T11:00:00.000001Z' }, revision: 'd'.repeat(64) } };
    expect(manualChoice(manualRest)).toBe('rest');
    expect(contextText(manualRest.context)).toBe('Día de descanso · lo marcaste vos');
    expect(contextChoices(manualRest)[0]).toEqual({ value: 'none', label: 'Sin definir' });
    // With a real session the day is decided by it, and nothing is labelled rest without evidence.
    expect(showContextSelector({ ...gym, context: { ...gym.context, source: 'session' as const } })).toBe(false);
    expect(contextText({ value: null, source: null, manual: null, revision: 'c'.repeat(64) })).toBe('Sin definir');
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
  it('the contribution preview is an estimate with the server formula over the frozen snapshot and never invents what the food does not declare', () => {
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
