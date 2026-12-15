import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type PropsWithChildren, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';

import { useMobileApi } from '@/api';
import { fetchSupplementCatalog, mutateSupplement } from '@/api/supplements';
import { useMobileAuth } from '@/auth';
import { SupplementController, type SupplementState } from './controller';
import { SupplementIntentRepository } from './storage';

const Context = createContext<SupplementController | null | undefined>(undefined);

/**
 * The single SupplementController of the signed-in account (one catalogue, one durable intent
 * `ownlevel.supplements.catalog.v1.<userId>`). A user switch disposes it: nothing of one account is shown to another.
 */
export function SupplementsProvider({ children }: PropsWithChildren) {
  const { client } = useMobileApi();
  const { session } = useMobileAuth();
  const userId = session?.user.id ?? null;
  const controller = useMemo(() => {
    if (!client || !userId) return null;
    return new SupplementController(
      { read: () => fetchSupplementCatalog(client), write: intent => mutateSupplement(client, intent) },
      new SupplementIntentRepository(AsyncStorage, userId),
    );
  }, [client, userId]);
  useEffect(() => {
    if (!controller) return undefined;
    void controller.initialize();
    return () => controller.dispose();
  }, [controller]);
  return <Context.Provider value={controller}>{children}</Context.Provider>;
}

const idle: SupplementState = { load: 'loading', catalog: null, write: 'idle', intent: null, notice: null, completed: null };
const none = () => () => undefined;

/** The account's controller and its state; `controller` is null while signed out. */
export function useSupplements() {
  const controller = useContext(Context);
  if (controller === undefined) throw new Error('useSupplements must be used inside SupplementsProvider');
  const state = useSyncExternalStore(controller?.subscribe ?? none, controller?.getSnapshot ?? (() => idle), controller?.getSnapshot ?? (() => idle));
  return { controller, state };
}
