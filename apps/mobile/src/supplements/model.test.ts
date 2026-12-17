import { describe, expect, it } from '@jest/globals';
import {
  activeSupplements, addDays, archivedSupplements, baseVersionFor, draftBaseFor, currentVersion, formatDisplayDate, parseDisplayDate, replacedVersions, sameSchedule, versionAt, dailyTotalText, doseText, emptyScheduleDraft, equivalenceText, newSupplementDraft, parseAmount,
  scheduleDraftFrom, scheduleSummary, toggleWeekday, unitOptionLabel, validateScheduleDraft, validateSupplementDraft, weekdaysText,
} from './model';
import { catalog, foodId, supplement, version } from './fixture.test-helper';

const today = '2026-12-15';
const valid = () => ({ ...newSupplementDraft(today), name: '  Creatina   mono ' });

describe('supplement form model', () => {
  it('keeps unit symbols as written, so µg never reads like mg', () => {
    expect((['g', 'mg', 'mcg', 'ml'] as const).map(unitOptionLabel)).toEqual(['g', 'mg', 'µg', 'ml']);
    expect((['capsule', 'iu', 'custom'] as const).map(unitOptionLabel)).toEqual(['Cápsulas', 'UI', 'Otra']);
  });
  it('parses amounts like the contract: > 0, ≤ 1.000.000, up to 4 decimals, comma or dot', () => {
    expect(parseAmount('1,5')).toBe(1.5);
    expect(parseAmount('0.0001')).toBe(0.0001);
    expect(parseAmount('1000000')).toBe(1_000_000);
    for (const bad of ['', '0', '0,0', '-1', '1,00001', '1000000,1', 'abc', '1,2,3', ' ']) expect(parseAmount(bad)).toBeNull();
  });
  it('validates the name (trimmed, collapsed, 1–80) and the date (not in the past)', () => {
    expect(validateSupplementDraft(valid(), today).fields?.name).toBe('Creatina mono');
    expect(validateSupplementDraft({ ...valid(), name: '   ' }, today).errors.name).toBeDefined();
    expect(validateSupplementDraft({ ...valid(), name: 'x'.repeat(81) }, today).fields).toBeUndefined();
    expect(validateSupplementDraft({ ...valid(), effectiveFrom: '2026-12-14' }, today).errors.effectiveFrom).toBeDefined();
    expect(validateSupplementDraft({ ...valid(), effectiveFrom: '2026-12-16' }, today).fields?.effectiveFrom).toBe('2026-12-16');
  });
  it('validates frequency, weekdays and slots', () => {
    const d = emptyScheduleDraft();
    expect(validateScheduleDraft({ ...d, frequency: 'weekdays', weekdays: 0 }).errors.weekdays).toBeDefined();
    expect(validateScheduleDraft({ ...d, frequency: 'weekdays', weekdays: 0b1000001 }).schedule).toMatchObject({ frequency: 'weekdays', weekdays: 65 });
    expect(validateScheduleDraft({ ...d, frequency: 'daily', weekdays: 5 }).schedule?.weekdays).toBeNull();
    expect(validateScheduleDraft({ ...d, slots: [] }).errors.slots).toBeDefined();
    expect(validateScheduleDraft({ ...d, frequency: 'occasional', slots: [] }).schedule?.slots).toEqual([]);
    expect(validateScheduleDraft({ ...d, slots: Array.from({ length: 13 }, (_, i) => ({ ...d.slots[0], id: `s${i}` })) }).errors.slots).toBeDefined();
    const slot = d.slots[0];
    expect(validateScheduleDraft({ ...d, slots: [{ ...slot, dose: '0' }] }).errors.doses[slot.id]).toBeDefined();
    expect(validateScheduleDraft({ ...d, slots: [{ ...slot, localTime: '8:30' }] }).errors.times[slot.id]).toBeDefined();
    expect(validateScheduleDraft({ ...d, slots: [{ ...slot, localTime: '08:30', dose: '1,25' }] }).schedule?.slots).toEqual([{ slotKey: null, moment: 'morning', localTime: '08:30', dose: 1.25 }]);
  });
  it('validates units, custom label and equivalence', () => {
    const d = emptyScheduleDraft();
    expect(validateScheduleDraft({ ...d, unit: 'custom', customUnitLabel: ' ' }).errors.customUnitLabel).toBeDefined();
    expect(validateScheduleDraft({ ...d, unit: 'custom', customUnitLabel: 'x'.repeat(25) }).errors.customUnitLabel).toBeDefined();
    expect(validateScheduleDraft({ ...d, unit: 'custom', customUnitLabel: ' sobre  ' }).schedule).toMatchObject({ unit: 'custom', customUnitLabel: 'sobre' });
    expect(validateScheduleDraft({ ...d, unit: 'g', customUnitLabel: 'ignored' }).schedule?.customUnitLabel).toBeNull();
    expect(validateScheduleDraft({ ...d, equivalenceOn: true, equivalenceQuantity: '' }).errors.equivalence).toBeDefined();
    expect(validateScheduleDraft({ ...d, unit: 'mg', equivalenceOn: true, equivalenceQuantity: '5', equivalenceUnit: 'mg' }).errors.equivalence).toBeDefined();
    expect(validateScheduleDraft({ ...d, equivalenceOn: true, equivalenceQuantity: '500', equivalenceUnit: 'mg' }).schedule?.equivalence).toEqual({ quantity: 500, unit: 'mg' });
    expect(validateScheduleDraft({ ...d, equivalenceOn: false, equivalenceQuantity: '9' }).schedule?.equivalence).toBeNull();
  });
  it('nutrition: none removes explicitly, a chosen food needs its explicit factor, keep needs the same unit and label', () => {
    const d = emptyScheduleDraft();
    expect(validateScheduleDraft(d).schedule?.nutrition).toBeNull();
    const food = { foodId, name: 'Creatina', servingUnit: 'g', version: 'b'.repeat(64) };
    expect(validateScheduleDraft({ ...d, nutrition: { mode: 'food', food, quantityPerUnit: '' } }).errors.nutrition).toBeDefined();
    expect(validateScheduleDraft({ ...d, nutrition: { mode: 'food', food, quantityPerUnit: '2,5' } }).schedule?.nutrition).toEqual({ foodId, foodVersion: 'b'.repeat(64), quantityPerUnit: 2.5 });
    const withFood = { ...version, nutrition: { food: { ...food, servingQuantity: 5, calories: 10, proteinG: null, carbsG: null, fatG: null, precision: null }, quantityPerUnit: 1.5 } };
    const kept = scheduleDraftFrom(withFood);
    expect(kept.nutrition.mode).toBe('keep');
    expect(validateScheduleDraft(kept).schedule?.nutrition).toEqual({ keep: true });
    expect(validateScheduleDraft({ ...kept, unit: 'tablet' }).errors.nutrition).toBeDefined();
    expect(validateScheduleDraft({ ...kept, unit: 'custom', customUnitLabel: 'sobre' }).errors.nutrition).toBeDefined();
    expect(validateScheduleDraft({ ...kept, nutrition: { mode: 'none' } }).schedule?.nutrition).toBeNull();
  });
  it('an existing schedule keeps its slot keys so history continues', () => {
    const draft = scheduleDraftFrom(version);
    expect(draft.slots[0]).toMatchObject({ slotKey: version.slots[0].slotKey, dose: '2', localTime: '08:30' });
    expect(validateScheduleDraft(draft).schedule?.slots[0].slotKey).toBe(version.slots[0].slotKey);
  });
  it('formats doses, equivalence, weekdays and summaries in Argentine Spanish', () => {
    expect(doseText(1, 'capsule', null)).toBe('1 cápsula');
    expect(doseText(1.5, 'scoop', null)).toBe('1,5 scoops');
    expect(doseText(2, 'custom', 'sobre')).toBe('2 sobre');
    expect(equivalenceText({ quantity: 500, unit: 'mg' }, 'capsule', null)).toBe('1 cápsula = 500 mg');
    expect(weekdaysText(0b0011111)).toBe('Lun, Mar, Mié, Jue, Vie');
    expect(weekdaysText(127)).toBe('Todos los días');
    expect(toggleWeekday(0b0000001, 0)).toBe(0);
    expect(scheduleSummary(version)).toBe('Todos los días · 1 toma');
    expect(dailyTotalText(version)).toBeNull();
    expect(dailyTotalText({ ...version, slots: [...version.slots, { ...version.slots[0], slotKey: foodId, position: 1, dose: 1 }] })).toBe('3 cápsulas por día');
  });
  it('orders active supplements, separates archived and picks the version in force', () => {
    const later = { ...supplement, id: '52200000-0000-4000-8000-000000000002', sortOrder: 1, name: 'Zinc' };
    const archived = { ...supplement, id: '52200000-0000-4000-8000-000000000003', archivedAt: '2026-12-10T00:00:00Z' };
    const c = { ...catalog, supplements: [later, archived, supplement] };
    expect(activeSupplements(c).map(s => s.name)).toEqual(['Magnesio', 'Zinc']);
    expect(archivedSupplements(c)).toEqual([archived]);
    const future = { ...version, id: '52200000-0000-4000-8000-0000000000b2', effectiveFrom: '2026-12-20' };
    expect(currentVersion({ ...supplement, versions: [{ ...version, effectiveTo: '2026-12-20' }, future] }, today)?.id).toBe(version.id);
    expect(currentVersion({ ...supplement, versions: [future] }, today)?.id).toBe(future.id);
  });
});

