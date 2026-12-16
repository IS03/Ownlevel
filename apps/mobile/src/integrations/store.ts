import { nutritionToday } from '@/nutrition/day-format';

import { INTEGRATION_CATALOG, validateIntegrationParams, type IntegrationActionId, type IntegrationParams } from './catalog';

/**
 * The one pending integration request, in memory only: it dies with the process and is never written to disk, preferences or an
 * App Group. It goes through two stages, each consumed once:
 *
 * 1. `pending`: received and validated, waiting for a confirmed session (and for the app to be somewhere it can navigate from).
 * 2. `request`: resolved and navigated, waiting for the destination screen to be ready to open its own form.
 */
export const PENDING_TTL_MS = 3 * 60_000;
export const REQUEST_TTL_MS = 20_000;
/** iOS can deliver the same link as the launch URL and again as an event. */
export const DUPLICATE_WINDOW_MS = 2_000;

export type IntegrationAuth =
  | { status: 'unknown' }
  | { status: 'signed_out' }
  /** A session is retained but the last check failed: nothing resolves until it is confirmed. */
  | { status: 'unconfirmed'; userId: string }
  | { status: 'signed_in'; userId: string };

export type PendingIntegration = {
  action: IntegrationActionId; params: IntegrationParams;
  /** Effective civil date, frozen at reception. Null for actions that are not about a day. */
  date: string | null;
  receivedAt: number;
  /** The account it belongs to. Null until the first confirmed session claims it. */
  owner: string | null;
};

type DatedRequest<K extends IntegrationActionId> = { action: K; date: string; params: IntegrationParams };
/** What a destination screen is asked to open. `train.resume` needs none: its destination is the navigation itself. */
export type DestinationRequest =
  | { action: 'train.start'; date: null; params: IntegrationParams }
  | { [K in Exclude<IntegrationActionId, 'train.start' | 'train.resume'>]: DatedRequest<K> }[Exclude<IntegrationActionId, 'train.start' | 'train.resume'>];
export type RequestAction = DestinationRequest['action'];
type Offered = {
  seq: number; expiresAt: number; request: DestinationRequest;
  /** Where it was offered from and where it is going. It is dropped as soon as the person is anywhere else. */
  route?: { from: string; to: string; arrived: boolean };
  /** The day its screen was showing when it started waiting, and whether it got to the requested one. */
  day?: { first: string; reached: boolean };
};

export class IntegrationStore {
  private auth: IntegrationAuth = { status: 'unknown' };
  private pending: PendingIntegration | null = null;
  private offered: Offered | null = null;
  private lastDelivery: { key: string; at: number } | null = null;
  private seq = 0;
  private revision = 0;
  /** Grows with every new request and every loss of the confirmed session: an async resolution started before it must not navigate. */
  private epoch = 0;
  private listeners = new Set<() => void>();

  constructor(private readonly now: () => number = Date.now, private readonly today: () => string = () => nutritionToday(new Date(now()))) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  getRevision = () => this.revision;
  private emit() { this.revision += 1; this.listeners.forEach(listener => listener()); }

  /**
   * Accepts a request whose parameters were already validated. `deliveryKey` identifies one delivery of a link: the same key
   * again within the duplicate window is ignored. A newer request replaces whatever was waiting.
   */
  receive(action: IntegrationActionId, params: IntegrationParams, deliveryKey?: string): boolean {
    const at = this.now();
    if (deliveryKey !== undefined) {
      const last = this.lastDelivery;
      this.lastDelivery = { key: deliveryKey, at };
      if (last && last.key === deliveryKey && at - last.at < DUPLICATE_WINDOW_MS) return false;
    }
    const definition = INTEGRATION_CATALOG[action];
    const next: PendingIntegration = {
      action, params, receivedAt: at,
      date: definition.dated ? params.date ?? this.today() : null,
      owner: this.auth.status === 'signed_in' || this.auth.status === 'unconfirmed' ? this.auth.userId : null,
    };
    this.pending = this.auth.status === 'signed_out' ? withoutPrivateParams(next) : next;
    this.offered = null;
    this.epoch += 1;
    this.emit();
    return true;
  }

