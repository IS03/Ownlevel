import { describe, expect, it } from '@jest/globals';
import { renderHook } from '@testing-library/react-native';

import { useSaveButtonState } from './use-save-button-state';

const run = (steps: [string, string | null][]) => {
  const hook = renderHook(({ phase, message }: { phase: string; message: string | null }) => useSaveButtonState(phase, message),
    { initialProps: { phase: steps[0]![0], message: steps[0]![1] } });
  return steps.map(([phase, message]) => { hook.rerender({ phase, message }); return hook.result.current; });
};

describe('useSaveButtonState', () => {
  it('shows the check only once the server answered with a receipt', () => {
    expect(run([['idle', null], ['pending', null], ['confirmed', null]])).toEqual(['idle', 'saving', 'done']);
  });
  it('is an error when the save comes back refused to the editable form', () => {
    expect(run([['idle', null], ['pending', null], ['idle', 'Ya tenés un alimento con ese nombre.']])).toEqual(['idle', 'saving', 'error']);
  });
  it.each(['uncertain', 'conflict', 'blocked'])('is not an error when the result is %s', phase => {
    expect(run([['idle', null], ['pending', null], [phase, 'No sabemos si se guardó.']])).toEqual(['idle', 'saving', 'idle']);
  });
  it('is not an error for a message that did not come from a save', () => {
    expect(run([['conflict', 'Cambió.'], ['idle', 'Revisá tu borrador antes de guardar otra vez.']])).toEqual(['idle', 'idle']);
    expect(run([['idle', 'Alimento eliminado.']])).toEqual(['idle']);
  });
  it('clears once the message goes away', () => {
    expect(run([['pending', null], ['idle', 'No se pudo.'], ['idle', null]])).toEqual(['saving', 'error', 'idle']);
  });
});
