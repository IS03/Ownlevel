import { INTEGRATION_CATALOG, type IntegrationActionId } from './catalog';

/**
 * F2.2a · What each catalog action is called and what it opens, in the app's words. The catalog stays the only list of
 * actions: this is keyed by its ids, so a new action does not compile until it has its copy.
 */
const copy = {
  'train.start': { title: 'Iniciar entrenamiento', opens: 'Abre «Nueva sesión» para que elijas cómo entrenar.' },
  'train.resume': { title: 'Continuar entrenamiento', opens: 'Abre el entrenamiento que tengas en curso.' },
  'food.log': { title: 'Registrar comida', opens: 'Abre Nutrición con el menú para agregar.' },
  'supplement.log': { title: 'Registrar suplemento', opens: 'Abre tus tomas de hoy.' },
  'nutrition.show': { title: 'Ver nutrición', opens: 'Abre Nutrición de hoy.' },
  'metric.log': { title: 'Registrar métrica', opens: 'Abre tus métricas de hoy para que elijas cuál.' },
  'water.log': { title: 'Registrar agua', opens: 'Abre tu métrica de agua.' },
  'weight.log': { title: 'Registrar peso', opens: 'Abre la hoja de peso.' },
  'steps.log': { title: 'Registrar pasos', opens: 'Abre tu métrica de pasos.' },
  'sleep.log': { title: 'Registrar sueño', opens: 'Abre tu métrica de sueño.' },
} as const satisfies Record<IntegrationActionId, { title: string; opens: string }>;

export function integrationActionCopy(id: IntegrationActionId) {
  return {
    ...copy[id],
    /** Follows the catalog: a form waits for the person's confirmation, a screen is only shown. */
    saving: INTEGRATION_CATALOG[id].navigation === 'form' ? 'No guarda nada solo: confirmás vos.' : 'Solo abre, no guarda nada.',
  };
}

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
