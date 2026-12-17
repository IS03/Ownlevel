import { useState } from 'react';

import type { SaveButtonState } from '@/design-system';

/**
 * What the Guardar of a library editor shows for its controller's phase. `done` only once the server answered with a receipt
 * (`confirmed`); `error` only when a save came back refused to an editable form (`pending` to `idle` with a message). An unknown
 * result (`uncertain`), a conflict and a blocked journal are neither: they keep their own message and recovery.
 */
export function useSaveButtonState(phase: string, message: string | null): SaveButtonState {
  const [seen, setSeen] = useState(phase);
  const [refused, setRefused] = useState(false);
  if (seen !== phase) {
    setSeen(phase);
    setRefused(seen === 'pending' && phase === 'idle');
  }
  if (phase === 'pending') return 'saving';
  if (phase === 'confirmed') return 'done';
  return refused && phase === 'idle' && message ? 'error' : 'idle';
}
