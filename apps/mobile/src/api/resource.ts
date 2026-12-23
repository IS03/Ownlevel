import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { isDeniedResult, type MobileApiReadResult, type MobileApiUnavailableReason } from './results';

export type ResourceRefreshTrigger = 'foreground' | 'initial' | 'manual';

export type ConfirmedResourceData<T> = {
  confirmedAt: number;
  data: T;
};

export type ApiResourceState<T> =
  | { status: 'loading'; trigger: ResourceRefreshTrigger }
  | {
      status: 'ready';
      current: ConfirmedResourceData<T>;
      refreshing: boolean;
      trigger: ResourceRefreshTrigger;
      result: Extract<MobileApiReadResult<T>, { status: 'ok' }>;
    }
  | {
      status: 'auth_required' | 'unauthorized';
      previous?: ConfirmedResourceData<T>;
      result: Extract<
        MobileApiReadResult<T>,
        { status: 'auth_required' | 'unauthorized' }
      >;
    }
  | {
      status: 'unavailable';
      previous?: ConfirmedResourceData<T>;
      reason: MobileApiUnavailableReason;
      result: Extract<MobileApiReadResult<T>, { status: 'unavailable' }>;
    };

type ResourceLoader<T> = (signal: AbortSignal) => Promise<MobileApiReadResult<T>>;
type ResourceListener<T> = (state: ApiResourceState<T>) => void;

/** An explicit authorization denial (see `isDeniedResult`): no protected data may stay on screen. */
export function isDeniedRead(state: ApiResourceState<unknown>): boolean {
  return state.status === 'auth_required' || state.status === 'unauthorized' || (state.status === 'unavailable' && isDeniedResult(state.result));
}

export function shouldRefreshOnForeground(
  previous: AppStateStatus,
  next: AppStateStatus,
): boolean {
  return previous !== 'active' && next === 'active';
}

export class ApiResourceController<T> {
  private abortController: AbortController | null = null;
  private confirmed: ConfirmedResourceData<T> | undefined;
  private confirmedResult:
    | Extract<MobileApiReadResult<T>, { status: 'ok' }>
    | undefined;
  private disposed = false;
  private inFlight: Promise<void> | null = null;
  private readonly listeners = new Set<ResourceListener<T>>();
  private state: ApiResourceState<T> = { status: 'loading', trigger: 'initial' };

  constructor(
    private readonly load: ResourceLoader<T>,
    private readonly now: () => number = Date.now,
    /** A reading confirmed earlier (cache): shown at once as ready, and the first refresh revalidates it. */
    initial?: { confirmedAt: number; result: Extract<MobileApiReadResult<T>, { status: 'ok' }> },
  ) {
    if (initial) {
      this.confirmed = { confirmedAt: initial.confirmedAt, data: initial.result.data };
      this.confirmedResult = initial.result;
      this.state = { status: 'ready', current: this.confirmed, refreshing: false, trigger: 'initial', result: initial.result };
    }
  }

  /** Adopt a confirmed response from a batch reader when no individual refresh is in flight. */
  seed(result: Extract<MobileApiReadResult<T>, { status: 'ok' }>): boolean {
    if (this.disposed || this.inFlight || isDeniedRead(this.state)) return false;
    this.confirmed = { confirmedAt: this.now(), data: result.data };
    this.confirmedResult = result;
    this.update({ status: 'ready', current: this.confirmed, refreshing: false, trigger: 'initial', result });
    return true;
  }

  getSnapshot(): ApiResourceState<T> {
    return this.state;
  }
  isRefreshing(): boolean { return this.inFlight !== null; }
  /** An explicit authorization denial must not fall back to a prior protected response. */
  discardConfirmed(): void { this.confirmed = undefined; this.confirmedResult = undefined; }

  /**
   * Authorization was denied to a sibling read of the same protected data: the retained reading is dropped now, a read in
   * flight is ignored and subscribers see the denial. The next refresh reads as if nothing had been confirmed.
   */
  revoke(result: Extract<MobileApiReadResult<T>, { status: 'auth_required' | 'unauthorized' | 'unavailable' }>): void {
    if (this.disposed) return;
    this.abortController?.abort();
    this.inFlight = null;
    this.abortController = null;
    this.discardConfirmed();
    this.update(result.status === 'unavailable' ? { status: 'unavailable', reason: result.reason, result } : { status: result.status, result });
  }

