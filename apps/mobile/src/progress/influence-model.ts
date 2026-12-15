import type { InfluenceDefinition, InfluenceMeasureInfo, InfluenceReading } from '@/api/progress-influence';
import { OUTCOME_ONLY, STATIC_MEASURES, type ExploreChoice } from './explore-model';
import { formatValue } from './progress-format';
import { addDays, daysBetween, type DateRange } from './progress-range';

export const CAUTION = 'Es una relación, no una causa: otras cosas pudieron cambiar esos días.';
export const LAG_LABELS = ['En la misma fecha', 'Al día siguiente', 'Dos días después'];
export const WEIGHT_WINDOWS = 'Para cada fecha del resultado se comparan dos medianas de peso: la de ese día y los 6 anteriores (D−6 a D), y la de los 7 días siguientes (D+1 a D+7). Hacen falta al menos 2 pesajes de cada lado y que los 7 días posteriores estén cerrados. Las ventanas de fechas cercanas comparten pesajes. El cálculo resume registros pasados.';
export const OWN_STRENGTH = 'Usa el promedio diario de las sesiones que tienen una comparación válida frente a tus últimas cinco veces.';

export function influenceCoverage(read: InfluenceReading, period: DateRange, today: string) {
  const followup = read.definition.outcome === 'body.weight_change' ? 7 : 0;
  const cutoff = addDays(today, -1 - read.definition.lag - followup);
  const end = cutoff < period.end ? cutoff : period.end;
  const days = Math.max(0, daysBetween(period.start, end));
  const pairs = read.current.pairs;
  return { days, end, pairs, fraction: days && pairs <= days ? pairs / days : null };
}

export function meanText(value: number, measure: InfluenceMeasureInfo) {
  const type = measure.valueType === 'integer' && !Number.isInteger(value) ? 'decimal' : measure.valueType;
  if (SIGNED.has(measure.key)) {
    const magnitude = Math.abs(value);
    const digits = magnitude > 0 && magnitude < 0.005 ? '< 0,01' : formatValue(magnitude, null);
    return `${value < 0 ? '−' : value > 0 ? '+' : ''}${digits}${measure.unit ? ` ${measure.unit}` : ''}`;
  }
  return valueText(value, { ...measure, valueType: type });
}

export function groupDifference(read: InfluenceReading) {
  const result = read.current;
  if (result.status !== 'ok') return null;
  const measure = { ...read.measure.outcome, key: 'difference', unit: read.definition.outcome === 'strength.own' ? 'puntos porcentuales' : read.measure.outcome.unit };
  if (result.difference === 0) return `${meanText(0, measure)} de diferencia`;
  const magnitude = Math.abs(result.difference);
  const value = measure.valueType !== 'duration' && magnitude < 0.005
    ? `menos de 0,01${measure.unit ? ` ${measure.unit}` : ''}` : meanText(magnitude, measure);
  return `${value} ${result.difference > 0 ? 'más' : 'menos'}`;
}

