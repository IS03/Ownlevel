import { Alert } from 'react-native';

import type { SaveTicket } from '@/design-system';
import type { NutritionDayMetric } from '@/api/nutrition-day';
import { shortDay } from './copy-model';
import { metricValue } from './day-details';
import type { DayWriteController, DayWriteState } from './day-write-controller';
import { metricInputValue } from './day-write-model';
import { validateMealDraft } from './meal-form-model';
import type { MealController, MealEditorState } from './meal-controller';
import { mealShown } from './meal-sheet';
import { findDayMetric } from './metric-entry-model';
import type { MealNotice } from './use-meal-notice';
import type { MetricNotice } from './use-metric-entry';
import type { PlateController, PlateState } from './plate-controller';
import { plateEstimate } from './plate-model';
import type { QuickController, QuickState } from './quick-controller';
import { quickEstimate, timesTitle } from './quick-model';

/**
 * #1038 · What each write shows in the shared capsule once its sheet is gone. Reads the controllers' own state and calls their
 * own explicit actions: nothing is resent, retried or discarded from here on its own.
 */
type Phase = { phase: string; message: string | null; background: boolean; intent: { receipt?: unknown } | null };
/** Sent, or confirmed while the day is read again: still saving for the person. */
export const saving = (state: Phase) => state.phase === 'pending' || (state.phase === 'confirmed' && !state.message);
/** Ready for a new record: nothing running, kept or waiting to be reviewed. */
export const settled = (state: Phase) => state.phase === 'idle' && !state.intent && !state.background;
/** A write of another kind that runs on its own (its sheet is gone) does not hold the rest of the day. */
export const apart = (state: Phase) => settled(state) || (state.background && saving(state));

type Text = Pick<SaveTicket, 'detail' | 'figure'> & { id: string; pending: string };
function ticket(state: Phase, text: Text, recover: () => void, review: () => void): SaveTicket | null {
  if (!state.background) return null;
  const { id, pending, ...rest } = text, base = { id, ...rest };
  if (saving(state)) return { ...base, state: 'pending', title: pending };
  if (state.phase === 'confirmed') return { ...base, state: 'attention', title: 'Guardado. Falta actualizar el día', action: { label: 'Actualizar', accessibilityLabel: 'Actualizar el día', onPress: recover } };
  if (state.phase === 'uncertain' || state.phase === 'blocked') return { ...base, state: 'attention', title: 'No sabemos si se guardó', action: { label: 'Comprobar', accessibilityLabel: 'Comprobar si se guardó', onPress: recover } };
  // Refused for sure: nothing was written, and what the person entered waits in its own sheet.
  const title = state.phase === 'duplicate' ? 'Puede estar repetida' : state.phase === 'conflict' ? 'Cambió en otro lado. No se guardó' : 'No se guardó';
  return { ...base, state: 'attention', title, action: { label: 'Revisar', accessibilityLabel: 'Revisar lo que no se guardó', onPress: review } };
}

/** The same question from the form and from the capsule. There, going back opens the form with the meal as it was sent. */
export function askDuplicate(controller: MealController, hidden = false) {
  Alert.alert('¿Lo cargaste dos veces?', 'Ya hay una comida reciente con los mismos datos. Si es otra, agregala igual.', [
    { text: hidden ? 'Revisar' : 'Cancelar', style: 'cancel', onPress: () => { controller.cancelDuplicate(); if (hidden) controller.review(); } },
    { text: 'Agregar igual', onPress: () => void controller.save(true, false, true) },
  ], { cancelable: false });
}

const named = (name: string, calories: number | null | undefined) => calories == null ? name : `${name} · ${mealShown(calories)} kcal`;

