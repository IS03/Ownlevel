import { isIntegrationActionId, validateIntegrationParams, type IntegrationActionId, type IntegrationParams } from './catalog';

/**
 * What a URL that reached the app from outside is allowed to be. Pure: no router, no session, no clock.
 * - `root`: the app was opened with no destination.
 * - `auth`: the OAuth callback, handled unchanged by the auth layer.
 * - `legacy`: one of the two links the app itself produces (training and unfinished-meal Live Activities).
 * - `action`: an `i/<id>` link of the catalog.
 * - `rejected`: anything else. It never reaches the router.
 */
export type ExternalLink =
  | { kind: 'root' }
  | { kind: 'auth' }
  | { kind: 'legacy' }
  | { kind: 'action'; action: IntegrationActionId; params: IntegrationParams }
  | { kind: 'rejected'; reason: RejectReason };

export type RejectReason =
  | 'malformed' | 'scheme' | 'too_long' | 'encoding' | 'unknown_path' | 'unknown_action' | 'duplicate_param' | 'invalid_date';

export type LinkContext = {
  /** The scheme of this variant (`ownlevel-dev` or `ownlevel-daily`). No other scheme is ours. */
  scheme: string;
  /** Civil date of the app's day, to reject future dates. */
  today: string;
  /** Development builds: opened by the dev client with its own URL, and `Linking.createURL` puts the Metro `host:port` in the app's own links. */
  devClient: boolean;
};

const MAX_LENGTH = 512;
const MAX_PAIRS = 8;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const TRAINING_SESSION = new RegExp(`^train/session/${UUID}$`, 'iu');
const rejected = (reason: RejectReason): ExternalLink => ({ kind: 'rejected', reason });

function parseQuery(query: string): { ok: true; values: Record<string, string> } | { ok: false; reason: RejectReason } {
  const values: Record<string, string> = Object.create(null) as Record<string, string>;
  if (query === '') return { ok: true, values };
  const pairs = query.split('&');
  if (pairs.length > MAX_PAIRS) return { ok: false, reason: 'too_long' };
  for (const pair of pairs) {
    const equals = pair.indexOf('=');
    if (equals <= 0) return { ok: false, reason: 'malformed' };
    let key: string, value: string;
    try {
      key = decodeURIComponent(pair.slice(0, equals));
      value = decodeURIComponent(pair.slice(equals + 1));
    } catch { return { ok: false, reason: 'encoding' }; }
    // Printable ASCII only, and nothing that would decode a second time into something else.
    if (!/^[a-z][a-z_]{0,31}$/u.test(key) || !/^[\x21-\x7e]{0,64}$/u.test(value) || /[%&=?#/\\]/u.test(value)) return { ok: false, reason: 'encoding' };
    if (key in values) return { ok: false, reason: 'duplicate_param' };
    values[key] = value;
  }
  return { ok: true, values };
}

export function classifyExternalUrl(url: unknown, context: LinkContext): ExternalLink {
  if (typeof url !== 'string') return rejected('malformed');
  const match = /^([a-z][a-z0-9+.-]*):(.*)$/isu.exec(url);
  if (!match) return rejected('malformed');
  if (match[1].toLowerCase() !== context.scheme.toLowerCase()) return rejected('scheme');
  // `scheme://path` and `scheme:///path` are the same link; a fourth slash is not.
  const slashes = /^\/*/u.exec(match[2])![0].length;
  if (slashes > 3) return rejected('malformed');
  let rest = match[2].slice(slashes);
  if (context.devClient && slashes === 2) rest = rest.replace(/^(?:[a-z0-9.-]+|\[[0-9a-f:.]+\]):\d{1,5}(?:\/|$)/iu, '');

  // The callback keeps its own query and fragment, whatever their length: the auth layer validates them (PKCE).
  if (/^auth\/callback(?:[?#]|$)/u.test(rest)) return { kind: 'auth' };

  if (url.length > MAX_LENGTH) return rejected('too_long');
  if (rest === '') return { kind: 'root' };
  if (context.devClient && /^expo-development-client(?:\/|\?|$)/u.test(rest)) return { kind: 'root' };
  if (rest.includes('#')) return rejected('malformed');

  const mark = rest.indexOf('?');
  const path = mark < 0 ? rest : rest.slice(0, mark);
  const query = mark < 0 ? '' : rest.slice(mark + 1);
  // No escapes, backslashes or dot segments in a path: what is matched is what the router would see.
  if (!/^[A-Za-z0-9._\-/]+$/u.test(path)) return rejected('encoding');
  if (path.split('/').some(segment => segment === '' || segment === '.' || segment === '..')) return rejected('unknown_path');

  if (mark < 0 && TRAINING_SESSION.test(path)) return { kind: 'legacy' };
  if (path === 'nutrition' && query === 'add=resume') return { kind: 'legacy' };

  if (!path.startsWith('i/')) return rejected('unknown_path');
  const action = path.slice(2);
  if (!isIntegrationActionId(action)) return rejected('unknown_action');
  const parsed = parseQuery(query);
  if (!parsed.ok) return rejected(parsed.reason);
  const validated = validateIntegrationParams(action, parsed.values, 'url', context.today);
  if (!validated.ok) return rejected(validated.reason);
  return { kind: 'action', action, params: validated.params };
}
