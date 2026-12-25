import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { MobileApiClient } from '@/api/client';
import { copyMeals, undoMealCopy } from '@/api/nutrition-meal-copy';
import { MealCopyController, type CopyState } from './copy-controller';
import { MealCopyRepository } from './copy-storage';
export function useCopyController(client: MobileApiClient | null, userId: string, invalidate: () => void) {
  const [current, setCurrent] = useState<{ client: MobileApiClient; userId: string; controller: MealCopyController; state: CopyState } | null>(null);
  useEffect(() => {
    if (!client) return;
    const lifetime = new AbortController();
    const controller = new MealCopyController({ copy: intent => copyMeals(client, intent, lifetime.signal), undo: intent => undoMealCopy(client, intent, lifetime.signal) },
      new MealCopyRepository(AsyncStorage, userId), invalidate);
    const unsubscribe = controller.subscribe(() => setCurrent({ client, userId, controller, state: controller.getSnapshot() }));
    void controller.initialize();
    return () => { unsubscribe(); controller.dispose(); lifetime.abort(); };
  }, [client, userId, invalidate]);
  return current?.client === client && current.userId === userId ? current : null;
}