export function insufficientText(r: Extract<InfluenceReading['current'], { status: 'insufficient' }>) {
  const groups = [r.high.days.length, r.low.days.length];
  if (r.pairs < r.needed && groups.some(n => n < r.perGroupNeeded)) return `Hacen falta al menos ${r.needed} días con ambos datos y ${r.perGroupNeeded} en cada grupo.`;
  if (r.pairs < r.needed) return `Hacen falta al menos ${r.needed} días con ambos datos.`;
  return `Ya hay ${r.pairs} días con ambos datos. Hacen falta al menos ${r.perGroupNeeded} en cada grupo.`;
}
export function measureInfo(choice: ExploreChoice): InfluenceMeasureInfo {
  const key = choice.key;
  return { key, label: choice.label, unit: choice.unit ?? (key === 'nutrition.kcal' ? 'kcal' : key.startsWith('nutrition.') ? 'g'
    : key === 'training.sets' ? 'series' : key === 'training.sessions' ? 'sesiones' : key === 'training.minutes' ? 'min' : null),
  valueType: key.startsWith('day.') ? 'boolean' : choice.valueType ?? (key === 'training.minutes' ? 'duration' : key === 'nutrition.kcal' || key.startsWith('training.') ? 'integer' : 'decimal') };
}
export function choiceFor(key: string | undefined): ExploreChoice | null {
  if (!key) return null;
  return [...STATIC_MEASURES.flatMap(g => g.choices), ...OUTCOME_ONLY].find(c => c.key === key)
    ?? (key === 'day.training' ? { key, label: 'Día de entrenamiento', detail: '' } : key === 'day.work' ? { key, label: 'Día laboral', detail: '' } : { key, label: 'Métrica', detail: '' });
}
/** A change (strength against «lo tuyo», weight over a week) always shows its sign: +1,2 % · −0,3 kg. */
const SIGNED = new Set(['strength.own', 'body.weight_change']);
export function valueText(value: number, m: InfluenceMeasureInfo, unit = true): string {
  if (SIGNED.has(m.key)) { const rounded = Math.round(value * 10) / 10; return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${formatValue(Math.abs(rounded), unit ? m.unit : null, 'decimal')}`; }
  if (m.valueType === 'duration' && !Number.isInteger(value)) return `${Math.floor(value / 60)} h ${formatValue(value % 60, 'min')}`;
  const formatted = formatValue(value, unit ? m.unit : null, m.valueType === 'boolean' ? 'integer' : m.valueType);
  return m.valueType === 'duration' ? formatted.replace(/ h 0 min$/, ' h').replace(/^0 h /, '') : formatted;
}
export function groupLabels(read: InfluenceReading): [string, string] {
  if (read.definition.split === 'day.training') return ['Con entrenamiento', 'Sin entrenamiento'];
  if (read.definition.split === 'day.work') return ['Día laboral', 'Día no laboral'];
  const cut = read.current.cut;
  return cut === null ? ['Grupo alto', 'Grupo bajo'] : [`${thresholdText(cut, read.measure.split)} o más`, `Menos de ${thresholdText(cut, read.measure.split)}`];
}
function thresholdText(cut: number, measure: InfluenceMeasureInfo) {
  return valueText(cut, { ...measure, ...(!Number.isInteger(cut) && measure.valueType === 'integer' ? { valueType: 'decimal' as const } : {}) });
}
export function shortAnswer(read: InfluenceReading): string {
  const r = read.current;
  if (r.status === 'insufficient') return `Datos insuficientes · ${r.pairs} días con ambos datos`;
  const [high, low] = groupLabels(read);
  const yes = read.definition.split === 'day.training';
  return `${yes ? 'Entrenando' : high}: ${meanText(r.high.average, read.measure.outcome)} · ${yes ? 'sin entrenar' : low}: ${meanText(r.low.average, read.measure.outcome)}`;
}
export function questionText(d: InfluenceDefinition, split: InfluenceMeasureInfo, outcome: InfluenceMeasureInfo): string {
  const actions: Record<string, string> = { 'nutrition.kcal': 'comer más calorías', 'nutrition.protein': 'comer más proteína', 'nutrition.carbs': 'comer más carbohidratos', 'nutrition.fat': 'comer más grasas',
    'training.sets': 'hacer más series', 'training.sessions': 'hacer más sesiones', 'training.minutes': 'entrenar más tiempo' };
  const results: Record<string, string> = { 'strength.own': 'rendís más frente a lo tuyo', 'body.weight_change': 'cambia tu peso en la semana siguiente', 'training.sets': 'hacés más series', 'training.sessions': 'hacés más sesiones', 'training.minutes': 'entrenás más tiempo',
    'nutrition.kcal': 'comés más calorías', 'nutrition.protein': 'comés más proteína', 'nutrition.carbs': 'comés más carbohidratos', 'nutrition.fat': 'comés más grasas' };
  const threshold = d.cut.startsWith('gte:') ? valueText(Number(d.cut.slice(4)), split) : '';
  const amountAction = d.split.startsWith('nutrition.') ? `comer ${threshold} o más de ${split.label.toLocaleLowerCase('es-AR')}`
    : d.split.startsWith('training.') ? `hacer ${threshold} o más` : `registrar ${split.label.toLocaleLowerCase('es-AR')} de ${threshold} o más`;
  const more = d.cut === 'median' ? actions[d.split] ?? `registrar más ${split.label.toLocaleLowerCase('es-AR')}` : amountAction;
  const when = d.cut === 'yes' ? d.lag === 0 ? d.split === 'day.training' ? 'los días que entrenás' : 'los días laborales'
    : `${d.lag === 1 ? 'El día' : 'Dos días'} después de ${d.split === 'day.training' ? 'entrenar' : 'un día laboral'}`
    : d.lag === 0 ? `los días con ${d.cut === 'median' ? `más ${split.label.toLocaleLowerCase('es-AR')}` : `${split.label.toLocaleLowerCase('es-AR')} de ${threshold} o más`}` : `los días ${d.lag === 1 ? 'después' : 'dos días después'} de ${more}`;
  return `¿${when.charAt(0).toUpperCase() + when.slice(1)} ${results[d.outcome] ?? `registrás más ${outcome.label.toLocaleLowerCase('es-AR')}`}?`;
}
export function answerText(read: InfluenceReading): string {
  const r = read.current; if (r.status !== 'ok') return '';
  const high = meanText(r.high.average, read.measure.outcome), low = meanText(r.low.average, read.measure.outcome);
  const action = read.definition.outcome === 'strength.own' ? 'rendiste frente a lo tuyo' : read.definition.outcome === 'body.weight_change' ? 'tu peso cambió en la semana siguiente'
    : read.definition.outcome.startsWith('nutrition.') ? 'comiste' : read.definition.outcome.startsWith('training.') ? 'hiciste' : 'registraste';
  const later = read.definition.lag === 1 ? ' al día siguiente' : read.definition.lag === 2 ? ' dos días después' : '';
  const offset = read.definition.lag === 1 ? 'Al día siguiente de' : 'Dos días después de';
  if (read.definition.split === 'day.training') return `${read.definition.lag ? `${offset} un día con entrenamiento` : 'Los días que entrenaste'} ${action} en promedio ${high}. ${read.definition.lag ? `${offset} un día sin entrenamiento` : 'Los días sin entrenar'}, ${low}.`;
  if (read.definition.split === 'day.work') return `${read.definition.lag ? `${offset} un día laboral` : 'Los días laborales'} ${action} en promedio ${high}. ${read.definition.lag ? `${offset} un día no laboral` : 'Los días no laborales'}, ${low}.`;
  if (read.measure.split.label.toLocaleLowerCase('es-AR').includes('sueño')) return `Con ${thresholdText(r.cut!, read.measure.split)} de sueño registrado o más${later} ${action} en promedio ${high}. Los demás días, ${low}.`;
  return `Con ${read.measure.split.label.toLocaleLowerCase('es-AR')} de ${thresholdText(r.cut!, read.measure.split)} o más${later} ${action} en promedio ${high}. Los demás días, ${low}.`;
}
