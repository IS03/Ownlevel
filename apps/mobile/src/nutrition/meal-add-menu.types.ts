import type { ReactNode } from 'react';

export const MEAL_ADD_CHOICES = ['Buscar', 'A mano', 'Rápido', 'Alimento por cantidad', 'Plato'] as const;

/** One menu shared by Inicio and Nutrición. The face belongs to each screen. */
export type MealAddMenuProps = {
  face: ReactNode;
  onSearch?: () => void;
  onManual?: () => void;
  onQuick?: () => void;
  onFood?: () => void;
  onPlate?: () => void;
  testID?: string;
  height?: number;
  onLayoutContent?: () => void;
};
