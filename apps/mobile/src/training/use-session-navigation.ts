import { useEffect, useState, useSyncExternalStore } from 'react';
import { Keyboard, Platform } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSessionPresenceStore } from './session-presence-provider';
import type { SessionPresence } from './session-presence-store';
import { useRestCountdown } from './use-rest-countdown';

const absent: SessionPresence = { session: null, timer: null, unavailable: false, recovery: false };
const getAbsent = () => absent;
const noSubscription = () => () => {};

const IN_TRAINING = /^\/train(\/|$)/;

/** Navigation observes the existing owner-scoped session; it never creates a controller or writes. */
export function useSessionNavigation() {
  const store = useSessionPresenceStore();
  const presence = useSyncExternalStore(store?.subscribe ?? noSubscription, store?.getSnapshot ?? getAbsent, store?.getSnapshot ?? getAbsent);
  const pathname = usePathname();
  const router = useRouter();
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const shown = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hidden = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);
  const seconds = useRestCountdown(presence.timer, false);
  const inSession = !!presence.session && pathname === `/train/session/${presence.session.id}`;
  const sessionId = presence.session?.id ?? null;
  return {
    ...presence, seconds, inSession, keyboardVisible,
    // The detached "back to the workout" tab: an active workout, seen from another section (#1011). Entrenar
    // already offers the way back, so there the bar keeps its full width. The tab set changes in place (expo-router patched not to remount the tabs), so UIKit animates it.
    showReturn: !!sessionId && !IN_TRAINING.test(pathname),
    showRest: !!presence.session && !!presence.timer && seconds > 0 && !inSession && !keyboardVisible,
    openSession: () => {
      if (presence.session) router.navigate({ pathname: '/(tabs)/train/session/[id]', params: { id: presence.session.id } });
    },
  };
}

export type SessionNavigation = ReturnType<typeof useSessionNavigation>;

/**
 * iOS 26 brings the detached tab and the bottom accessory. Compare the major only: iOS reports a string, and a patch release has three
 * parts ("27.3.1"), which `Number` turns into NaN; that sent an up-to-date iPhone to the dock that floats above the bar (#1011).
 */
export function hasNativeSessionNavigation(os: string, version: string | number | undefined): boolean {
  return os === 'ios' && Number.parseInt(String(version), 10) >= 26;
}
export const supportsNativeSessionNavigation = hasNativeSessionNavigation(Platform.OS, Platform.Version);
