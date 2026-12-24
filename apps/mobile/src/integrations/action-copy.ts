import type { AppIconName } from '@/design-system';
import { INTEGRATION_CATALOG, type IntegrationActionId } from './catalog';

/**
 * F2.2a · What each catalog action is called, in the app's words, and its icon. The catalog stays the only list of
 * actions: this is keyed by its ids, so a new action does not compile until it has its copy.
 */
const copy = {
  'train.start': { title: 'Iniciar entrenamiento', icon: 'dumbbell' },
  'train.resume': { title: 'Continuar entrenamiento', icon: 'timer' },
  'food.log': { title: 'Registrar comida', icon: 'nutrition' },
  'supplement.log': { title: 'Registrar suplemento', icon: 'capsule' },
  'nutrition.show': { title: 'Ver nutrición', icon: 'calendar' },
  'metric.log': { title: 'Registrar métrica', icon: 'generic' },
  'water.log': { title: 'Registrar agua', icon: 'water' },
  'weight.log': { title: 'Registrar peso', icon: 'scale' },
  'steps.log': { title: 'Registrar pasos', icon: 'footprints' },
  'sleep.log': { title: 'Registrar sueño', icon: 'moon' },
} as const satisfies Record<IntegrationActionId, { title: string; icon: AppIconName }>;

export const integrationActionCopy = (id: IntegrationActionId) => copy[id];

type Destination = (typeof INTEGRATION_CATALOG)[IntegrationActionId]['destination'];
const domains: Record<Destination, string> = {
  '/(tabs)/train': 'Entrenar',
  '/(tabs)/nutrition': 'Nutrición',
  '/(tabs)/progress/metrics': 'Métricas',
  '/(tabs)/progress/trends/body': 'Cuerpo',
};

/** Every catalog action, grouped by the part of the app it lands on, in catalog order. */
export function integrationActionsByDomain(): { domain: string; actions: IntegrationActionId[] }[] {
  const groups = new Map<string, IntegrationActionId[]>();
  for (const id of Object.keys(INTEGRATION_CATALOG) as IntegrationActionId[]) {
    const domain = domains[INTEGRATION_CATALOG[id].destination];
    groups.set(domain, [...(groups.get(domain) ?? []), id]);
  }
  return [...groups].map(([domain, actions]) => ({ domain, actions }));
}

/** The link of an action for a variant's scheme. Never with parameters: it carries the action and nothing about the person. */
export function integrationActionUrl(id: IntegrationActionId, scheme: string) {
  return `${scheme}://i/${id}`;
}
