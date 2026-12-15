import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type PropsWithChildren, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useMobileApi } from '@/api';
import { createMobileApiClient, type MobileApiClient } from '@/api/client';
import { bindAuthToOwner } from '@/api/owner-auth';
import { shouldRefreshOnForeground } from '@/api/resource';
import { fetchSupplementCatalog, mutateSupplement } from '@/api/supplements';
import { useMobileAuth } from '@/auth';
import { SupplementController, type SupplementState } from './controller';
import { SupplementIntentRepository } from './storage';

const Context = createContext<SupplementController | null | undefined>(undefined);

/**
 * The single SupplementController of the signed-in account (one catalogue, one durable intent
 * `ownlevel.supplements.catalog.v1.<userId>`). Its API client is bound to that account: every token and revalidation must
 * belong to it, so work still in flight after an account switch can never go out with the new account's token. A switch
 * also aborts that work and disposes the controller; the previous account's intent stays in its own journal.
 */
export function SupplementsProvider({ children }: PropsWithChildren) {
  const { config, runtime } = useMobileApi();
  const { getAccessTokenForApi, revalidateApiSession, session } = useMobileAuth();
  const userId = session?.user.id ?? null;
  const currentOwner = useRef<string | null>(userId);
  useEffect(() => { currentOwner.current = userId; }, [userId]);
  // Latest auth functions without recreating the controller (and losing its state) on every auth render.
  const auth = useRef({ getAccessTokenForApi, revalidateApiSession });
  useEffect(() => { auth.current = { getAccessTokenForApi, revalidateApiSession }; });
  // Created inside the effect (and torn down by its cleanup), so a remount never reuses a disposed controller or an aborted signal.
  const [current, setCurrent] = useState<{ userId: string; controller: SupplementController } | null>(null);
  useEffect(() => {
    if (!config || !runtime || !userId) return undefined;
    const life = new AbortController();
    const client: MobileApiClient = createMobileApiClient({
      auth: bindAuthToOwner({
        getAccessToken: () => auth.current.getAccessTokenForApi(),
        revalidateAfterUnauthorized: rejected => auth.current.revalidateApiSession(rejected),
      }, userId, () => currentOwner.current),
      config, runtime,
    });
    const controller = new SupplementController(
      { read: () => fetchSupplementCatalog(client, life.signal), write: intent => mutateSupplement(client, intent, life.signal) },
      new SupplementIntentRepository(AsyncStorage, userId),
    );
    setCurrent({ userId, controller });
    void controller.initialize();
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', next => {
      if (shouldRefreshOnForeground(previous, next)) void controller.refresh();
      previous = next;
    });
    return () => { subscription.remove(); controller.dispose(); life.abort(); };
  }, [config, runtime, userId]);
  const controller = current?.userId === userId ? current.controller : null;
  return <Context.Provider value={controller}>{children}</Context.Provider>;
}

const idle: SupplementState = { load: 'loading', catalog: null, write: 'blocked', intent: null, notice: null, completed: null };
const none = () => () => undefined;

/** The account's controller and its state; `controller` is null while signed out. */
export function useSupplements() {
  const controller = useContext(Context);
  if (controller === undefined) throw new Error('useSupplements must be used inside SupplementsProvider');
  const state = useSyncExternalStore(controller?.subscribe ?? none, controller?.getSnapshot ?? (() => idle), controller?.getSnapshot ?? (() => idle));
  return { controller, state };
}
