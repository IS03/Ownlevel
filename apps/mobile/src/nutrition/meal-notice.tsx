import { TransientNotice } from '@/design-system';
import { useMealNoticeText } from '@/home/home-view';
import type { MealNotice } from './use-meal-notice';
/**
 * "comida · kcal · Deshacer": dismissible by swipe or the VoiceOver action (only hides it; the undo window is the owner's).
 * Pending shows no actions. One at a time (#635): render it with `key={notice.id}` so a replacement is a new element.
 */
export function MealAddedNotice({ notice, disabled, pending, onUndo, onClose }: { notice: MealNotice; disabled: boolean; pending: boolean; onUndo: () => void; onClose: () => void }) {
  const message = useMealNoticeText(notice.message);
  return <TransientNotice testID="nutrition-meal-notice" placement="tab" message={pending ? 'Deshaciendo…' : message} state={pending ? 'pending' : 'done'}
    action={{ label: 'Deshacer', accessibilityLabel: 'Deshacer comida agregada', disabled, onPress: onUndo }} onDismiss={onClose} dismissLabel="Descartar aviso de comida" />;
}
