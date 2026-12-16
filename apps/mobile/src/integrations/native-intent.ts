import { iosVariant } from '@/config/ios-variant';
import { nutritionToday } from '@/nutrition/day-format';

import { classifyExternalUrl, type LinkContext } from './link';
import { integrationStore, type IntegrationStore } from './store';

/**
 * The single gate between a URL from outside and Expo Router, for the launch URL and for every later event.
 * The router only ever receives the OAuth callback, the two links the app itself produces, or the root. A catalog link is queued
 * for `IntegrationIntentHost` and anything else is dropped: with the app running, returning null means no navigation at all.
 */
export function redirectExternalUrl(
  { path, initial }: { path: string; initial: boolean },
  store: IntegrationStore = integrationStore,
  context: LinkContext = { scheme: iosVariant().scheme, today: nutritionToday(), devClient: __DEV__ },
): string | null {
  const nowhere = initial ? '/' : null;
  try {
    const link = classifyExternalUrl(path, context);
    switch (link.kind) {
      case 'auth':
      case 'legacy':
        return path;
      case 'action':
        store.receive(link.action, link.params, path);
        return nowhere;
      case 'root':
      case 'rejected':
        return nowhere;
    }
  } catch {
    // A link must never crash the app, and the URL is never logged: it may carry a callback code.
    return nowhere;
  }
}
