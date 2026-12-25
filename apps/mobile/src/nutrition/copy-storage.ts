import { parseMealCopyIntent, parseMealCopyUndoIntent, type MealCopyIntent, type MealCopyUndoIntent } from '@/api/nutrition-meal-copy';
import { NutritionIntentRepository, type NutritionStoragePort } from './intent-repository';
export type StoredCopy = { version: 1; kind: 'copy'; intent: MealCopyIntent } | { version: 1; kind: 'undo'; intent: MealCopyUndoIntent };
function parseStored(value: unknown): StoredCopy {
  const v = value as { version?: unknown; kind?: unknown; intent?: Record<string, unknown> } | null;
  if (v && typeof v === 'object' && v.version === 1 && v.intent && typeof v.intent === 'object') {
    if (v.kind === 'copy') {
      const { date, ...body } = v.intent, intent = parseMealCopyIntent(date, body);
      if (intent) return { version: 1, kind: 'copy', intent };
    }
    if (v.kind === 'undo') {
      const { operationId, ...body } = v.intent, intent = parseMealCopyUndoIntent(operationId, body);
      if (intent) return { version: 1, kind: 'undo', intent };
    }
  }
  throw new Error('Invalid stored meal copy');
}
export class MealCopyRepository extends NutritionIntentRepository<StoredCopy> {
  constructor(port: NutritionStoragePort, userId: string) { super(port, `ownlevel.nutrition.meal-copy.v1.${encodeURIComponent(userId)}`, parseStored); }
}