export function quickTicket(controller: QuickController, state: QuickState): SaveTicket | null {
  const draft = state.draft;
  if (!draft) return null;
  const name = draft.times ? timesTitle(draft.option.name, draft.times) : draft.option.name;
  return ticket(state, { id: 'quick', pending: 'Guardando comida…', detail: named(name, quickEstimate(draft)?.calories), figure: { kind: 'meal' } },
    () => void controller.recover(), () => controller.review());
}
export function plateTicket(controller: PlateController, state: PlateState): SaveTicket | null {
  if (!state.draft) return null;
  return ticket(state, { id: 'plate', pending: 'Guardando plato…', detail: named(state.draft.title.trim() || 'Plato', plateEstimate(state.draft)?.calories), figure: { kind: 'meal' } },
    () => void controller.recover(), () => controller.review());
}
export function mealTicket(controller: MealController, state: MealEditorState): SaveTicket | null {
  if (!state.editor) return null;
  const { draft, mealId } = state.editor, fields = validateMealDraft(draft).fields;
  return ticket(state, { id: 'meal', pending: mealId ? 'Guardando cambios…' : 'Guardando comida…', detail: named(fields?.title || draft.title.trim() || 'Comida', fields?.calories), figure: { kind: 'meal' } },
    () => void controller.recover(), () => state.phase === 'duplicate' ? askDuplicate(controller, true) : controller.review());
}
/** One metric, from its sheet or from a tap on Inicio. */
export function metricTicket(controller: DayWriteController, state: DayWriteState): SaveTicket | null {
  const draft = state.intent?.draft ?? state.draft;
  if (!draft || draft.kind !== 'metrics' || !state.background) return null;
  // A refusal clears what was sent; the draft it came from still says which metric it was, and what was entered.
  const intent = state.intent?.intent, sent = intent?.operation === 'metrics' ? intent.changes[0] : undefined;
  const entered = (item: NutritionDayMetric) => sent ? sent.value : draft.metrics[item.id] && metricInputValue(draft.metrics[item.id], item.valueType);
  const metric: NutritionDayMetric | undefined = sent ? findDayMetric(draft.baseline, sent.metricId)
    : draft.baseline.activity.status === 'ok' ? draft.baseline.activity.data.metrics.find(item => { const now = entered(item); return now !== undefined && now !== item.value; }) : undefined;
  const amount = metric && entered(metric), value = metric && amount !== undefined ? metricValue(metric, amount) : undefined;
  const message = metric && value ? `${metric.label}: ${value}` : undefined;
  // Running, the title already names it.
  return ticket(state, { id: 'metric', pending: metric ? `Guardando ${lower(metric.label)}…` : 'Guardando métrica…', detail: saving(state) ? value : message,
    ...(metric && message ? { figure: { kind: 'metric' as const, name: metric.label, message } } : {}) }, () => void controller.recover(), () => controller.review());
}
const lower = (label: string) => /^\p{Lu}\p{Ll}/u.test(label) ? label[0].toLocaleLowerCase('es-AR') + label.slice(1) : label;

/** The day a record went to, when it is not the one on screen. */
const onDay = (title: string, date?: string) => date ? `${title} · ${shortDay(date)}` : title;
type Handlers = { disabled: boolean; onUndo: () => void; onClose: () => void };
/** The confirmation takes the place its «Guardando…» had. `elsewhere`: of another day than the one shown, so its «Deshacer» waits there. */
export function mealDoneTicket(notice: Pick<MealNotice, 'id' | 'date' | 'message' | 'source'>, { disabled, onUndo, onClose }: Handlers, elsewhere = false): SaveTicket {
  return { id: notice.source ?? 'meal', key: notice.id, state: 'done', testID: 'nutrition-meal-notice', title: onDay('Comida registrada', elsewhere ? notice.date : undefined), detail: notice.message, figure: { kind: 'meal' },
    action: elsewhere ? undefined : { label: 'Deshacer', accessibilityLabel: 'Deshacer comida agregada', disabled, onPress: onUndo }, onDismiss: onClose, dismissLabel: 'Descartar aviso de comida' };
}
const UNDONE = ' · deshecho';
export function metricDoneTicket(notice: MetricNotice, { disabled, onUndo, onClose }: Handlers, elsewhere = false): SaveTicket {
  const undone = notice.message.endsWith(UNDONE), message = undone ? notice.message.slice(0, -UNDONE.length) : notice.message, cut = message.lastIndexOf(': ');
  return { id: 'metric', key: notice.id, state: 'done', testID: 'nutrition-metric-notice', title: onDay(undone ? 'Deshecho' : 'Registrado', elsewhere ? notice.date : undefined), detail: message,
    figure: { kind: 'metric', name: message.slice(0, cut), message: notice.message }, disabled,
    action: notice.undo && !elsewhere ? { label: 'Deshacer', accessibilityLabel: 'Deshacer cambio de métrica', disabled, onPress: onUndo } : undefined,
    onDismiss: onClose, dismissLabel: 'Descartar confirmación', dismissTestID: 'metric-notice-dismiss' };
}
/** Something short that runs or just ended, with nothing to add. */
export const plainTicket = (id: string, state: 'pending' | 'done', title: string, more: Partial<SaveTicket> = {}): SaveTicket => ({ id, state, title, ...more });
/** One per record: while a write runs or waits for the person, an older confirmation of the same kind stays behind it. */
export function oneEach(tickets: (SaveTicket | null | undefined | false)[]): SaveTicket[] {
  const seen = new Set<string>();
  return tickets.filter((ticket): ticket is SaveTicket => !!ticket && !seen.has(ticket.id) && !!seen.add(ticket.id));
}
