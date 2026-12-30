import type { CopyConfirmation, MealCopyController } from './copy-controller';
import type { PlanConfirmation, PlanController } from './plan-controller';
import type { RecipeController } from './recipe-controller';
import { mealCount, shortDay } from './copy-model';
import { useOperationNotice, type OperationNotice } from './use-operation-notice';

const copied = (done: CopyConfirmation): OperationNotice => done.status === 'copied'
  ? { operationId: done.operationId, message: `${mealCount(done.meals.length)} ${done.meals.length === 1 ? 'copiada' : 'copiadas'} a ${shortDay(done.date)}` }
  : { operationId: null, message: 'Copia deshecha' };
export const useCopyNotice = (controller: MealCopyController | undefined) => useOperationNotice('meal-copy', controller, copied);

const planned = (done: PlanConfirmation): OperationNotice => done.status === 'planned'
  ? { operationId: done.operationId, message: `${done.meals.length === 1 ? 'Previsto' : `${mealCount(done.meals.length)} previstas`} para ${shortDay(done.date)}` }
  : done.status === 'eaten' ? { operationId: done.operationId, message: 'Comida registrada' }
  : { operationId: null, message: done.status === 'removed' ? 'Previsto quitado' : done.status === 'saved' ? 'Previsto actualizado' : 'Listo, deshecho' };
export const usePlanNotice = (controller: PlanController | undefined) => useOperationNotice('meal-plan', controller, planned);

/** A recipe has nothing to undo here: it is removed from «Comidas guardadas», like any other. */
const recipeSaved = (): OperationNotice => ({ operationId: null, message: 'Receta guardada en tus comidas' });
export const useRecipeNotice = (controller: RecipeController | undefined) => useOperationNotice('meal-recipe', controller, recipeSaved);
