import { usePathname, useRouter } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Alert } from 'react-native';

import { useMobileApi } from '@/api';
import { useMobileAuth } from '@/auth';
import type { MobileAuthState } from '@/auth/state';

import { hasOpenSurface, surfaceGeneration } from './open-surfaces';
import { resolveIntegration } from './resolve';
import { integrationStore, type IntegrationAuth, type IntegrationStore } from './store';

/** Screens a request from outside may navigate away from: the four tab roots and its own destinations. Anywhere else may hold a form. */
const INTERRUPTIBLE = new Set(['/home', '/nutrition', '/train', '/progress', '/progress/metrics', '/progress/trends/body']);
/** Still getting into the app: the request waits instead of being refused. */
const ENTERING = new Set(['/', '/sign-in', '/auth/callback']);

export function integrationAuth(state: MobileAuthState): IntegrationAuth {
  switch (state.status) {
    case 'BOOTSTRAPPING': return { status: 'unknown' };
    case 'SIGNED_IN': return { status: 'signed_in', userId: state.session.user.id };
    case 'TRANSIENT_ERROR': return state.session ? { status: 'unconfirmed', userId: state.session.user.id } : { status: 'signed_out' };
    case 'SIGNED_OUT':
    case 'SIGNING_IN': return { status: 'signed_out' };
  }
}

/** `/(tabs)/train` is `/train` once it is the current path. */
function pathOf(href: string) { return href.replace(/\/\([^/]+\)/gu, ''); }

function refuse() {
  Alert.alert('Tenés algo abierto', 'Terminá o salí de lo que estás haciendo y volvé a intentarlo. No tocamos nada.');
}

/**
 * Takes the pending integration request once there is a confirmed session and a safe place to navigate from, resolves it and
 * opens its destination. It renders nothing and writes nothing.
 */
export function IntegrationIntentHost({ store = integrationStore }: { store?: IntegrationStore }) {
  const { state } = useMobileAuth();
  const { client } = useMobileApi();
  const router = useRouter();
  const pathname = usePathname();
  const current = useRef(pathname);
  const moves = useRef(0);
  useLayoutEffect(() => {
    if (current.current !== pathname) moves.current += 1;
    current.current = pathname;
    store.locate(pathname);
  }, [pathname, store]);
  const revision = useSyncExternalStore(store.subscribe, store.getRevision, store.getRevision);
  // In the commit itself: a loss of the session is known before anything is taken, and before a read in flight can answer.
  useLayoutEffect(() => { store.setAuth(integrationAuth(state)); }, [state, store]);

  useEffect(() => {
    if (!client || ENTERING.has(pathname)) return;
    const pending = store.takePending();
    if (!pending) return;
    if (!INTERRUPTIBLE.has(pathname) || hasOpenSurface()) { refuse(); return; }
    const epoch = store.getEpoch(), moved = moves.current, surfaces = surfaceGeneration();
    void resolveIntegration(client, pending).then(outcome => {
      // A newer request, a lost session, another account or too long a read: this answer is nobody's.
      if (!store.isCurrent(epoch, pending)) return;
      if (!INTERRUPTIBLE.has(current.current) || hasOpenSurface()) { refuse(); return; }
      // They changed screens, or opened something and closed it, while we were reading. They moved on.
      if (moves.current !== moved || surfaceGeneration() !== surfaces) return;
      if (outcome.request) store.offer(outcome.request, { from: current.current, to: pathOf(outcome.href) });
      router.navigate(outcome.href);
      if (outcome.notice) Alert.alert(outcome.notice);
    });
  }, [client, pathname, revision, router, state, store]);

  return null;
}