describe('versions by effective date', () => {
  const future = { ...version, id: '52200000-0000-4000-8000-0000000000b2', effectiveFrom: '2026-12-20', unit: 'scoop' as const };
  const s = { ...supplement, versions: [{ ...version, effectiveTo: '2026-12-20' }, future] };
  it('resolves the version in force on the date, including scheduled ones', () => {
    expect(versionAt(s, '2026-12-16')?.id).toBe(version.id);
    expect(versionAt(s, '2026-12-19')?.id).toBe(version.id);
    expect(versionAt(s, '2026-12-20')?.id).toBe(future.id);
    expect(versionAt(s, '2027-03-01')?.id).toBe(future.id);
    expect(versionAt(s, '2026-11-01')).toBeNull();
    expect(baseVersionFor(s, '2026-12-25', today)?.unit).toBe('scoop');
    expect(baseVersionFor(s, '2026-11-01', today)?.id).toBe(version.id);
  });
  it('lists the scheduled versions a change would replace', () => {
    expect(replacedVersions(s, '2026-12-16').map(v => v.id)).toEqual([future.id]);
    expect(replacedVersions(s, '2026-12-20')).toEqual([]);
  });
  it('parses typed dates strictly and never throws', () => {
    expect(parseDisplayDate('20/12/2026')).toBe('2026-12-20');
    for (const bad of ['', '31/02/2026', '2026-12-20', '1/1/2026', '99/99/9999', 'ab/cd/efgh']) expect(parseDisplayDate(bad)).toBeNull();
    expect(formatDisplayDate('2026-12-20')).toBe('20/12/2026');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('detects an untouched draft', () => {
    expect(sameSchedule(scheduleDraftFrom(version), scheduleDraftFrom(version))).toBe(true);
    expect(sameSchedule(scheduleDraftFrom(version), { ...scheduleDraftFrom(version), unit: 'g' })).toBe(false);
  });
  it('with no version in force that day the current one is only a template: the food link is not carried', () => {
    const linked = { ...version, nutrition: { food: { foodId: '1', name: 'X', servingQuantity: 1, servingUnit: 'g', calories: 1, proteinG: null, carbsG: null, fatG: null, precision: null, version: 'v' }, quantityPerUnit: 2 } };
    const firstLater = { ...supplement, versions: [{ ...linked, effectiveFrom: '2026-12-20' }] };
    const before = draftBaseFor(firstLater, '2026-12-16', today);
    expect(before.effective).toBe(false);
    expect(before.draft.nutrition).toEqual({ mode: 'none' });
    expect(before.draft.slots.length).toBe(linked.slots.length);
    const inForce = draftBaseFor(firstLater, '2026-12-21', today);
    expect(inForce.effective).toBe(true);
    expect(inForce.draft.nutrition.mode).toBe('keep');
  });
});
