import { NutritionIntentRepository, type NutritionStoragePort } from '@/nutrition/intent-repository';
import { parseWriteIntent, type SupplementWriteIntent } from '@/api/supplements-day';

/** The one write (catalogue or day) waiting for a confirmed answer. No offline queue: it is only resent explicitly with the same key. */
export type StoredSupplementIntent = { version: 1; intent: SupplementWriteIntent };

function parseStored(value: unknown): StoredSupplementIntent {
  const record = typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
  const intent = record ? parseWriteIntent(record.intent) : undefined;
  if (!record || record.version !== 1 || !intent) throw new Error('Invalid supplement intent');
  return { version: 1, intent };
}

/** Per account (`ownlevel.…<userId>`), so a sign-out/sign-in or an account deletion never mixes or leaks it. */
export class SupplementIntentRepository extends NutritionIntentRepository<StoredSupplementIntent> {
  constructor(port: NutritionStoragePort, userId: string) {
    super(port, `ownlevel.supplements.catalog.v1.${encodeURIComponent(userId)}`, parseStored);
  }
}
