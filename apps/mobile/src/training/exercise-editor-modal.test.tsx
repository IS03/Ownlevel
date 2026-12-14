import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import { ExerciseEditorModal } from './exercise-editor-modal';

jest.mock('expo-glass-effect', () => ({ isGlassEffectAPIAvailable: () => false, isLiquidGlassAvailable: () => false }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('./routine-form-sheet', () => ({ RoutineFormSheet: ({ children }: { children: React.ReactNode }) => children }));

const originalWindow = Dimensions.get('window');
afterEach(() => Dimensions.set({ window: originalWindow }));

function renderEditor(mode: 'light' | 'dark', { width = 390, fontScale = 1 } = {}) {
  Dimensions.set({ window: { ...originalWindow, width, fontScale } });
  const save = jest.fn<React.ComponentProps<typeof ExerciseEditorModal>['onSave']>().mockResolvedValue(null);
  const view = render(<OwnlevelThemeProvider initialMode={mode}>
    <ExerciseEditorModal createIdempotencyKey={() => 'exercise-key'} initialName="Press inclinado" pending={false}
      target={{ mode: 'create' }} onSave={save} onClose={jest.fn()} />
  </OwnlevelThemeProvider>);
  return { ...view, save };
}

describe('ExerciseEditorModal editorial rows', () => {
  it.each(['light', 'dark'] as const)('integrates Músculo and preserves the default field surfaces in %s mode', async mode => {
    const { getByLabelText, getByRole, getByTestId, save } = renderEditor(mode);
    expect(StyleSheet.flatten(getByTestId('exercise-editor-details').props.style)?.backgroundColor).toBeUndefined();
    expect(StyleSheet.flatten(getByTestId('exercise-editor-muscle-row').props.style)).toMatchObject({ flexDirection: 'row' });
    const muscle = getByLabelText('Músculo específico');
    const muscleStyle = StyleSheet.flatten(muscle.props.style);
    expect(muscleStyle).toMatchObject({ backgroundColor: 'transparent', borderWidth: 0 });
    expect(muscleStyle.experimental_backgroundImage).toBeUndefined();
    for (const label of ['Nombre del ejercicio', 'Notas']) {
      const style = StyleSheet.flatten(getByLabelText(label).props.style);
      expect(style.backgroundColor).not.toBe('transparent');
      expect(style.experimental_backgroundImage).toBeDefined();
    }
    fireEvent.changeText(muscle, 'Porción clavicular');
    fireEvent.press(getByRole('button', { name: 'Crear ejercicio' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ muscleGroupLabel: 'Porción clavicular' }), [], 'exercise-key'));
  });

  it.each([{ width: 320, fontScale: 1 }, { width: 390, fontScale: 1.5 }])('stacks the editable row at width $width and font scale $fontScale', dimensions => {
    const { getByLabelText, getByTestId } = renderEditor('light', dimensions);
    expect(StyleSheet.flatten(getByTestId('exercise-editor-muscle-row').props.style)).toMatchObject({ flexDirection: 'column' });
    expect(getByLabelText('Músculo específico').props.editable).toBe(true);
  });
});
