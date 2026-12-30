import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { MobileApiClient } from '@/api/client';
import { createRecipeFromMeals } from '@/api/nutrition-saved';
import { RecipeController, type RecipeState } from './recipe-controller';
import { RecipeRepository } from './recipe-storage';
export function useRecipeController(client: MobileApiClient | null, userId: string, invalidate: () => void) {
  const [current, setCurrent] = useState<{ client: MobileApiClient; userId: string; controller: RecipeController; state: RecipeState } | null>(null);
  useEffect(() => {
    if (!client) return;
    const lifetime = new AbortController();
    const controller = new RecipeController({ create: intent => createRecipeFromMeals(client, intent, lifetime.signal) }, new RecipeRepository(AsyncStorage, userId), invalidate);
    const unsubscribe = controller.subscribe(() => setCurrent({ client, userId, controller, state: controller.getSnapshot() }));
    void controller.initialize();
    return () => { unsubscribe(); controller.dispose(); lifetime.abort(); };
  }, [client, userId, invalidate]);
  return current?.client === client && current.userId === userId ? current : null;
}
