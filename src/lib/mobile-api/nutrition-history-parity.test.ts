import { describe, expect, it } from 'vitest';
import {
  balanceMatch, buildNutritionHistoryGroups, dayMacroSplit, defaultNutritionGrouping, pairsByPosition, tallyNutritionDays, targetMatch, summarizeNutritionRows,
} from '../../../apps/mobile/src/progress/nutrition-history-model';
import { NUTRITION_MATCH_TOLERANCE } from '../nutrition/match';
import { buildMobileNutritionReport } from './nutrition-report';
import {
  resolveNutritionReportRange, type NutritionReportDayLogFact, type NutritionReportMealFact,
} from '../nutrition/reports-core';
import type { ReportQuery } from './nutrition-report-contract';

const today = '2026-10-04';

function log(date: string, overrides: Partial<NutritionReportDayLogFact> = {}): NutritionReportDayLogFact {
  return {
    id: date,
    log_date: date,
    total_calories_consumed: 1600,
    total_protein_g: 100,
    total_carbs_g: 80,
    total_fat_g: 50,
    nutrition_target_kcal_snapshot: 1800,
    protein_target_g_snapshot: 100,
    water_target_l_snapshot: null,
    estimated_expenditure_kcal_snapshot: 2000,
    delta_vs_nutrition_target: -200,
    energy_balance_kcal: -400,
    water_l: null,
    mate_l: null,
    steps: null,
    work_effective_snapshot: null,
    gym_effective_snapshot: null,
    gym_source_snapshot: null,
    nutrition_goal_period_id: null,
    nutrition_plan_period_id: null,
    goal_type_snapshot: 'maintain',
    ...overrides,
  };
}

function meal(date: string, overrides: Partial<NutritionReportMealFact> = {}): NutritionReportMealFact {
  return {
    day_log_id: date,
    entry_kind: 'meal',
    final_calories: 1600,
    final_protein_g: 100,
    final_carbs_g: 80,
    final_fat_g: 50,
    source_type: 'manual',
    deleted_at: null,
    ...overrides,
  };
}

const facts = {
  dayLogs: [
    log('2026-09-28', { delta_vs_nutrition_target: 0, energy_balance_kcal: 0 }),
    log('2026-09-29', {
      total_calories_consumed: 1500, total_protein_g: 80, total_carbs_g: 100, total_fat_g: 40,
      nutrition_target_kcal_snapshot: 1700, protein_target_g_snapshot: 90, delta_vs_nutrition_target: -200,
      estimated_expenditure_kcal_snapshot: 2000, energy_balance_kcal: -500, goal_type_snapshot: 'lose',
    }),
    log('2026-09-30', {
      total_calories_consumed: 1800, total_protein_g: 85, total_carbs_g: 60, total_fat_g: 20,
      nutrition_target_kcal_snapshot: 2000, delta_vs_nutrition_target: 0.25,
      estimated_expenditure_kcal_snapshot: 2100, energy_balance_kcal: -300, goal_type_snapshot: 'gain',
    }),
    log('2026-10-01', {
      total_calories_consumed: 2000, total_protein_g: 100, total_carbs_g: 0, total_fat_g: 0,
      nutrition_target_kcal_snapshot: 1800, protein_target_g_snapshot: 100, delta_vs_nutrition_target: 200,
      estimated_expenditure_kcal_snapshot: 2000, energy_balance_kcal: 0,
    }),
    log('2026-10-02', {
      total_calories_consumed: 1200, total_protein_g: 0, total_carbs_g: 0, total_fat_g: 0,
      nutrition_target_kcal_snapshot: null, protein_target_g_snapshot: null, delta_vs_nutrition_target: null,
      estimated_expenditure_kcal_snapshot: 1700, energy_balance_kcal: -500,
    }),
    log('2026-10-03'),
    log(today, {
      total_calories_consumed: 9000, total_protein_g: 900, total_carbs_g: 900, total_fat_g: 900,
      nutrition_target_kcal_snapshot: 1, protein_target_g_snapshot: 1, delta_vs_nutrition_target: 8999,
      estimated_expenditure_kcal_snapshot: 1, energy_balance_kcal: 8999,
    }),
  ],
  meals: [
    meal('2026-09-28'),
    meal('2026-09-29'),
    meal('2026-09-30', { final_calories: 1800, final_protein_g: 85, final_carbs_g: 60, final_fat_g: 15 }),
    meal('2026-09-30', { final_calories: null, final_protein_g: null, final_carbs_g: null, final_fat_g: 5 }),
    meal('2026-10-01', { final_calories: 2000, final_carbs_g: 0, final_fat_g: 0 }),
    meal('2026-10-02', { final_calories: 1200, final_protein_g: null, final_carbs_g: 0, final_fat_g: 0 }),
    meal(today, { final_calories: 9000, final_protein_g: 900, final_carbs_g: 900, final_fat_g: 900 }),
  ],
  workouts: [],
  goalNames: new Map<string, string>(),
};

