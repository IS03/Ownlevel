import { redirectExternalUrl } from '@/integrations/native-intent';

/** Expo Router calls this for the launch URL and for every URL event, before any route is matched. */
export function redirectSystemPath(event: { path: string; initial: boolean }) {
  return redirectExternalUrl(event);
}
