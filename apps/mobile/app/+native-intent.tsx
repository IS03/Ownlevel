import { redirectExternalUrl } from '@/integrations/native-intent';

/** Expo Router calls this for the launch URL and for every URL event, before any route is matched. */
export function redirectSystemPath(event: { path: string; initial: boolean }) {
  // F4 spike (spike/f4-catalogo only, never merged): ownlevel-dev://spike opens the simulator harness in development builds.
  if (__DEV__ && /^(?:[a-z-]+:\/\/)?\/?spike(?:[/?]|$)/.test(event.path)) return '/spike';
  return redirectExternalUrl(event);
}
