import type { MobileApiRequestResult } from '@/api/results';
import type { MealCopyIntent, MealCopyReceipt, MealCopyUndoIntent, MealCopyUndoReceipt } from '@/api/nutrition-meal-copy';
import type { MealCopyRepository, StoredCopy } from './copy-storage';
import { OperationController, type OperationState } from './operation-controller';

export type CopyState = OperationState<StoredCopy>;
export type CopyApi = { copy: (intent: MealCopyIntent) => Promise<MobileApiRequestResult<MealCopyReceipt>>; undo: (intent: MealCopyUndoIntent) => Promise<MobileApiRequestResult<MealCopyUndoReceipt>> };
export type CopyConfirmation = MealCopyReceipt | MealCopyUndoReceipt;

/** Copies a group of meals, and undoes it, as one operation each. */
export class MealCopyController extends OperationController<StoredCopy, CopyConfirmation> {
  constructor(api: CopyApi, repository: Pick<MealCopyRepository, 'read' | 'write' | 'clear'>, invalidate: () => void,
    private newKey = () => `copy:${Date.now()}:${Math.random().toString(36).slice(2)}`) {
    super(stored => stored.kind === 'copy' ? api.copy(stored.intent) : api.undo(stored.intent), repository, invalidate, {
      storage: 'No pudimos leer la copia guardada en este teléfono. Comprobá el almacenamiento.',
      uncertain: stored => stored.kind === 'copy' ? 'No sabemos si se copió. Comprobalo antes de volver a copiar.' : 'No sabemos si se deshizo la copia. Comprobalo.',
      nothing: stored => stored.kind === 'copy' ? 'No se copió nada.' : 'No se deshizo nada.',
    });
  }
  copy(build: (idempotencyKey: string) => MealCopyIntent) { return this.start({ version: 1, kind: 'copy', intent: build(this.newKey()) }); }
  undo(operationId: string) { return this.start({ version: 1, kind: 'undo', intent: { operationId, idempotencyKey: this.newKey() } }); }
}
