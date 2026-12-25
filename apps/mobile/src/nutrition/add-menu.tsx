import { NutritionGlassButton } from './day-controls';
import type { NutritionAddMenuProps } from './add-menu.types';
/** Without the native menu the four methods are one tap further, inside the sheet. */
export function NutritionAddMenu({ onSearch }: NutritionAddMenuProps & { onSearch?: () => void }) {
  return <NutritionGlassButton icon="plus" label="Agregar comida" wide onPress={onSearch} />;
}
