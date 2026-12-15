import type { MobileApiAuthPort } from './client';

/** `sub` of a JWT payload without verifying it (the server verifies); null when it cannot be read. */
export function tokenSubject(token: string): string | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const payload: unknown = JSON.parse(decodeURIComponent(Array.from(globalThis.atob(base64), c => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')));
    const sub = typeof payload === 'object' && payload !== null ? (payload as { sub?: unknown }).sub : undefined;
    return typeof sub === 'string' ? sub : null;
  } catch { return null; }
}

/**
 * Binds an auth port to one account. The shared port reads the *current* session, so a client kept by a controller of
 * account A would otherwise send A's payload with B's token after an account switch. Here every token (and every
 * revalidation result) must belong to `owner`; anything else is «unavailable», never a request, and never touches
 * the new account's session (a rejected token of another account is not revalidated).
 */
export function bindAuthToOwner(auth: MobileApiAuthPort, owner: string, currentOwner: () => string | null = () => owner): MobileApiAuthPort {
  const foreign = { status: 'unavailable', session: null } as const;
  return {
    getAccessToken: async () => {
      if (currentOwner() !== owner) return foreign;
      const result = await auth.getAccessToken();
      // The session may have moved to another account while the token was awaited: a late result is retired even if it
      // carries the owner's own token (and never carries the new account's).
      if (currentOwner() !== owner) return foreign;
      return result.status === 'ok' && tokenSubject(result.accessToken) !== owner ? foreign : result;
    },
    peekAccessToken: auth.peekAccessToken && (() => {
      if (currentOwner() !== owner) return foreign;
      const result = auth.peekAccessToken!();
      return result.status === 'ok' && tokenSubject(result.accessToken) !== owner ? foreign : result;
    }),
    revalidateAfterUnauthorized: async rejected => {
      // Never ask the shared port to revalidate (and possibly invalidate) a session that is no longer this account's.
      if (tokenSubject(rejected) !== owner || currentOwner() !== owner) return foreign;
      const result = await auth.revalidateAfterUnauthorized(rejected);
      if (currentOwner() !== owner) return foreign;
      if (result.status === 'renewed') return tokenSubject(result.accessToken) === owner && result.session.user.id === owner ? result : foreign;
      if (result.status === 'valid') return result.session.user.id === owner ? result : foreign;
      return result;
    },
  };
}
