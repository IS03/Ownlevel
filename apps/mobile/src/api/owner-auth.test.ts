import { describe, expect, it, jest } from '@jest/globals';
import type { MobileApiAuthPort } from './client';
import { createMobileApiClient } from './client';
import { bindAuthToOwner, tokenSubject } from './owner-auth';

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const tokenFor = (sub: string) => `${b64({ alg: 'none' })}.${b64({ sub })}.sig`;
const A = 'user-a', B = 'user-b';
const session = (id: string) => ({ user: { id } }) as never;

function port(over: Partial<MobileApiAuthPort> = {}) {
  const port = {
    getAccessToken: jest.fn<MobileApiAuthPort['getAccessToken']>(async () => ({ status: 'ok', accessToken: tokenFor(A) })),
    revalidateAfterUnauthorized: jest.fn<MobileApiAuthPort['revalidateAfterUnauthorized']>(async () => ({ status: 'valid', session: session(A) })),
    ...over,
  };
  return port as typeof port & MobileApiAuthPort;
}

describe('owner-bound auth port', () => {
  it('reads the token subject without throwing on garbage', () => {
    expect(tokenSubject(tokenFor(A))).toBe(A);
    for (const bad of ['', 'a.b', 'a.%%%.c', `a.${b64({ sub: 1 })}.c`, `a.${b64({})}.c`]) expect(tokenSubject(bad)).toBeNull();
  });
  it('passes the owner\'s token and refuses another account\'s', async () => {
    const own = bindAuthToOwner(port(), A);
    expect(await own.getAccessToken()).toEqual({ status: 'ok', accessToken: tokenFor(A) });
    const switched = bindAuthToOwner(port({ getAccessToken: async () => ({ status: 'ok', accessToken: tokenFor(B) }) }), A);
    expect(await switched.getAccessToken()).toEqual({ status: 'unavailable', session: null });
  });
  it('does not even ask for a token once the session belongs to someone else', async () => {
    const inner = port();
    const bound = bindAuthToOwner(inner, A, () => B);
    expect((await bound.getAccessToken()).status).toBe('unavailable');
    expect(inner.getAccessToken).not.toHaveBeenCalled();
  });
  it('never revalidates (and so never invalidates) another account\'s session', async () => {
    const inner = port();
    expect((await bindAuthToOwner(inner, A, () => B).revalidateAfterUnauthorized(tokenFor(A))).status).toBe('unavailable');
    expect((await bindAuthToOwner(inner, A).revalidateAfterUnauthorized(tokenFor(B))).status).toBe('unavailable');
    expect(inner.revalidateAfterUnauthorized).not.toHaveBeenCalled();
    // A result that carries another account's session or token is refused too.
    const crossed = port({ revalidateAfterUnauthorized: async () => ({ status: 'renewed', accessToken: tokenFor(B), session: session(B) }) });
    expect((await bindAuthToOwner(crossed, A).revalidateAfterUnauthorized(tokenFor(A))).status).toBe('unavailable');
    expect((await bindAuthToOwner(port({ revalidateAfterUnauthorized: async () => ({ status: 'valid', session: session(B) }) }), A).revalidateAfterUnauthorized(tokenFor(A))).status).toBe('unavailable');
    expect((await bindAuthToOwner(port(), A).revalidateAfterUnauthorized(tokenFor(A))).status).toBe('valid');
  });
});

