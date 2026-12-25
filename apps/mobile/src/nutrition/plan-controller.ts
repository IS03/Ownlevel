import type { MobileApiRequestResult } from '@/api/results';
import type { PlanChangeIntent, PlanChangeReceipt, PlanCreateIntent, PlanCreateReceipt, PlanEatIntent, PlanEatReceipt, PlannedMeal, PlanUndoIntent, PlanUndoReceipt } from '@/api/nutrition-plan';
import { OperationController, type OperationState } from './operation-controller';
import type { PlanRepository, StoredPlan } from './plan-storage';

export type PlanState = OperationState<StoredPlan>;
export type PlanConfirmation = PlanCreateReceipt | PlanChangeReceipt | PlanEatReceipt | PlanUndoReceipt;
export type PlanApi = {
  create: (intent: PlanCreateIntent) => Promise<MobileApiRequestResult<PlanCreateReceipt>>; change: (intent: PlanChangeIntent) => Promise<MobileApiRequestResult<PlanChangeReceipt>>;
  eat: (intent: PlanEatIntent) => Promise<MobileApiRequestResult<PlanEatReceipt>>; undo: (intent: PlanUndoIntent) => Promise<MobileApiRequestResult<PlanUndoReceipt>>;
};
type Edit = Omit<Extract<PlanChangeIntent, { operation: 'edit' }>, 'idempotencyKey' | 'id' | 'updatedAt' | 'operation'>;
const uncertain = { create: 'No sabemos si quedó previsto. Comprobalo antes de volver a preverlo.', change: 'No sabemos si se guardó el cambio en lo previsto. Comprobalo.',
  eat: 'No sabemos si se registró la comida. Comprobalo antes de volver a registrarla.', undo: 'No sabemos si se deshizo. Comprobalo.' };
const nothing = { create: 'No se previó nada.', change: 'No se cambió nada.', eat: 'No se registró nada.', undo: 'No se deshizo nada.' };

/** Plans, changes, registers («Lo comí») and undoes, one operation at a time. */
export class PlanController extends OperationController<StoredPlan, PlanConfirmation> {
  constructor(api: PlanApi, repository: Pick<PlanRepository, 'read' | 'write' | 'clear'>, invalidate: () => void,
    private newKey = () => `plan:${Date.now()}:${Math.random().toString(36).slice(2)}`) {
    super((stored): Promise<MobileApiRequestResult<PlanConfirmation>> => stored.kind === 'create' ? api.create(stored.intent) : stored.kind === 'change' ? api.change(stored.intent)
      : stored.kind === 'eat' ? api.eat(stored.intent) : api.undo(stored.intent), repository, invalidate,
    { storage: 'No pudimos leer lo previsto que quedó guardado en este teléfono. Comprobá el almacenamiento.', uncertain: stored => uncertain[stored.kind], nothing: stored => nothing[stored.kind] });
  }
  create(intent: Omit<PlanCreateIntent, 'idempotencyKey'>) { return this.start({ version: 1, kind: 'create', intent: { ...intent, idempotencyKey: this.newKey() } }); }
  edit(meal: PlannedMeal, edit: Edit) { return this.start({ version: 1, kind: 'change', intent: { ...this.target(meal), operation: 'edit', ...edit } }); }
  remove(meal: PlannedMeal) { return this.start({ version: 1, kind: 'change', intent: { ...this.target(meal), operation: 'remove' } }); }
  /** Brings the values the saved meal or food has now; only when the person asks. */
  refresh(meal: PlannedMeal) { return this.start({ version: 1, kind: 'change', intent: { ...this.target(meal), operation: 'refresh' } }); }
  eat(meal: PlannedMeal, eaten: Pick<PlanEatIntent, 'quantity' | 'mealLabel' | 'time'>) { return this.start({ version: 1, kind: 'eat', intent: { ...this.target(meal), ...eaten } }); }
  undo(operationId: string) { return this.start({ version: 1, kind: 'undo', intent: { operationId, idempotencyKey: this.newKey() } }); }
  private target(meal: PlannedMeal) { return { idempotencyKey: this.newKey(), id: meal.id, updatedAt: meal.updatedAt }; }
}
