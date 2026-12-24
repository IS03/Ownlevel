import { describe, expect, it } from '@jest/globals';

import { parseMobileHomeResponse, type MobileHomeResponse } from './home';

const home: MobileHomeResponse = {
  date: '2026-09-21',
  profile: { status: 'ok', data: { displayName: 'Nacho' } },
  nutrition: {
    status: 'ok',
    data: {
      calories: 0,
      calorieTarget: 2_200,
      proteinG: 0,
      proteinTargetG: 140,
      mealCount: 0,
      waterL: null,
      waterTargetL: 3,
      energyBalanceKcal: 0,
    },
  },
  training: {
    activeSession: { status: 'ok', data: null },
    workoutStartRoutines: {
      status: 'ok',
      data: [
        {
          id: 'routine-push',
          name: 'Push',
          color: 'violet',
          exerciseCount: 6,
          setCount: 18,
        },
      ],
    },
    week: {
      status: 'ok',
      data: {
        summary: {
          weekStart: '2026-09-21',
          weekEnd: '2026-09-27',
          sessions: 0,
          sets: 0,
          minutes: 0,
          routines: {},
          muscleGroups: {},
          trainingDays: [],
        },
        todaySessions: [],
      },
    },
  },
};

describe('Mobile Home runtime parser', () => {
  it('accepts valid empty collections, null absence, and real zeroes', () => {
    expect(parseMobileHomeResponse(home)).toEqual(home);
  });

  it('reads how many meals miss a value, accepts an older server without it and rejects an impossible count', () => {
    const data = home.nutrition.status === 'ok' ? home.nutrition.data : null;
    const withMissing = (missingMeals: unknown) => ({ ...home, nutrition: { status: 'ok', data: { ...data, mealCount: 2, missingMeals } } });
    expect(parseMobileHomeResponse(withMissing({ calories: 2, proteinG: 1, carbsG: 9 }))?.nutrition)
      .toEqual({ status: 'ok', data: { ...data, mealCount: 2, missingMeals: { calories: 2, proteinG: 1 } } });
    expect(parseMobileHomeResponse(home)?.nutrition).toEqual(home.nutrition);
    for (const wrong of [null, { calories: 1 }, { calories: 3, proteinG: 0 }, { calories: -1, proteinG: 0 }]) expect(parseMobileHomeResponse(withMissing(wrong))).toBeNull();
  });

  it('reads the type of day; an older server, a new state or one without a source is unknown and never costs Home', () => {
    const dayType = (value: unknown) => parseMobileHomeResponse({ ...home, dayType: value })?.dayType;
    const unknown = { state: 'unknown', source: null };
    const known = { training: { state: 'done', source: 'workout' }, work: { state: 'off', source: 'schedule' } };
    expect(dayType({ ...known, sleep: 1 })).toEqual(known);
    expect(dayType({ training: { state: 'rest', source: 'override' }, work: unknown })).toEqual({ training: { state: 'rest', source: 'override' }, work: unknown });
    expect(parseMobileHomeResponse(home)).not.toHaveProperty('dayType');
    for (const wrong of [null, 'rest', {}, { training: { state: 'rest', source: 'none' }, work: { state: 'off', source: null } }, { training: { state: 'rest', source: 'workout' }, work: { state: 'holiday', source: 'schedule' } },
      { training: { state: 'toString', source: 'override' }, work: { state: 'off' } }]) expect(dayType(wrong)).toEqual({ training: unknown, work: unknown });
  });

  it('preserves explicit partial unavailable blocks', () => {
    expect(
      parseMobileHomeResponse({
        ...home,
        nutrition: { status: 'unavailable' },
      }),
    ).toEqual({ ...home, nutrition: { status: 'unavailable' } });
  });

  it('parses weekly routines, muscles, and workout-start routines', () => {
    const expanded = {
      ...home,
      training: {
        ...home.training,
        week: {
          status: 'ok' as const,
          data: {
            ...(home.training.week.status === 'ok'
              ? home.training.week.data
              : { summary: {}, todaySessions: [] }),
            summary: {
              ...(home.training.week.status === 'ok'
                ? home.training.week.data.summary
                : {}),
              routines: { Push: 2, Pull: 1 },
              muscleGroups: { Pecho: 18, Tríceps: 12 },
            },
          },
        },
      },
    };

    expect(parseMobileHomeResponse(expanded)).toEqual(expanded);
  });

  it('reads the last date of each muscle group; an older server or a wrong value leaves it out and never costs the week', () => {
    const data = home.training.week.status === 'ok' ? home.training.week.data : null;
    const week = (muscleLastDates?: unknown) => {
      const read = parseMobileHomeResponse({ ...home, training: { ...home.training, week: { status: 'ok', data: { ...data, ...(muscleLastDates === undefined ? {} : { muscleLastDates }) } } } })?.training.week;
      return read?.status === 'ok' ? read.data : null;
    };
    const known = { since: '2026-08-03', groups: [{ group: 'pecho', lastDate: '2026-09-20' }] };
    expect(week(known)).toEqual({ ...data, muscleLastDates: known });
    expect(week({ since: '2026-08-03', groups: [] })?.muscleLastDates).toEqual({ since: '2026-08-03', groups: [] });
    expect(week({ ...known, extra: 1, groups: [...known.groups, { group: 'antebrazo', lastDate: '2026-09-20' }] })?.muscleLastDates).toEqual(known);
    for (const wrong of [undefined, null, [], {}, { groups: [] }, { since: 'ayer', groups: [] }, { since: '2026-08-03', groups: [{ group: 'pecho', lastDate: null }] }]) expect(week(wrong)).toEqual(data);
  });

  it('preserves workout-start routines unavailable independently', () => {
    expect(
      parseMobileHomeResponse({
        ...home,
        training: {
          ...home.training,
          workoutStartRoutines: { status: 'unavailable' },
        },
      }),
    ).toEqual({
      ...home,
      training: {
        ...home.training,
        workoutStartRoutines: { status: 'unavailable' },
      },
    });
  });

  it('rejects missing or corrupted values rather than inventing zero', () => {
    expect(
      parseMobileHomeResponse({
        ...home,
        nutrition: {
          status: 'ok',
          data: {
            ...(home.nutrition.status === 'ok' ? home.nutrition.data : {}),
            calories: null,
          },
        },
      }),
    ).toBeNull();
    expect(parseMobileHomeResponse({ date: home.date })).toBeNull();
  });
});

it.each(['sand', 'stone', 'slate', 'graphite', 'future-color'])('preserves Home routine with new or unknown color %s', color => {
  const routine = home.training.workoutStartRoutines.status === 'ok' ? home.training.workoutStartRoutines.data[0] : undefined;
  const parsed = parseMobileHomeResponse({ ...home, training: { ...home.training, workoutStartRoutines: { status: 'ok', data: [{ ...routine, color }] } } });
  expect(parsed?.training.workoutStartRoutines).toEqual({ status: 'ok', data: [{ ...routine, color: color === 'future-color' ? null : color }] });
});
