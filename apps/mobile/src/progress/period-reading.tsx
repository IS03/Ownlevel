import type { ComponentProps } from 'react';

import { PreviousReading } from '@/design-system';
import { ProgressRangeHold } from './progress-range-context';

/**
 * A reading of the chosen period. While the next period loads, the previous one stays dimmed and out of reach, and everything inside
 * keeps naming the period it was read for: old numbers never sit under the new dates.
 */
export function PeriodReading(props: ComponentProps<typeof PreviousReading>) {
  return <ProgressRangeHold active={props.active}><PreviousReading {...props} /></ProgressRangeHold>;
}
