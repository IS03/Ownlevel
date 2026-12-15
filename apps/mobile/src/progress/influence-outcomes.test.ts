import { describe, expect, it } from '@jest/globals';
import type { InfluenceReading } from '@/api/progress-influence';
import { answerText, choiceFor, groupDifference, influenceCoverage, measureInfo, questionText, valueText, WEIGHT_WINDOWS } from './influence-model';

/** Qué influye con fuerza y peso: the words of the two new outcomes. */
const protein = { key: 'nutrition.protein', label: 'Proteína', unit: 'g', valueType: 'decimal' as const };
const weight = { key: 'body.weight_change', label: 'Cambio de peso en 7 días', unit: 'kg', valueType: 'decimal' as const };
describe('fuerza y peso en Qué influye', () => {
  it('names both outcomes and always shows the sign of the change', () => {
    const strength = measureInfo(choiceFor('strength.own')!), weight = measureInfo(choiceFor('body.weight_change')!);
    expect(strength).toEqual({ key: 'strength.own', label: 'Fuerza frente a lo tuyo', unit: '%', valueType: 'decimal' });
    expect(valueText(1.25, strength)).toMatch(/^\+1,3\s?%$/);
    expect(valueText(-0.3, weight)).toMatch(/^−0,3\s?kg$/);
    expect(valueText(0, weight)).toMatch(/^0\s?kg$/);
  });
  it('asks and answers in the person\'s words', () => {
    const outcome = measureInfo(choiceFor('strength.own')!);
    const definition = { split: 'nutrition.protein', cut: 'median', lag: 1 as const, outcome: 'strength.own' };
    expect(questionText(definition, protein, outcome)).toBe('¿Los días después de comer más proteína rendís más frente a lo tuyo?');
    const read: InfluenceReading = { definition, measure: { split: protein, outcome }, reference: null,
      current: { status: 'ok', pairs: 20, cut: 150, low: { days: [], average: 0.2 }, high: { days: [], average: 1.4 }, difference: 1.2, differencePercent: 600, evidence: 'moderate' } };
    expect(answerText(read)).toMatch(/^Con proteína de 150\s?g o más al día siguiente rendiste frente a lo tuyo en promedio \+1,4\s?%\. Los demás días, \+0,2\s?%\.$/);
  });
  it('describes the signed group difference without evidence tiers', () => {
    const base = { definition: { split: 'nutrition.protein', cut: 'median', lag: 0 as const, outcome: 'strength.own' },
      measure: { split: protein, outcome: measureInfo(choiceFor('strength.own')!) }, reference: null };
    const read = (difference: number) => ({ ...base, current: { status: 'ok' as const, pairs: 20, cut: 150,
      high: { days: [], average: 1.4 }, low: { days: [], average: 0.2 }, difference, differencePercent: null, evidence: 'moderate' as const } });
    expect(groupDifference(read(1.2))).toBe('1,2 puntos porcentuales más');
    expect(groupDifference(read(-1.2))).toBe('1,2 puntos porcentuales menos');
    expect(groupDifference(read(0))).toBe('0 puntos porcentuales de diferencia');
  });
  it('limits weight-change coverage to closed seven-day follow-ups and explains overlapping windows', () => {
    const read: InfluenceReading = { definition: { split: 'nutrition.kcal', cut: 'median', lag: 0, outcome: 'body.weight_change' },
      measure: { split: { key: 'nutrition.kcal', label: 'Calorías', unit: 'kcal', valueType: 'integer' }, outcome: weight }, reference: null,
      current: { status: 'insufficient', pairs: 3, needed: 14, perGroupNeeded: 5, missing: 'outcome', cut: null,
        low: { days: [] }, high: { days: [] } } };
    expect(influenceCoverage(read, { start: '2026-10-01', end: '2026-10-15' }, '2026-10-15')).toMatchObject({ days: 7, pairs: 3, fraction: 3 / 7, end: '2026-10-07' });
    expect(WEIGHT_WINDOWS).toContain('D−6 a D');
    expect(WEIGHT_WINDOWS).toContain('D+1 a D+7');
    expect(WEIGHT_WINDOWS).toContain('al menos 2 pesajes de cada lado');
    expect(WEIGHT_WINDOWS).toContain('Las ventanas de fechas cercanas comparten pesajes.');
  });
});
