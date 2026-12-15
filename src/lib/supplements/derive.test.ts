import { describe, expect, it } from 'vitest';
import {
  deriveSupplementDay,
  isSlotEligible,
  pendingGroup,
  type ContextValue,
  type RawDaySupplement,
  type RawSupplementDay,
  type RawSupplementEvent,
  type RawVersion,
  type SupplementFrequency,
  type SupplementUnit,
} from './derive';

// 2026-12-14 is a Monday, 2026-12-15 a Tuesday.
const MONDAY = '2026-12-14';
const TUESDAY = '2026-12-15';

let seq = 0;
function ev(over: Partial<RawSupplementEvent> & Pick<RawSupplementEvent, 'supplementId'>): RawSupplementEvent {
  seq += 1;
  return {
    id: `e${seq}`,
    date: MONDAY,
    kind: 'consume',
    slotKey: null,
    scheduleVersionId: 'v1',
    quantity: 1,
    unit: 'capsule',
    customUnitLabel: null,
    declaredTime: null,
    timeSource: 'unknown',
    context: { value: null, source: null },
    operationId: `op${seq}`,
    voidedAt: null,
    createdAt: '2026-12-14T10:00:00Z',
    updatedAt: '2026-12-14T10:00:00Z',
    ...over,
  };
}

function version(over: Partial<RawVersion> = {}): RawVersion {
  return {
    id: 'v1',
    effectiveFrom: '2026-12-01',
    effectiveTo: null,
    frequency: 'daily',
    weekdays: null,
    unit: 'capsule',
    customUnitLabel: null,
    equivalence: null,
    slots: [
      { slotKey: 's1', moment: 'midday', localTime: null, dose: 1, position: 0 },
      { slotKey: 's2', moment: 'dinner', localTime: null, dose: 1, position: 1 },
    ],
    ...over,
  };
}

function supp(over: Partial<RawDaySupplement> = {}): RawDaySupplement {
  return {
    id: 'omega',
    name: 'Omega-3',
    iconKey: 'pill',
    sortOrder: 0,
    archivedAt: null,
    updatedAt: '2026-12-01T00:00:00Z',
    scheduleRevision: 'r0',
    version: version(),
    slotRevisions: { s1: 'rev1', s2: 'rev2' },
    events: [],
    ...over,
  };
}

function day(
  supplements: RawDaySupplement[],
  opts: { date?: string; context?: ContextValue } = {},
): RawSupplementDay {
  return {
    date: opts.date ?? MONDAY,
    today: opts.date ?? MONDAY,
    context: { value: opts.context ?? null, source: null, manual: null, revision: 'c0' },
    supplements,
  };
}

