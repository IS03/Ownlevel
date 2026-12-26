import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type PropsWithChildren, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useMobileApi } from '@/api';
import { createMobileApiClient, type MobileApiClient } from '@/api/client';
import { bindAuthToOwner } from '@/api/owner-auth';
import { confirmedReads, invalidateConfirmedReads, settledWritesFor } from '@/api/confirmed-read-cache';
import { shouldRefreshOnForeground } from '@/api/resource';
import { fetchSupplementCatalog } from '@/api/supplements';
import { fetchSupplementDay, writeSupplement } from '@/api/supplements-day';
import { useMobileAuth } from '@/auth';
import { SupplementController, type SupplementState } from './controller';
import { SupplementIntentRepository } from './storage';
import { homeDay } from '@/home/home-day';
import { noticePreferences, useNoticePreferences } from '@/notices/notice-preferences';
import { publishSupplementReminderState } from './reminder-state';

const Context = createContext<SupplementController | null | undefined>(undefined);

/**
 * The single SupplementController of the signed-in account (one catalogue, one durable intent
 * `ownlevel.supplements.catalog.v1.<userId>`). Its API client is bound to that account: every token and revalidation must
 * belong to it, so work still in flight after an account switch can never go out with the new account's token. A switch
 * also aborts that work and disposes the controller; the previous account's intent stays in its own journal.
 */
export function SupplementsProvider({ children }: PropsWithChildren) {
  // `client` is the app's shared client: its read cache is what Nutrición and Inicio show, so it is the one a nutritional effect invalidates.
  const { client: appClient, config, runtime } = useMobileApi();
  const { getAccessTokenForApi, revalidateApiSession, session } = useMobileAuth();
  const userId = session?.user.id ?? null;
  const noticeSettings = useNoticePreferences(userId);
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
    // Reads have their own signal: losing authorization cancels them without touching a write in flight.
    let reads = new AbortController();
    const client: MobileApiClient = createMobileApiClient({
      auth: bindAuthToOwner({
        getAccessToken: () => auth.current.getAccessTokenForApi(),
        revalidateAfterUnauthorized: rejected => auth.current.revalidateApiSession(rejected),
      }, userId, () => currentOwner.current),
      config, runtime,
    });
    const controller = new SupplementController(
      {
        read: () => fetchSupplementCatalog(client, reads.signal),
        readDay: date => fetchSupplementDay(client, date, reads.signal),
        write: intent => writeSupplement(client, intent, life.signal),
        abandonReads: () => { reads.abort(); reads = new AbortController(); },
      },
      new SupplementIntentRepository(AsyncStorage, userId),
      undefined, undefined,
      // Settled writes elsewhere that can move a day (a finished session, a Nutrición mark or meal): the app client's own counter.
      () => settledWritesFor(appClient, ['training', 'nutrition']),
    );
    setCurrent({ userId, controller });
    publishSupplementReminderState(userId, controller.getSnapshot());
    // Suplementos has two memories: this controller, and the app client's read cache (history, measures of Explorar). A
    // denial seen by either drops both. `appClient` belongs to this same account, and the link dies with the controller.
    const cache = appClient ? confirmedReads(appClient) : null;
    const unlinkOut = controller.onDenied(result => cache?.denySupplements(result));
    const unlinkIn = cache?.onSupplementsDenied(() => controller.revokeFromOutside());
    // Only the journal at start: the catalogue is read by the administration screens and the day by whoever shows it.
    void controller.initializeJournal();
    // A confirmed write that touched a meal moves what Nutrición and Inicio retain. Their reads live in the app client's cache
    // (this controller has its own client), so it is invalidated here, once per settled write; mounted screens re-read from it.
    let seen = 0;
    let write = controller.getSnapshot().write;
    const unsubscribe = controller.subscribe(() => {
      publishSupplementReminderState(userId, controller.getSnapshot());
      // History, its calendar and the supplement measures of Explorar are presentation reads of the app client: once a write
      // stops being in flight (confirmed, refused because the truth had moved, or uncertain because it may have applied) they
      // are read again where they are shown. Nothing here sends or repeats a write.
      const previousWrite = write;
      write = controller.getSnapshot().write;
      if (previousWrite === 'pending' && write !== 'pending' && appClient) {
        try { invalidateConfirmedReads(appClient, '/api/mobile/v1/supplements'); } catch { /* a later focus read still revalidates */ }
      }
      const completed = controller.getSnapshot().completed;
      if (!completed || completed.seq <= seen) return;
      seen = completed.seq;
      if (completed.operation === 'delete' && completed.supplementId) void noticePreferences(userId).setSupplementAlert(completed.supplementId, false);
      if (completed.nutritionTouched && appClient) {
        const before = settledWritesFor(appClient, ['training', 'nutrition']);
        try { invalidateConfirmedReads(appClient, `/api/mobile/v1/nutrition/days/${completed.date ?? 'x'}`); } catch { /* a later focus read still revalidates */ }
        // This invalidation is our own write's: the days read up to now were not moved by it, so they do not read again for it.
        controller.absorbExternal(before, settledWritesFor(appClient, ['training', 'nutrition']));
      }
    });
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', next => {
      if (shouldRefreshOnForeground(previous, next)) controller.foreground();
      previous = next;
    });
    return () => { subscription.remove(); unsubscribe(); publishSupplementReminderState(userId, null); unlinkIn?.(); unlinkOut(); controller.dispose(); reads.abort(); life.abort(); };
  }, [appClient, config, runtime, userId]);
  const controller = current?.userId === userId ? current.controller : null;
  const wantsReminders = noticeSettings.ready && noticeSettings.preferences.supplementRemindersEnabled
    && Object.values(noticeSettings.preferences.supplementAlerts).some(Boolean);
  useEffect(() => {
    if (!controller || !wantsReminders) return undefined;
    let date = homeDay().today;
    let stop = controller.watchDay(date);
    void controller.initialize();
    void controller.refreshDay(date);
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      const current = homeDay().today;
      if (current !== date) { stop(); date = current; stop = controller.watchDay(date); }
      void controller.refresh();
      void controller.refreshDay(date);
    });
    return () => { subscription.remove(); stop(); };
  }, [controller, wantsReminders]);
  return <Context.Provider value={controller}>{children}</Context.Provider>;
}

const idle: SupplementState = { load: 'loading', catalog: null, days: {}, write: 'blocked', intent: null, notice: null, completed: null };
const none = () => () => undefined;

/** Like `useSupplements`, but outside a provider (a surface rendered on its own) the controller is simply absent. */
export function useOptionalSupplements() {
  const controller = useContext(Context) ?? null;
  const state = useSyncExternalStore(controller?.subscribe ?? none, controller?.getSnapshot ?? (() => idle), controller?.getSnapshot ?? (() => idle));
  return { controller, state };
}

/** The account's controller and its state; `controller` is null while signed out. */
export function useSupplements() {
  const controller = useContext(Context);
  if (controller === undefined) throw new Error('useSupplements must be used inside SupplementsProvider');
  const state = useSyncExternalStore(controller?.subscribe ?? none, controller?.getSnapshot ?? (() => idle), controller?.getSnapshot ?? (() => idle));
  return { controller, state };
}
