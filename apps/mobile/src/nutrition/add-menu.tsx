import type { NutritionAddMenuProps } from './add-menu.types';
import { NutritionGlassFace } from './day-controls';
import { MealAddMenu } from './meal-add-menu';

export function NutritionAddMenu(props: NutritionAddMenuProps) {
  return <MealAddMenu {...props} face={<NutritionGlassFace icon="plus" label="Agregar comida" wide />} height={50} />;
}