describe('late results after an account switch', () => {
  it('a late token result of A is retired once the session is B, without sending or retrying', async () => {
    let current: string = A;
    let release!: () => void;
    const inner = port({ getAccessToken: async () => { await new Promise<void>(r => { release = r; }); return { status: 'ok', accessToken: tokenFor(A) }; } });
    const bound = bindAuthToOwner(inner, A, () => current);
    const pending = bound.getAccessToken();
    await Promise.resolve();
    current = B;
    release();
    expect(await pending).toEqual({ status: 'unavailable', session: null });
  });
  it('a late revalidation result of A is retired too (valid or renewed), and peek checks the owner', async () => {
    for (const result of [{ status: 'valid', session: session(A) }, { status: 'renewed', accessToken: tokenFor(A), session: session(A) }] as const) {
      let current: string = A;
      let release!: () => void;
      const inner = port({ revalidateAfterUnauthorized: async () => { await new Promise<void>(r => { release = r; }); return result; } });
      const pending = bindAuthToOwner(inner, A, () => current).revalidateAfterUnauthorized(tokenFor(A));
      await Promise.resolve();
      current = B;
      release();
      expect((await pending).status).toBe('unavailable');
    }
    const peek = jest.fn(() => ({ status: 'ok', accessToken: tokenFor(A) }) as never);
    expect((bindAuthToOwner(port({ peekAccessToken: peek }), A, () => B).peekAccessToken!() as { status: string }).status).toBe('unavailable');
    expect(peek).not.toHaveBeenCalled();
  });
  it('through the real client: the late A token never produces a request', async () => {
    let current: string = A;
    let release!: () => void;
    const inner = port({ getAccessToken: async () => { await new Promise<void>(r => { release = r; }); return { status: 'ok', accessToken: tokenFor(A) }; } });
    const fetchImplementation = jest.fn(async () => new Response('{}', { status: 200 })) as unknown as typeof fetch;
    const client = createMobileApiClient({ auth: bindAuthToOwner(inner, A, () => current), config: { baseUrl: 'https://api.test' } as never, runtime: { platform: 'ios', appVersion: '1', build: '1' } as never, fetchImplementation });
    const pending = client.request({ method: 'POST', path: '/api/mobile/v1/supplements/x/archive', body: {}, parse: v => v });
    await Promise.resolve();
    current = B; release();
    expect((await pending).status).toBe('unavailable');
    expect(fetchImplementation).not.toHaveBeenCalled();
  });
});

describe('account A write racing an account switch to B', () => {
  const config = { baseUrl: 'https://api.test' } as never;
  const runtime = { platform: 'ios', appVersion: '1', build: '1' } as never;
  const intentBody = { idempotencyKey: 'k', expectedUpdatedAt: 't' };

  it('no request carries A\'s payload with B\'s token (switch while the token is awaited)', async () => {
    let current: string = A;
    let release!: () => void;
    const shared = port({ getAccessToken: async () => { await new Promise<void>(r => { release = r; }); return { status: 'ok', accessToken: tokenFor(current) }; } });
    const fetchImplementation = jest.fn(async () => new Response('{}', { status: 200 })) as unknown as typeof fetch;
    const client = createMobileApiClient({ auth: bindAuthToOwner(shared, A, () => current), config, runtime, fetchImplementation });
    const pending = client.request({ method: 'POST', path: '/api/mobile/v1/supplements/x/archive', body: intentBody, parse: v => v });
    await Promise.resolve();
    current = B; // the user signs in as B while A's write waits for its token
    release();
    const result = await pending;
    expect(result.status).toBe('unavailable');
    expect(fetchImplementation).not.toHaveBeenCalled();
  });
  it('no request carries A\'s payload with B\'s token (the 401 revalidation path)', async () => {
    let current: string = A;
    const shared = port({
      getAccessToken: async () => ({ status: 'ok', accessToken: tokenFor(A) }),
      revalidateAfterUnauthorized: jest.fn(async () => { current = B; return { status: 'renewed', accessToken: tokenFor(B), session: session(B) } as const; }),
    });
    const fetchImplementation = jest.fn(async () => new Response('{}', { status: 401 })) as unknown as typeof fetch;
    const client = createMobileApiClient({ auth: bindAuthToOwner(shared, A, () => current), config, runtime, fetchImplementation });
    const result = await client.request({ method: 'POST', path: '/api/mobile/v1/supplements/x/archive', body: intentBody, parse: v => v });
    expect(result.status).not.toBe('ok');
    const sent = (fetchImplementation as unknown as jest.Mock<(u: string, i: RequestInit) => unknown>).mock.calls.map(c => JSON.stringify(c[1]));
    expect(sent.every(s => !s.includes(tokenFor(B)))).toBe(true);
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
  });
});
