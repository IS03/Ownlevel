import { describe, expect, it } from '@jest/globals';
import { defaultNoticePreferences } from './notice-preferences';
import { MUSCLES, muscleRemindersCategory } from './muscle-reminders';

const TODAY = '2026-11-25', NOW = Date.parse('2026-11-25T11:00:00Z');
const plan = (groups: string[], muscles: Record<string, string | null> | undefined, enabled = true) => muscleRemindersCategory.plan({
  preferences: { ...defaultNoticePreferences, reminders: { [MUSCLES]: { enabled, hour: 18, minute: 0, afterDays: 7, groups } } as never, ...(muscles ? { facts: { muscles } } : {}) },
  now: NOW, today: TODAY,
}).map(item => item.id);

// #785: only the chosen groups count; a group out of the choice never plans the reminder, however long it waited.
describe('Grupos musculares reminders (#785)', () => {
  const facts = { cardio: '2026-10-01', abdomen: '2026-11-25', pecho: '2026-11-15' };
  it('a long-due group that is not chosen plans nothing', () => {
    expect(plan(['abdomen'], facts)).toEqual([]);
  });
  it('the same group, once chosen, plans from today', () => {
    expect(plan(['abdomen', 'cardio'], facts)[0]).toBe('muscles.2026-11-25');
  });
  it('another chosen group that is due can remind without cardio', () => {
    expect(plan(['pecho'], facts)[0]).toBe('muscles.2026-11-25');
    expect(plan(['abdomen'], { abdomen: '2026-11-20' })[0]).toBe('muscles.2026-11-27');
  });
  it('nothing chosen, switched off, no reading, or a group the reading did not include: nothing planned', () => {
    expect(plan([], facts)).toEqual([]);
    expect(plan(['cardio'], facts, false)).toEqual([]);
    expect(plan(['cardio'], undefined)).toEqual([]);
    expect(plan(['espalda'], facts)).toEqual([]);
  });
  it('a chosen group read as never trained is due today', () => {
    expect(plan(['espalda'], { espalda: null })[0]).toBe('muscles.2026-11-25');
  });
});
