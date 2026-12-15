import { METRIC_SYSTEM_IDENTITY, type MetricDefinition, type MetricSystemKey } from '@/api/metric-definitions';
import { validInfluenceDefinition, type InfluenceDefinition, type InfluenceSuggestedKey } from '@/api/progress-influence';

export const INFLUENCE_AREAS = ['Entrenamiento', 'Alimentación', 'Descanso', 'Cuerpo', 'Hábitos y métricas'] as const;
type Area = typeof INFLUENCE_AREAS[number];
type Measure = string | { system: MetricSystemKey };
type Template = {
  id: string; area: Area; title: string; split: Measure; outcome: Measure;
  cut: InfluenceDefinition['cut']; lag: InfluenceDefinition['lag'];
  suggested?: InfluenceSuggestedKey;
};
const system = (key: MetricSystemKey) => ({ system: key });

export const INFLUENCE_TEMPLATES: readonly Template[] = [
  { id: 'sleep_sets', area: 'Descanso', title: 'Sueño registrado y series al día siguiente', split: system('sleep'), outcome: 'training.sets', cut: 'median', lag: 1, suggested: 'sleep_sets' },
  { id: 'carbs_sets', area: 'Alimentación', title: 'Carbohidratos y series al día siguiente', split: 'nutrition.carbs', outcome: 'training.sets', cut: 'median', lag: 1, suggested: 'carbs_sets' },
  { id: 'training_kcal', area: 'Entrenamiento', title: 'Calorías en días con y sin entreno', split: 'day.training', outcome: 'nutrition.kcal', cut: 'yes', lag: 0, suggested: 'training_kcal' },
  { id: 'steps_sleep', area: 'Descanso', title: 'Pasos y sueño registrados en la misma fecha', split: system('steps'), outcome: system('sleep'), cut: 'median', lag: 0, suggested: 'steps_sleep' },
  { id: 'training_water', area: 'Hábitos y métricas', title: 'Agua en días con y sin entreno', split: 'day.training', outcome: system('water'), cut: 'yes', lag: 0, suggested: 'training_water' },
  { id: 'training-protein', area: 'Alimentación', title: 'Proteína en días con y sin entreno', split: 'day.training', outcome: 'nutrition.protein', cut: 'yes', lag: 0 },
  { id: 'training-next-kcal', area: 'Alimentación', title: 'Calorías al día siguiente de días con y sin entreno', split: 'day.training', outcome: 'nutrition.kcal', cut: 'yes', lag: 1 },
  { id: 'sleep-strength', area: 'Entrenamiento', title: 'Sueño registrado y rendimiento frente a lo tuyo al día siguiente', split: system('sleep'), outcome: 'strength.own', cut: 'median', lag: 1 },
  { id: 'carbs-strength', area: 'Entrenamiento', title: 'Carbohidratos y rendimiento frente a lo tuyo en la misma fecha', split: 'nutrition.carbs', outcome: 'strength.own', cut: 'median', lag: 0 },
  { id: 'work-minutes', area: 'Entrenamiento', title: 'Duración de entreno en días laborales y no laborales', split: 'day.work', outcome: 'training.minutes', cut: 'yes', lag: 0 },
  { id: 'kcal-weight', area: 'Cuerpo', title: 'Calorías y cambio de peso en 7 días', split: 'nutrition.kcal', outcome: 'body.weight_change', cut: 'median', lag: 0 },
  { id: 'work-steps', area: 'Hábitos y métricas', title: 'Pasos en días laborales y no laborales', split: 'day.work', outcome: system('steps'), cut: 'yes', lag: 0 },
  { id: 'work-mate', area: 'Hábitos y métricas', title: 'Mate en días laborales y no laborales', split: 'day.work', outcome: system('mate'), cut: 'yes', lag: 0 },
  { id: 'work-next-sleep', area: 'Descanso', title: 'Sueño registrado al día siguiente de un día laboral o no laboral', split: 'day.work', outcome: system('sleep'), cut: 'yes', lag: 1 },
  { id: 'protein-next-sets', area: 'Entrenamiento', title: 'Proteína y series al día siguiente', split: 'nutrition.protein', outcome: 'training.sets', cut: 'median', lag: 1 },
  { id: 'sleep-kcal', area: 'Descanso', title: 'Sueño y calorías registrados en la misma fecha', split: system('sleep'), outcome: 'nutrition.kcal', cut: 'median', lag: 0 },
  // The custom-metric row in the approved catalog is expanded from verified active IDs below.
  { id: 'training-fat', area: 'Alimentación', title: 'Grasas en días con y sin entreno', split: 'day.training', outcome: 'nutrition.fat', cut: 'yes', lag: 0 },
  { id: 'training-carbs', area: 'Alimentación', title: 'Carbohidratos en días con y sin entreno', split: 'day.training', outcome: 'nutrition.carbs', cut: 'yes', lag: 0 },
  { id: 'work-water', area: 'Hábitos y métricas', title: 'Agua en días laborales y no laborales', split: 'day.work', outcome: system('water'), cut: 'yes', lag: 0 },
];

type ResolvedTemplate = Pick<Template, 'id' | 'area' | 'title' | 'suggested'> & (
  { status: 'ready'; definition: InfluenceDefinition }
  | { status: 'requires_metric' | 'unverified'; detail: string }
);

function resolveMeasure(measure: Measure, definitions: readonly MetricDefinition[]) {
  if (typeof measure === 'string') return { key: measure };
  const matches = definitions.filter(d => d.systemKey === measure.system);
  const name = METRIC_SYSTEM_IDENTITY[measure.system].name;
  if (matches.length !== 1) return { unverified: name };
  const metric = matches[0]!;
  return metric.isActive ? { key: `metric.${metric.id}` } : { inactive: name };
}

export function influenceCatalog(definitions: readonly MetricDefinition[]): ResolvedTemplate[] {
  const custom: Template[] = definitions.filter(metric => metric.isActive && metric.systemKey === null).map(metric => ({
    id: `training-metric-${metric.id}`, area: 'Hábitos y métricas', title: `${metric.name} en días con y sin entreno`,
    split: 'day.training', outcome: `metric.${metric.id}`, cut: 'yes', lag: 0,
  }));
  return [...INFLUENCE_TEMPLATES, ...custom].flatMap<ResolvedTemplate>(template => {
    const { id, area, title, suggested, cut, lag } = template;
    const row = { id, area, title, suggested };
    const split = resolveMeasure(template.split, definitions), outcome = resolveMeasure(template.outcome, definitions);
    const inactive = [split.inactive, outcome.inactive].filter(Boolean);
    if (inactive.length) return [{ ...row, status: 'requires_metric', detail: `Requiere activar ${inactive.join(' y ')} en Métricas.` }];
    const unknown = [split.unverified, outcome.unverified].filter(Boolean);
    if (unknown.length) return [{ ...row, status: 'unverified', detail: `Disponibilidad de ${unknown.join(' y ')} sin confirmar.` }];
    if (!split.key || !outcome.key) return [];
    const definition: InfluenceDefinition = { split: split.key, outcome: outcome.key, cut, lag };
    return validInfluenceDefinition(definition) ? [{ ...row, status: 'ready', definition }] : [];
  });
}