describe('deriveSupplementDay', () => {
  it('derives two slots per day for a daily supplement', () => {
    const d = deriveSupplementDay(
      day([supp({ events: [ev({ supplementId: 'omega', slotKey: 's1' })] })]),
    );
    const occ = d.supplements[0].occurrences;
    expect(occ.map((o) => [o.slotKey, o.state])).toEqual([
      ['s1', 'registered'],
      ['s2', 'unregistered'],
    ]);
    expect(occ[1].remaining).toBe(1);
    expect(d.summary).toEqual({
      scheduled: 2,
      resolved: 1,
      registered: 1,
      partialOpen: 0,
      skipped: 0,
      unregistered: 1,
      pendingContext: 0,
    });
  });

  it('handles partial and partial with remainder skipped', () => {
    const v = version({ slots: [{ slotKey: 's1', moment: 'morning', localTime: null, dose: 3, position: 0 }] });
    const partial = deriveSupplementDay(
      day([supp({ version: v, events: [ev({ supplementId: 'omega', slotKey: 's1', quantity: 1 })] })]),
    );
    expect(partial.supplements[0].occurrences[0].state).toBe('partial');
    expect(partial.supplements[0].occurrences[0].remaining).toBe(2);
    expect(partial.summary.partialOpen).toBe(1);
    expect(partial.summary.resolved).toBe(0);

    const skipped = deriveSupplementDay(
      day([
        supp({
          version: v,
          events: [
            ev({ supplementId: 'omega', slotKey: 's1', quantity: 1 }),
            ev({ supplementId: 'omega', slotKey: 's1', kind: 'skip_remainder', quantity: null }),
          ],
        }),
      ]),
    );
    expect(skipped.supplements[0].occurrences[0].state).toBe('partial_remainder_skipped');
    expect(skipped.summary.resolved).toBe(1);
    expect(skipped.summary.partialOpen).toBe(0);
  });

  it('shows real consumed value when dose is exceeded', () => {
    const d = deriveSupplementDay(
      day([supp({ events: [ev({ supplementId: 'omega', slotKey: 's1', quantity: 2.5 })] })]),
    );
    const o = d.supplements[0].occurrences[0];
    expect(o.state).toBe('registered');
    expect(o.consumed).toBe(2.5);
    expect(o.remaining).toBe(0);
  });

  it('keeps additional (slotKey null) events apart from slots', () => {
    const extra = ev({ supplementId: 'omega', slotKey: null, quantity: 2 });
    const d = deriveSupplementDay(day([supp({ events: [extra] })]));
    expect(d.supplements[0].additional).toEqual([extra]);
    expect(d.supplements[0].occurrences.every((o) => o.state === 'unregistered')).toBe(true);
    expect(d.supplements[0].consumedByUnit).toEqual([{ unit: 'capsule', customUnitLabel: null, quantity: 2 }]);
  });

  it('treats "Hoy no" as skipped (known zero)', () => {
    const skip = ev({ supplementId: 'omega', slotKey: 's2', kind: 'skip_slot', quantity: null });
    const d = deriveSupplementDay(day([supp({ events: [skip] })]));
    const o = d.supplements[0].occurrences[1];
    expect(o.state).toBe('skipped');
    expect(o.skipEventId).toBe(skip.id);
    expect(o.consumed).toBe(0);
    expect(d.summary.skipped).toBe(1);
    expect(d.summary.resolved).toBe(1);
    expect(d.summary.unregistered).toBe(1);
  });

  it('walks unknown context -> pending_context -> manual rest', () => {
    const v = version({ frequency: 'rest' });
    const unknown = deriveSupplementDay(day([supp({ version: v })], { context: null }));
    expect(unknown.supplements[0].occurrences.every((o) => !o.eligible && o.conditional === 'pending_context')).toBe(
      true,
    );
    expect(unknown.summary).toEqual({
      scheduled: null,
      resolved: null,
      registered: null,
      partialOpen: null,
      skipped: null,
      unregistered: null,
      pendingContext: 2,
    });
    expect(pendingGroup(unknown, 'midday')).toEqual([]);

    const rest = deriveSupplementDay(day([supp({ version: v })], { context: 'rest' }));
    expect(rest.supplements[0].occurrences.every((o) => o.eligible && o.conditional === null)).toBe(true);
    expect(rest.summary.scheduled).toBe(2);
    expect(rest.summary.pendingContext).toBe(0);

    const training = deriveSupplementDay(day([supp({ version: v })], { context: 'training' }));
    expect(training.supplements[0].occurrences.every((o) => !o.eligible && o.conditional === 'not_applicable')).toBe(
      true,
    );
    expect(training.summary.scheduled).toBeNull();
  });

  it('keeps events of a training slot when context became unknown, as additional', () => {
    const e = ev({ supplementId: 'omega', slotKey: 's1' });
    const d = deriveSupplementDay(
      day([supp({ version: version({ frequency: 'training' }), events: [e] })], { context: null }),
    );
    const o = d.supplements[0].occurrences[0];
    expect(o.eligible).toBe(false);
    expect(o.countsAsAdditional).toBe(true);
    expect(o.events).toEqual([e]);
    expect(o.state).toBe('registered');
    expect(d.supplements[0].occurrences[1].countsAsAdditional).toBe(false);
    expect(d.summary.scheduled).toBeNull();
  });

  it('applies the weekdays mask (Monday only)', () => {
    const v = version({ frequency: 'weekdays', weekdays: 0b0000001 });
    expect(isSlotEligible(v, MONDAY, null)).toEqual({ eligible: true, conditional: null });
    expect(isSlotEligible(v, TUESDAY, null)).toEqual({ eligible: false, conditional: null });
    expect(isSlotEligible(version({ frequency: 'weekdays', weekdays: 0b1000000 }), '2026-12-20', null).eligible).toBe(
      true,
    );
    const mon = deriveSupplementDay(day([supp({ version: v })], { date: MONDAY }));
    expect(mon.summary.scheduled).toBe(2);
    const tue = deriveSupplementDay(day([supp({ version: v })], { date: TUESDAY }));
    expect(tue.summary.scheduled).toBeNull();
  });

  it('never schedules occasional supplements', () => {
    const d = deriveSupplementDay(day([supp({ version: version({ frequency: 'occasional' }) })], { context: 'training' }));
    expect(d.supplements[0].occurrences.every((o) => !o.eligible && o.conditional === null)).toBe(true);
    expect(d.summary.scheduled).toBeNull();
    expect(d.summary.pendingContext).toBe(0);
  });

  it('handles supplements without version', () => {
    const d = deriveSupplementDay(day([supp({ version: null })]));
    expect(d.supplements[0].occurrences).toEqual([]);
    expect(d.summary.scheduled).toBeNull();
    expect(d.summary.unregistered).toBeNull();
    expect(d.summary.pendingContext).toBe(0);
  });

  it('sums decimals exactly', () => {
    const v = version({ slots: [{ slotKey: 's1', moment: 'morning', localTime: null, dose: 0.3, position: 0 }] });
    const d = deriveSupplementDay(
      day([
        supp({
          version: v,
          events: [
            ev({ supplementId: 'omega', slotKey: 's1', quantity: 0.1 }),
            ev({ supplementId: 'omega', slotKey: 's1', quantity: 0.2 }),
          ],
        }),
      ]),
    );
    const o = d.supplements[0].occurrences[0];
    expect(o.consumed).toBe(0.3);
    expect(o.state).toBe('registered');

    const e2 = deriveSupplementDay(
      day([
        supp({
          version: null,
          events: [
            ev({ supplementId: 'omega', quantity: 1.3333 }),
            ev({ supplementId: 'omega', quantity: 1.3333 }),
          ],
        }),
      ]),
    );
    expect(e2.supplements[0].consumedByUnit[0].quantity).toBe(2.6666);
  });

  it('separates consumedByUnit by unit and custom label', () => {
    const units: Array<[SupplementUnit, string | null, number]> = [
      ['capsule', null, 1],
      ['g', null, 5],
      ['custom', 'gummy', 2],
      ['custom', 'puff', 3],
      ['capsule', null, 1],
    ];
    const d = deriveSupplementDay(
      day([
        supp({
          version: null,
          events: units.map(([unit, label, q]) =>
            ev({ supplementId: 'omega', unit, customUnitLabel: label, quantity: q }),
          ),
        }),
      ]),
    );
    expect(d.supplements[0].consumedByUnit).toEqual([
      { unit: 'capsule', customUnitLabel: null, quantity: 2 },
      { unit: 'g', customUnitLabel: null, quantity: 5 },
      { unit: 'custom', customUnitLabel: 'gummy', quantity: 2 },
      { unit: 'custom', customUnitLabel: 'puff', quantity: 3 },
    ]);
  });

  it('does not mutate input and keeps supplement order', () => {
    const raw = day([supp({ id: 'b', sortOrder: 2 }), supp({ id: 'a', sortOrder: 1 })]);
    const copy = structuredClone(raw);
    const d = deriveSupplementDay(raw);
    expect(raw).toEqual(copy);
    expect(d.supplements.map((s) => s.id)).toEqual(['b', 'a']);
  });
});

