import { useLocalSearchParams, useRouter } from 'expo-router';
import { BODY_MEASUREMENT_LABELS } from '@/api/body';
import { isNutritionDate } from '@/api/nutrition-day';
import { LinkRow } from '@/design-system';

// Includes bilateral and legacy fields already supported by Body; no arbitrary redirect or metric name.
const measures = new Set(['body.weight', ...Object.keys(BODY_MEASUREMENT_LABELS).map(field =>
  `body.${field.replace(/Cm$/, '').replace(/[A-Z]/g, c => `_${c.toLowerCase()}`)}`)]);
export const isBodyChartMetric = (value: unknown): value is string => typeof value === 'string' && measures.has(value);
export function bodyChartReturnHref(params: Record<string, unknown>) {
  if (params.bodyChartReturn !== '1' || (params.bodyChartMetric !== '' && !isBodyChartMetric(params.bodyChartMetric))) return null;
  const section = params.bodyChartSection;
  if (section !== undefined && (section !== 'journal' || params.bodyChartMetric !== '')) return null;
  const pathname = '/(tabs)/progress/trends/body' as const;
  return section === 'journal'
    ? { pathname, params: { section } }
    : { pathname, params: { metric: params.bodyChartMetric as string } };
}
export function bodyObservationHref(date: string, metric: string | null, section?: 'journal') {
  if (!isNutritionDate(date) || (metric !== null && (!isBodyChartMetric(metric) || section))) return null;
  return { pathname: '/(tabs)/progress/body' as const, params: { date, bodyChartReturn: '1', bodyChartMetric: metric ?? '',
    ...(section ? { bodyChartSection: section } : {}) } };
}
export function ReturnToBodyChart() {
  const router = useRouter(), href = bodyChartReturnHref(useLocalSearchParams());
  // This detail is pushed on the same Progreso stack: pop to retain the exact route, including Insights origin.
  return href ? <LinkRow kind="back" label={href.params.section === 'journal' ? 'Volver a Tu cuaderno' : 'Volver al gráfico de Cuerpo'} onPress={() => {
    if (router.canGoBack()) router.back(); else router.replace(href);
  }} /> : null;
}
