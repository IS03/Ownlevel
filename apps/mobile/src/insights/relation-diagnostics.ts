import type { InsightsRelationDetail } from '@/api/performance-insights';
import { ASSOCIATION_POLICY } from '../../../../src/lib/progress/insights-engine/associations';
import {
  INSIGHTS_CONTRACT, INSIGHTS_ENGINE_METHOD, INSIGHTS_ENGINE_METHOD_V2,
  INSIGHTS_ENGINE_PARTIAL_METHOD, INSIGHTS_ENGINE_PARTIAL_METHOD_V2,
} from '../../../../src/lib/progress/insights-engine/types';

const policy = ASSOCIATION_POLICY;
const number = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 6 });
const format = (value: number) => number.format(value);
type Result = 'pass' | 'fail' | 'unknown';
type Condition = { id: string; label: string; detail: string; status: Result };

function condition(id: string, label: string, detail: string, result: boolean | null): Condition {
  return { id, label, detail, status: result === null ? 'unknown' : result ? 'pass' : 'fail' };
}

/** Explains the published exploratory gate from the detail DTO, without deriving a new result. */
export function exploratoryChecklist(data: InsightsRelationDetail): Condition[] | null {
  const { item, methodVersion, lane, partial } = data;
  const expectedPartial = methodVersion === INSIGHTS_ENGINE_METHOD ? INSIGHTS_ENGINE_PARTIAL_METHOD
    : methodVersion === INSIGHTS_ENGINE_METHOD_V2 ? INSIGHTS_ENGINE_PARTIAL_METHOD_V2 : null;
  if (!item || item.state !== 'no_clear_signal' || item.reason !== 'weak_or_unstable'
    || data.contractVersion !== INSIGHTS_CONTRACT || !expectedPartial
    || (lane === 'partial' && partial?.engineMethodVersion !== expectedPartial)) return null;

  const { rho, localRho, permutationP, stability: { selectiveAbsenceGap: gap } } = item;
  const coefficient = (value: number | null) => value === null ? 'Sin coeficiente disponible.' : `Coeficiente observado ${format(value)}.`;
  return [
    condition('rho', 'Magnitud en los datos registrados',
      `Se pide una magnitud de al menos ${format(policy.exploratoryRho)}. ${coefficient(rho)}`,
      rho === null ? null : Math.abs(rho) >= policy.exploratoryRho),
    condition('local', 'Magnitud después del ajuste local',
      `Se pide una magnitud de al menos ${format(policy.exploratoryLocalRho)}. ${coefficient(localRho)}`,
      localRho === null ? null : Math.abs(localRho) >= policy.exploratoryLocalRho),
    condition('direction', 'Misma dirección antes y después del ajuste',
      'El signo de los dos coeficientes debe coincidir.',
      rho === null || localRho === null ? null : Math.sign(rho) === Math.sign(localRho)),
    condition('permutation', 'Prueba de permutación',
      `Se pide un valor p de hasta ${format(policy.exploratoryP)}. ${permutationP === null ? 'Sin valor p disponible.' : `Valor p observado ${format(permutationP)}.`}`,
      permutationP === null ? null : permutationP <= policy.exploratoryP),
    condition('absence', 'Brecha entre días con y sin ese dato',
      gap === null ? 'No hay una brecha estimada. La falta de una estimación deja abierta la posibilidad de diferencias.'
        : `Se pide una brecha menor a ${format(policy.selectiveAbsenceGap * 100)} puntos porcentuales. Brecha observada de ${format(Math.abs(gap) * 100)} puntos.`,
      gap === null ? null : Math.abs(gap) < policy.selectiveAbsenceGap),
  ];
}