describe('pendingGroup', () => {
  it('returns only eligible unregistered occurrences for the moment, with revisions', () => {
    const freq = (f: SupplementFrequency) => version({ frequency: f });
    const d = deriveSupplementDay(
      day(
        [
          supp({ id: 'omega' }),
          supp({
            id: 'part',
            version: version({ slots: [{ slotKey: 'p1', moment: 'midday', localTime: null, dose: 2, position: 0 }] }),
            slotRevisions: { p1: 'rp' },
            events: [ev({ supplementId: 'part', slotKey: 'p1', quantity: 1 })],
          }),
          supp({
            id: 'skip',
            version: version({ slots: [{ slotKey: 'k1', moment: 'midday', localTime: null, dose: 1, position: 0 }] }),
            slotRevisions: { k1: 'rk' },
            events: [ev({ supplementId: 'skip', slotKey: 'k1', kind: 'skip_slot', quantity: null })],
          }),
          supp({ id: 'cond', version: freq('training'), slotRevisions: { s1: 'rc1', s2: 'rc2' } }),
        ],
        { context: null },
      ),
    );
    expect(pendingGroup(d, 'midday')).toEqual([
      { supplementId: 'omega', slotKey: 's1', quantity: 1, unit: 'capsule', customUnitLabel: null, revision: 'rev1' },
    ]);
    expect(pendingGroup(d, 'dinner').map((p) => p.slotKey)).toEqual(['s2']);
    expect(pendingGroup(d, 'night')).toEqual([]);
  });
});