function serverReport(query: ReportQuery = { period: 'custom', from: '2026-09-28', to: today }, source = facts) {
  const range = resolveNutritionReportRange(query, today);
  return buildMobileNutritionReport(query, range, today, source);
}

describe('nutrition local history summaries', () => {
  it('matches server aggregates with independent denominators, snapshots, partial values, and today excluded', () => {
    const report = serverReport();

    expect(summarizeNutritionRows(report.days)).toEqual(report.summary);
    expect(report.days.find(row => row.date === today)?.isToday).toBe(true);
    expect(report.days.find(row => row.date === today)?.nutrients.calories.value).toBe(9000);
    expect(report.summary.metrics.calories.denominator).toBe(5);
    expect(report.summary.metrics.protein.denominator).toBe(4);
    expect(report.summary.metrics.carbs.denominator).toBe(5);
    expect(report.summary.metrics.fat.denominator).toBe(5);
    expect(report.summary.metrics.protein.partialDays).toBe(1);
    expect(report.summary.metrics.carbs.partialDays).toBe(1);
    expect(report.summary.metrics.calories.partialDays).toBe(1);
    expect(report.summary.metrics.expenditure.partialDays).toBe(1);
    expect(report.summary.metrics.targetCalories.denominator).toBe(4);
    expect(report.summary.metrics.targetProtein.denominator).toBe(4);
    expect(report.summary.metrics.targetDeviation).toEqual({ value: 0.0625, denominator: 4, partialDays: 1 });
    expect(report.summary.exactTargetDays).toBe(2); // a zero, and 0.25 kcal over 2000
    expect(report.summary.aboveTargetDays).toBe(1);
    expect(report.summary.metrics.balance.denominator).toBe(5);
    expect(report.summary.accumulatedBalance.value).toBe(-1300);
    expect(report.summary.neutralDays).toBe(2);
    expect(report.summary.goalStages).toEqual(['Mantenimiento', 'Volumen', 'Déficit']);
    expect(report.days.find(row => row.date === '2026-10-02')?.nutrients.protein.value).toBeNull();
    expect(report.days.find(row => row.date === '2026-10-02')?.nutrients.carbs.value).toBe(0);
  });

  it('matches a fresh server summary for each calendar segment of the confirmed report', () => {
    const report = serverReport();
    for (const month of buildNutritionHistoryGroups(report.days, 'month')) {
      for (const group of [month, ...month.weeks]) {
        const reference = serverReport({ period: 'custom', from: group.start, to: group.end });
        expect(group.summary).toEqual(reference.summary);
      }
    }
  });

  it('preserves the server exclusion of an old balance with missing expenditure', () => {
    const report = serverReport({ period: 'custom', from: '2026-09-29', to: '2026-09-29' }, {
      ...facts,
      dayLogs: [log('2026-09-29', { estimated_expenditure_kcal_snapshot: null, energy_balance_kcal: 200 })],
    });
    expect(report.days[0]?.energyBalanceKcal).toBeNull();
    const summary = summarizeNutritionRows(report.days);
    expect(summary).toEqual(report.summary);
    expect(summary.metrics.calories.denominator).toBe(1);
    expect(summary.metrics.balance).toEqual({ value: null, denominator: 0, partialDays: 0 });
  });

  it('D5: server and app count the same days at, inside and past the 5 % edge, from the recorded differences', () => {
    const at = (date: string, target: number | null, deviation: number | null, expenditure: number | null, balance: number | null) =>
      log(date, { nutrition_target_kcal_snapshot: target, delta_vs_nutrition_target: deviation, estimated_expenditure_kcal_snapshot: expenditure, energy_balance_kcal: balance });
    const dayLogs = [
      at('2026-09-25', 2000, 100, 2400, -120), // both on the edge
      at('2026-09-26', 2000, -100, 2400, 120),
      at('2026-09-27', 2000, 100.01, 2400, -120.01), // just past it
      at('2026-09-28', 2000, -100.01, 2400, 120.01),
      at('2026-09-29', 2001, 100.05, 2001, -100.05), // 5 % that binary fractions miss
      at('2026-09-30', 3000, 120, 2000, 120), // the same difference over each base
      at('2026-10-01', null, null, null, null), // not comparable
      at(today, 2000, 0, 2000, 0), // still open
    ];
    const report = serverReport({ period: 'custom', from: '2026-09-25', to: today }, { ...facts, dayLogs, meals: dayLogs.map(d => meal(d.log_date)) });
    expect(report.summary).toMatchObject({ belowTargetDays: 1, exactTargetDays: 4, aboveTargetDays: 1, deficitDays: 1, neutralDays: 3, surplusDays: 2 });
    expect(tallyNutritionDays(report.days)).toEqual({ target: { below: 1, near: 4, above: 1 }, balance: { below: 1, near: 3, above: 2 } });
    expect(summarizeNutritionRows(report.days)).toEqual(report.summary);
  });

  it('keeps today visible in its group but out of the group aggregates', () => {
    const report = serverReport();
    const todayRow = report.days.find(row => row.date === today)!;
    const group = buildNutritionHistoryGroups([todayRow], 'week')[0]!;

    expect(group.rows.some(row => row.date === today)).toBe(true);
    expect(group.summary.metrics.calories.denominator).toBe(0);
    expect(group.summary.metrics.calories.value).toBeNull();
    expect(group.summary.accumulatedBalance.denominator).toBe(0);
  });

  it('groups weeks Monday through Sunday and months by civil dates, clipped to range and month', () => {
    const report = serverReport({ period: 'custom', from: '2024-03-01', to: '2025-03-01' });
    const weeks = buildNutritionHistoryGroups(report.days, 'week');
    const months = buildNutritionHistoryGroups(report.days, 'month');

    expect(report.days).toHaveLength(366);
    expect(weeks[0]?.start).toBe('2025-02-24');
    expect(weeks[0]?.end).toBe('2025-03-01');
    expect(weeks.at(-1)?.start).toBe('2024-03-01');
    expect(weeks.at(-1)?.end).toBe('2024-03-03');
    expect(months[0]).toMatchObject({ start: '2025-03-01', end: '2025-03-01' });
    expect(months.at(-1)).toMatchObject({ start: '2024-03-01', end: '2024-03-31' });

    for (const month of months) {
      expect(month.weeks.length).toBeGreaterThan(0);
      for (const week of month.weeks) {
        expect(week.start >= month.start).toBe(true);
        expect(week.end <= month.end).toBe(true);
        expect(week.rows.every(row => row.date.slice(0, 7) === month.start.slice(0, 7))).toBe(true);
        const naturalMonday = new Date(`${week.start}T00:00:00Z`).getUTCDay();
        expect(week.start === month.start || naturalMonday === 1).toBe(true);
        expect(week.rows.every(row => week.end >= row.date && week.start <= row.date)).toBe(true);
      }
    }

    const january = months.find(month => month.start === '2025-01-01')!;
    const januaryFirstWeek = january.weeks.at(-1)!;
    expect(januaryFirstWeek.rows[0]?.date).toBe('2025-01-05');
    expect(januaryFirstWeek.start).toBe('2025-01-01');
    const february = months.find(month => month.start === '2025-02-01')!;
    expect(february.weeks.some(week => week.rows.some(row => row.date === '2025-02-01'))).toBe(true);
    expect(february.weeks[0]?.end).toBe('2025-02-28');
    expect(february.weeks.at(-1)?.end).toBe('2025-02-02');
  });

  it('selects the default granularity from the visible range length', () => {
    // #724 D2: up to three weeks, around a month, three calendar months or more.
    for (const days of [1, 7, 14, 21]) expect(defaultNutritionGrouping(days)).toBe('day');
    for (const days of [22, 30, 31, 62, 88]) expect(defaultNutritionGrouping(days)).toBe('week');
    for (const days of [89, 90, 92, 366]) expect(defaultNutritionGrouping(days)).toBe('month');
  });

  it('never lands a three-month preset on weeks, whatever the months are', () => {
    for (let month = 0; month < 12; month++) for (const day of [1, 15, 28]) {
      const end = new Date(Date.UTC(2027, month, day)).toISOString().slice(0, 10);
      const range = resolveNutritionReportRange({ period: '3m' }, end);
      const days = Math.round((Date.parse(range.end) - Date.parse(range.start)) / 86_400_000) + 1;
      expect(defaultNutritionGrouping(days)).toBe('month');
    }
  });

  it('D5: a day matches within 5 % of its own target, edge included, and never without a base', () => {
    expect(NUTRITION_MATCH_TOLERANCE).toBe(0.05);
    const base = serverReport().days.find(row => row.date === '2026-09-28')!;
    const target = (targetCalories: number | null, targetDeviationKcal: number | null) => targetMatch({ ...base, targetCalories, targetDeviationKcal });
    expect(target(2000, 0)).toBe('near');
    for (const edge of [100, -100]) expect(target(2000, edge)).toBe('near');
    expect(target(2000, 100.01)).toBe('above');
    expect(target(2000, -100.01)).toBe('below');
    expect(target(2001, 100.05)).toBe('near'); // 5 % that binary fractions miss
    expect(target(3000, 120)).toBe('near'); // same difference, its own target
    expect(target(2000, 120)).toBe('above');
    expect(target(null, 0)).toBeNull();
    expect(target(2000, null)).toBeNull();
    const balance = (expenditureKcal: number | null, energyBalanceKcal: number | null) => balanceMatch({ ...base, expenditureKcal, energyBalanceKcal });
    expect(balance(2400, -120)).toBe('near');
    expect(balance(2400, -121)).toBe('below');
    expect(balance(2400, null)).toBeNull();
    expect(balance(null, 0)).toBeNull();
  });

  it('D5: the tally leaves today, empty days and unknown calories out', () => {
    const base = serverReport().days.find(row => row.date === '2026-09-28')!;
    const day = { ...base, isToday: false, hasNutrition: true, targetCalories: 2000, targetDeviationKcal: 50, expenditureKcal: 2400, energyBalanceKcal: -500 };
    const unknown = { ...day.nutrients, calories: { ...day.nutrients.calories, value: null } };
    expect(tallyNutritionDays([day, { ...day, targetDeviationKcal: -300 }, { ...day, isToday: true }, { ...day, hasNutrition: false }, { ...day, nutrients: unknown }]))
      .toEqual({ target: { below: 1, near: 1, above: 0 }, balance: { below: 2, near: 0, above: 0 } });
  });

  it('D4: pairs by position only with the same length and the same cuts', () => {
    const cuts = (...pairs: [string, string][]) => pairs.map(([start, end]) => ({ start, end }));
    const a = { start: '2026-10-01', end: '2026-10-04' }, b = { start: '2026-09-01', end: '2026-09-04' };
    const split = cuts(['2026-10-01', '2026-10-02'], ['2026-10-03', '2026-10-04']);
    expect(pairsByPosition(a, split, b, cuts(['2026-09-01', '2026-09-02'], ['2026-09-03', '2026-09-04']))).toBe(true);
    expect(pairsByPosition(a, split, b, cuts(['2026-09-01', '2026-09-01'], ['2026-09-02', '2026-09-04']))).toBe(false);
    expect(pairsByPosition(a, split, b, cuts(['2026-09-01', '2026-09-04']))).toBe(false);
    expect(pairsByPosition(a, split, { start: '2026-09-01', end: '2026-09-05' }, cuts(['2026-09-01', '2026-09-02'], ['2026-09-03', '2026-09-04']))).toBe(false);
  });

  it('splits the energy of a single day, only when its three nutrients are complete', () => {
    const report = serverReport();
    const on = (date: string) => dayMacroSplit(report.days.find(row => row.date === date)!);
    // 100 g × 4, 80 g × 4 and 50 g × 9 over 1.170 kcal.
    const split = on('2026-09-28')!;
    expect([split.protein, split.carbs, split.fat]).toEqual([400, 320, 450].map(kcal => kcal / 1170 * 100));
    expect(on('2026-10-01')).toEqual({ protein: 100, carbs: 0, fat: 0 }); // recorded zeros count
    expect(on('2026-09-30')).toBeNull(); // partial sums
    expect(on('2026-10-02')).toBeNull(); // protein unknown
    expect(on('2026-10-03')).toBeNull(); // no meals
  });

  it('keeps leap day inside the February part of a week that crosses into March', () => {
    const report = serverReport({ period: 'custom', from: '2024-02-27', to: '2024-03-03' });
    expect(buildNutritionHistoryGroups(report.days, 'week')).toHaveLength(1);
    const months = buildNutritionHistoryGroups(report.days, 'month');
    expect(months.map(month => month.weeks.map(({ start, end }) => ({ start, end })))).toEqual([
      [{ start: '2024-03-01', end: '2024-03-03' }],
      [{ start: '2024-02-27', end: '2024-02-29' }],
    ]);
  });
});
