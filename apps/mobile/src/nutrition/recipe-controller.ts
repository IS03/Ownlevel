import type { MobileApiRequestResult } from '@/api/results';
import type { RecipeIntent, SavedReceipt } from '@/api/nutrition-saved';
import type { RecipeRepository, StoredRecipe } from './recipe-storage';
import { OperationController, type OperationState } from './operation-controller';

export type RecipeState = OperationState<StoredRecipe>;
export type RecipeApi = { create: (intent: RecipeIntent) => Promise<MobileApiRequestResult<SavedReceipt>> };

/** «Guardar como receta», as one operation kept on the device until the server answers. */
export class RecipeController extends OperationController<StoredRecipe, SavedReceipt> {
  constructor(api: RecipeApi, repository: Pick<RecipeRepository, 'read' | 'write' | 'clear'>, invalidate: () => void,
    private newKey = () => `recipe:${Date.now()}:${Math.random().toString(36).slice(2)}`) {
    super(stored => api.create(stored.intent), repository, invalidate, {
      storage: 'No pudimos leer la receta guardada en este teléfono. Comprobá el almacenamiento.',
      uncertain: () => 'No sabemos si se guardó la receta. Comprobalo antes de guardar otra.',
      nothing: () => 'No se guardó la receta.',
    });
  }
  create(build: (idempotencyKey: string) => RecipeIntent | null) {
    const intent = build(this.newKey());
    return intent ? this.start({ version: 1, intent }) : Promise.resolve();
  }
}