  /** The only way auth reaches the store. An intent bound to an account does not survive that account leaving. */
  setAuth(auth: IntegrationAuth) {
    const previous = this.auth;
    if (previous.status === auth.status && userOf(previous) === userOf(auth)) return;
    this.auth = auth;
    const user = userOf(auth);
    // Anything already taken or offered was authorized by the session that just stopped being confirmed, even if it is the
    // same account that comes back. Only what was never taken may wait for it.
    if (previous.status === 'signed_in') { this.offered = null; this.epoch += 1; }
    const pending = this.pending;
    if (pending) {
      // `unknown` is a session being restored (also a retry): it says nothing about whose it will be.
      if (pending.owner !== null && auth.status !== 'unknown' && pending.owner !== user) this.pending = null;
      // It waited for a login: only the action and its day survive, never an id or a value chosen before it.
      else if (auth.status === 'signed_out') this.pending = withoutPrivateParams(pending);
      else if (pending.owner === null && user !== null) this.pending = { ...pending, owner: user };
    }
    this.emit();
  }

  /** Takes the pending request if a confirmed session of its account can resolve it now. Single consumption. */
  takePending(): PendingIntegration | null {
    const pending = this.pending;
    if (!pending) return null;
    if (this.expired(pending)) { this.pending = null; return null; }
    if (this.auth.status !== 'signed_in' || pending.owner !== this.auth.userId) return null;
    this.pending = null;
    return pending;
  }

  private expired(pending: PendingIntegration) { return this.now() - pending.receivedAt > PENDING_TTL_MS; }

  /** Token for an async resolution; `isCurrent` turns false on a newer request, a loss of the confirmed session or expiry. */
  getEpoch() { return this.epoch; }
  isCurrent(epoch: number, pending: PendingIntegration) {
    return epoch === this.epoch && this.auth.status === 'signed_in' && !this.expired(pending);
  }

  offer(request: DestinationRequest, route?: { from: string; to: string }) {
    this.offered = { seq: ++this.seq, expiresAt: this.now() + REQUEST_TTL_MS, request, route: route && { ...route, arrived: route.from === route.to } };
    this.emit();
  }

  /** Called with every path the app lands on. Leaving the destination, or going somewhere else before reaching it, abandons the offer. */
  locate(pathname: string) {
    const route = this.offered?.route;
    if (!route) return;
    if (pathname === route.to) route.arrived = true;
    else if (route.arrived || pathname !== route.from) this.dropOffer();
  }

  /** The person started something else: what was waiting for its screen is over. A request not taken yet is untouched. */
  dropOffer() {
    if (!this.offered) return;
    this.offered = null;
    this.emit();
  }

  /**
   * For a destination that has to move to the request's day. False once the person picked another day themselves: before the
   * screen got to that day, any day other than the first one seen; after it got there, any other day at all.
   */
  onDay(seq: number, shown: string, wanted: string): boolean {
    const offered = this.offered;
    if (offered?.seq !== seq) return false;
    const day = offered.day ??= { first: shown, reached: false };
    if (shown === wanted) { day.reached = true; return true; }
    return !day.reached && shown === day.first;
  }

  peek<K extends RequestAction>(actions: readonly K[]): { seq: number; request: Extract<DestinationRequest, { action: K }> } | null {
    const offered = this.offered;
    if (!offered || this.auth.status !== 'signed_in') return null;
    if (this.now() > offered.expiresAt) { this.offered = null; return null; }
    if (!(actions as readonly RequestAction[]).includes(offered.request.action)) return null;
    return { seq: offered.seq, request: offered.request as Extract<DestinationRequest, { action: K }> };
  }

  complete(seq: number) {
    if (this.offered?.seq !== seq) return;
    this.offered = null;
    this.emit();
  }
}

function userOf(auth: IntegrationAuth): string | null {
  return auth.status === 'signed_in' || auth.status === 'unconfirmed' ? auth.userId : null;
}
function withoutPrivateParams(pending: PendingIntegration): PendingIntegration {
  return { ...pending, owner: null, params: pending.params.date === undefined ? {} : { date: pending.params.date } };
}

export const integrationStore = new IntegrationStore();

/**
 * In-process entry for a future native surface (F2.2): same catalog and same validation as a link, plus the `direct` values that
 * a URL may not carry. It only queues navigation. Returns false when the request is not acceptable.
 */
export function requestIntegration(action: IntegrationActionId, params: Readonly<Record<string, unknown>>, store: IntegrationStore = integrationStore): boolean {
  const validated = validateIntegrationParams(action, params, 'direct', nutritionToday());
  return validated.ok && store.receive(action, validated.params);
}
