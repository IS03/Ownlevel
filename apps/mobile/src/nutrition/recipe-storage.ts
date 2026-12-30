import { parseRecipeIntent, type RecipeIntent } from '@/api/nutrition-saved';
import { NutritionIntentRepository, type NutritionStoragePort } from './intent-repository';
export type StoredRecipe = { version: 1; intent: RecipeIntent };
function parseStored(value: unknown): StoredRecipe {
  const v = value as { version?: unknown; intent?: unknown } | null;
  const intent = v && typeof v === 'object' && v.version === 1 ? parseRecipeIntent(v.intent) : undefined;
  if (!intent) throw new Error('Invalid stored recipe');
  return { version: 1, intent };
}
export class RecipeRepository extends NutritionIntentRepository<StoredRecipe> {
  constructor(port: NutritionStoragePort, userId: string) { super(port, `ownlevel.nutrition.recipe.v1.${encodeURIComponent(userId)}`, parseStored); }
}
