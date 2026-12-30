import { NoticeOutlet } from '@/design-system';
import { mealDoneTicket, metricDoneTicket, plainTicket } from './save-tickets';
import type { MealNotice } from './use-meal-notice';
import type { MetricNotice } from './use-metric-entry';

type Handlers = { testID?: string; disabled: boolean; pending?: boolean; onUndo: () => void; onClose: () => void };
/** The confirmations as the screens show them: through the shared capsule. */
export const MealCapsule = ({ notice, pending, testID, ...on }: Handlers & { notice: MealNotice }) =>
  <NoticeOutlet testID={testID} tickets={[pending ? plainTicket('meal', 'pending', 'Deshaciendo…') : mealDoneTicket(notice, on)]} />;
export const MetricCapsule = ({ notice, pending, testID, ...on }: Handlers & { notice: MetricNotice }) =>
  <NoticeOutlet testID={testID} tickets={[pending ? plainTicket('metric', 'pending', 'Deshaciendo…', { testID: 'nutrition-metric-notice' }) : metricDoneTicket(notice, on)]} />;