  subscribe(listener: ResourceListener<T>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * A read that must reflect a write confirmed just now: a read already in flight may predate that write, so it is
   * aborted and its result ignored instead of being reused.
   */
  reload(trigger: ResourceRefreshTrigger): Promise<void> {
    if (this.disposed) {
      return Promise.resolve();
    }
    this.abortController?.abort();
    this.inFlight = null;
    return this.refresh(trigger);
  }

  /** Invalidate a read without starting another one (for an unobserved screen). */
  cancelRefresh(): void {
    this.abortController?.abort();
    this.inFlight = null;
    this.abortController = null;
    if (this.state.status === 'ready' && this.state.refreshing) this.update({ ...this.state, refreshing: false });
  }

  /** Nobody shows this reading any more: a read in flight is dropped and nothing confirmed stays, so the next one starts from zero. */
  reset(): void {
    if (this.disposed || (this.state.status === 'loading' && !this.inFlight)) return;
    this.abortController?.abort();
    this.inFlight = null;
    this.abortController = null;
    this.discardConfirmed();
    this.update({ status: 'loading', trigger: 'initial' });
  }

  refresh(trigger: ResourceRefreshTrigger): Promise<void> {
    if (this.disposed) {
      return Promise.resolve();
    }
    if (this.inFlight) {
      return this.inFlight;
    }

    this.abortController = new AbortController();
    if (this.confirmed && this.confirmedResult) {
      this.update({
        status: 'ready',
        current: this.confirmed,
        refreshing: true,
        trigger,
        result: this.confirmedResult,
      });
    } else {
      this.update({ status: 'loading', trigger });
    }

    const operation = this.load(this.abortController.signal)
      .then((result) => {
        // A superseded read (see reload) never replaces newer truth.
        if (this.disposed || this.inFlight !== operation) {
          return;
        }

        if (result.status === 'ok') {
          this.confirmed = { confirmedAt: this.now(), data: result.data };
          this.confirmedResult = result;
          this.update({
            status: 'ready',
            current: this.confirmed,
            refreshing: false,
            trigger,
            result,
          });
        } else if (result.status === 'unavailable') {
          this.update({
            status: 'unavailable',
            previous: this.confirmed,
            reason: result.reason,
            result,
          });
        } else {
          this.update({
            status: result.status,
            previous: this.confirmed,
            result,
          });
        }
      })
      .finally(() => {
        if (this.inFlight === operation) {
          this.inFlight = null;
          this.abortController = null;
        }
      });

    this.inFlight = operation;
    return operation;
  }

  dispose(): void {
    this.disposed = true;
    this.abortController?.abort();
    this.listeners.clear();
  }

  private update(state: ApiResourceState<T>): void {
    this.state = state;
    this.listeners.forEach((listener) => listener(state));
  }
}

/**
 * `refreshOnForeground`: asked when the app returns to the foreground. A screen that stays mounted while hidden (a tab)
 * passes its visibility, so it refreshes when shown instead of reading for nobody.
 * `enabled`: false while no part of the screen shows this reading. It asks for nothing and keeps nothing; true reads it again.
 */
export function useApiResource<T>(loader: ResourceLoader<T>, options: { enabled?: boolean; refreshOnForeground?: () => boolean } = {}) {
  const [controller] = useState(() => new ApiResourceController(loader));
  const { enabled = true } = options;
  const foregroundRef = useRef(options.refreshOnForeground), enabledRef = useRef(enabled);
  useEffect(() => { foregroundRef.current = options.refreshOnForeground; enabledRef.current = enabled; });
  const [state, setState] = useState<ApiResourceState<T>>(
    controller.getSnapshot(),
  );

  useEffect(() => {
    const unsubscribe = controller.subscribe(setState);
    let previousAppState = AppState.currentState;
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (shouldRefreshOnForeground(previousAppState, nextState) && enabledRef.current && (foregroundRef.current?.() ?? true)) {
        void controller.refresh('foreground');
      }
      previousAppState = nextState;
    });

    return () => {
      appStateSubscription.remove();
      unsubscribe();
      controller.dispose();
    };
  }, [controller]);
  useEffect(() => {
    if (enabled) void controller.refresh('initial'); else controller.reset();
  }, [controller, enabled]);

  const refresh = useCallback(
    () => controller.refresh('manual'),
    [controller],
  );

  const reload = useCallback(() => controller.reload('manual'), [controller]);
  return { refresh, reload, state };
}
