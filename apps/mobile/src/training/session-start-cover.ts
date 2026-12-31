import { useSyncExternalStore } from 'react';

import { fetchSessionDetail, type SessionDetailDto } from '@/api/active-session';
import type { MobileApiClient } from '@/api/client';
import type { MobileApiRequestResult } from '@/api/results';
import { brandTokens } from '@/design-system';

/** `opening`: the server confirmed the session and the cover turns opaque. `sessionId` arrives with the navigation: only then can that session uncover. */
export type SessionStartCoverState = { phase: 'idle' | 'starting'; sessionId: null } | { phase: 'opening'; sessionId: string | null };
type DetailRead = Promise<MobileApiRequestResult<SessionDetailDto>>;

const idle: SessionStartCoverState = { phase: 'idle', sessionId: null };
/** Navigation waits for the opaque fade (plus two frames), never for the detail read, which runs meanwhile. */
export const COVER_FADE_MS = brandTokens.motion.duration.base;
export const COVER_NAVIGATE_MS = COVER_FADE_MS + 34;
/** Longer than the API's own timeout: only a session screen that never reports back is uncovered by this. */
export const COVER_LIMIT_MS = 20_000;

/**
 * #1049: what is on screen from the tap on start until the session is complete. It belongs to no screen, because the one that starts is
 * replaced on the way; it only presents: verification, idempotency and conflicts stay in the start flow.
 */
export class SessionStartCover {
  private state: SessionStartCoverState = idle;
  private readonly listeners = new Set<() => void>();
  private timers: ReturnType<typeof setTimeout>[] = [];
  private handed: { client: MobileApiClient; sessionId: string; read: DetailRead } | null = null;

  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private set(state: SessionStartCoverState) { this.state = state; this.listeners.forEach(listener => listener()); }

  /** False while another start is still on its way. */
  begin(): boolean {
    if (this.state.phase !== 'idle') return false;
    this.set({ phase: 'starting', sessionId: null });
    return true;
  }
  /** The start ended with no session to open. */
  cancel() { if (this.state.phase === 'starting') this.reset(); }
  open(client: MobileApiClient | null, sessionId: string, navigate: () => void) {
    if (this.state.phase !== 'starting') return;
    if (client) {
      const read = fetchSessionDetail(client, sessionId);
      void read.catch(() => undefined); // The session screen reports it.
      this.handed = { client, sessionId, read };
    }
    this.set({ phase: 'opening', sessionId: null });
    this.timers = [setTimeout(() => { navigate(); this.set({ phase: 'opening', sessionId }); }, COVER_NAVIGATE_MS), setTimeout(() => this.reset(), COVER_LIMIT_MS)];
  }
  /** The read made while covering, once and only for that session and account: every later one goes to the server. */
  takeDetail(client: MobileApiClient, sessionId: string): DetailRead | null {
    const handed = this.handed;
    if (handed?.client !== client || handed.sessionId !== sessionId) return null;
    this.handed = null;
    return handed.read;
  }
  /** The session is complete on screen, or it has something to say (unavailable, closed). */
  reveal(sessionId: string) { if (this.state.sessionId === sessionId) this.reset(); }
  reset() {
    this.timers.forEach(clearTimeout); this.timers = []; this.handed = null;
    if (this.state.phase !== 'idle') this.set(idle);
  }
}

export const sessionStartCover = new SessionStartCover();
export function useSessionStartCover() {
  return useSyncExternalStore(sessionStartCover.subscribe, sessionStartCover.getSnapshot, sessionStartCover.getSnapshot);
}
