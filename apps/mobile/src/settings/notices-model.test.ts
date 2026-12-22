import { describe, expect, it } from '@jest/globals';

import { MUSCLE_GROUP_OPTIONS } from '@/training/exercise-library-model';
import { chosenMuscleGroupsText } from './notices-model';

describe('chosenMuscleGroupsText (#785)', () => {
  it('names nothing when no group is on', () => {
    expect(chosenMuscleGroupsText([], MUSCLE_GROUP_OPTIONS)).toBe('Ninguno elegido.');
  });

  it('names one group', () => {
    expect(chosenMuscleGroupsText(['piernas'], MUSCLE_GROUP_OPTIONS)).toBe('Elegido: Piernas.');
  });

  it('names several in the order of the list, not the order they were tapped', () => {
    expect(chosenMuscleGroupsText(['piernas', 'pecho', 'espalda'], MUSCLE_GROUP_OPTIONS)).toBe('Elegidos: Pecho, Espalda y Piernas.');
  });

  it('ignores a stored value the app does not know', () => {
    expect(chosenMuscleGroupsText(['piernas', 'cola'], MUSCLE_GROUP_OPTIONS)).toBe('Elegido: Piernas.');
  });
});
