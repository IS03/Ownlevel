import { parsePlanChangeIntent, parsePlanCreateIntent, parsePlanEatIntent, parsePlanUndoIntent, type PlanChangeIntent, type PlanCreateIntent, type PlanEatIntent, type PlanUndoIntent } from '@/api/nutrition-plan';
import { NutritionIntentRepository, type NutritionStoragePort } from './intent-repository';
export type StoredPlan = { version: 1 } & ({ kind: 'create'; intent: PlanCreateIntent } | { kind: 'change'; intent: PlanChangeIntent } | { kind: 'eat'; intent: PlanEatIntent } | { kind: 'undo'; intent: PlanUndoIntent });
function parseStored(value: unknown): StoredPlan {
  const v = value as { version?: unknown; kind?: unknown; intent?: Record<string, unknown> } | null;
  if (v && typeof v === 'object' && v.version === 1 && v.intent && typeof v.intent === 'object') {
    const { date, ...created } = v.intent, { id, ...targeted } = v.intent, { operationId, ...undone } = v.intent;
    if (v.kind === 'create') { const intent = parsePlanCreateIntent(date, created); if (intent) return { version: 1, kind: 'create', intent }; }
    if (v.kind === 'change') { const intent = parsePlanChangeIntent(id, targeted); if (intent) return { version: 1, kind: 'change', intent }; }
    if (v.kind === 'eat') { const intent = parsePlanEatIntent(id, targeted); if (intent) return { version: 1, kind: 'eat', intent }; }
    if (v.kind === 'undo') { const intent = parsePlanUndoIntent(operationId, undone); if (intent) return { version: 1, kind: 'undo', intent }; }
  }
  throw new Error('Invalid stored meal plan');
}
export class PlanRepository extends NutritionIntentRepository<StoredPlan> {
  constructor(port: NutritionStoragePort, userId: string) { super(port, `ownlevel.nutrition.plan.v1.${encodeURIComponent(userId)}`, parseStored); }
}
