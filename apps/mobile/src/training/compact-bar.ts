/** #814 (2 y 4) · Único punto que lee el interruptor `src/config/compact-bar-feature.js`. */
import { COMPACT_BAR_ENABLED } from '@/config/compact-bar-feature';

export function compactBarEnabled(): boolean {
  const enabled: boolean = COMPACT_BAR_ENABLED;
  return enabled;
}

const PILOT = /^\/(nutrition|progress)(\/|$)/;

/**
 * UIKit tiene un solo comportamiento para toda la barra (iOS 26), así que se elige según la sección a la vista: se achica solo en
 * el piloto y nunca en Entrenar, donde vive la Sesión activa. Apagado no se manda nada y queda el del sistema, como hoy.
 */
export function tabBarMinimizeBehavior(pathname: string): 'onScrollDown' | 'never' | undefined {
  if (!compactBarEnabled()) return undefined;
  return PILOT.test(pathname) ? 'onScrollDown' : 'never';
}
