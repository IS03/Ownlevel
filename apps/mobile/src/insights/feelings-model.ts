import { FEELING_LABELS } from '@/api/training-feelings';
import type { FeelingOutcomeSummary } from '@/api/performance-insights';
import { dayLabel } from './insights-model';

export const FEELING_NAMES = { energy: 'Energía', fatigue: 'Fatiga' } as const;
export const FEELING_DIRECTIONS = [
  { key: 'up', label: 'Subió', mark: '↑' },
  { key: 'same', label: 'Igual', mark: '=' },
  { key: 'down', label: 'Bajó', mark: '↓' },
] as const;
const word = (kind: FeelingOutcomeSummary['kind'], value: number) => FEELING_LABELS[kind][value - 1]!.toLocaleLowerCase('es-AR');
const sessions = (count: number) => count === 1 ? '1 sesión' : `${count} sesiones`;
const total = (posts: readonly number[]) => posts.reduce((sum, value) => sum + value, 0);

/** "muy alta 2 · alta 6 · media 3": every answer that occurred, in scale order, with its count. Nothing is left out or merged. */
export function postsText(kind: FeelingOutcomeSummary['kind'], posts: readonly number[]) {
  return posts.map((count, index) => count ? `${word(kind, index + 1)} ${count}` : null).filter(Boolean).reverse().join(' · ');
}
/** Describe validated counts from one instrument. Compare category order without measuring a distance between levels. */
export function summarizeFeelingOutcome(summary: FeelingOutcomeSummary) {
  const { kind, byPrior, priorNotComparable } = summary;
  const final = [...priorNotComparable.posts];
  const changes = { up: 0, same: 0, down: 0 };
  const levels = (posts: readonly number[]) => posts.map((count, index) => ({
    level: index + 1, label: FEELING_LABELS[kind][index]!, count,
  }));
  const transitions = byPrior.map(({ prior, posts }) => {
    posts.forEach((count, index) => {
      const level = index + 1;
      changes[level > prior ? 'up' : level < prior ? 'down' : 'same'] += count;
      final[index] = final[index]! + count;
    });
    return { prior, label: FEELING_LABELS[kind][prior - 1]!, count: total(posts), posts: levels(posts) };
  }).filter(row => row.count > 0);
  return {
    changes,
    pairCount: changes.up + changes.same + changes.down,
    finalCount: total(final),
    final: levels(final),
    transitions,
    withoutPrior: total(priorNotComparable.posts),
  };
}

export function priorQualityRows(summary: FeelingOutcomeSummary) {
  const { not_recorded, unreadable, capture_unknown, after_first_set } = summary.priorNotComparable.reasons;
  return [
    { key: 'none', label: 'Sin respuesta antes', count: not_recorded },
    { key: 'unreadable', label: 'Respuesta inicial ilegible', count: unreadable },
    { key: 'unknown', label: 'Respuesta inicial sin hora', count: capture_unknown },
    { key: 'late', label: 'Respuesta inicial después de la primera serie', count: after_first_set },
  ].filter(row => row.count > 0).map(row => ({ ...row, value: sessions(row.count) }));
}

/** Exclusions from the final distribution; the legacy indicator overlaps missing final responses. */
export function asideRows(summary: FeelingOutcomeSummary) {
  const { sessions: s, capture } = summary;
  return [
    { key: 'late', label: 'Respondidas más tarde', value: capture.late, detail: 'Más de 2 horas después de terminar' },
    { key: 'unknown', label: 'Sin hora de respuesta', value: capture.captureUnknown },
    { key: 'before', label: 'Con una hora anterior al inicio', value: capture.beforeStart },
    { key: 'unreadable', label: 'No se pudieron leer', value: s.unreadable },
    { key: 'instrument', label: 'Con otra escala', value: s.otherInstrument },
    { key: 'none', label: 'Sin respuesta al terminar', value: s.notRecorded },
    ...(summary.legacyEnergyOnly ? [{ key: 'legacy', label: 'Solo con el registro anterior de energía', value: summary.legacyEnergyOnly, detail: 'Ya incluidas en las sesiones sin respuesta al terminar. Ese registro anterior no indicaba cuándo respondiste.' }] : []),
  ].filter(row => row.value).map(row => ({ ...row, value: sessions(row.value) }));
}

export function feelingResponseSpan({ firstDate, lastDate }: FeelingOutcomeSummary) {
  if (!firstDate || !lastDate) return null;
  const first = dayLabel(firstDate), last = dayLabel(lastDate);
  return firstDate === lastDate ? first : `${first} – ${last}`;
}
export const NOT_PUBLISHED = 'Estas comparaciones describen tus respuestas. Las asociaciones estadísticas todavía no están publicadas.';
