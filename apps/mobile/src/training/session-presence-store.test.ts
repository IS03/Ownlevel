import { describe, expect, it, jest } from '@jest/globals';
import { ActiveSessionController, type ActiveSessionApi } from './active-session-controller';
import { SessionDraftRepository, type SessionStoragePort } from './active-session-storage';
import { applyLiveActivityAction } from './live-activity-actions';
import { liveActivityState } from './live-activity-model';
import { SessionPresenceStore, type SessionPresenceApi } from './session-presence-store';
import { EXERCISE_ID, NEXT_VERSION, SECOND_ID, SESSION_ID, VERSION, testDetail, testPayload } from './active-session-test-fixtures';

const meta = { durationMs: 0, httpStatus: 200, outcome: 'ok' as const };
const ok = <T,>(data: T) => ({ status: 'ok' as const, data, meta });
const active = (id: string | null = SESSION_ID) => ok({ activeSession: { status: 'ok' as const, data: id ? { id, name: 'Sesión libre', logDate: '2026-09-30' } : null }, calendar: { status: 'ok' as const, data: { month: '2026-09', days: [] } } });
function setup(options: { now?: () => number; writeRevision?: () => number } = {}) {
  const values = new Map<string, string>();
  const storage: SessionStoragePort = { getItem: async key => values.get(key) ?? null, setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); }, getAllKeys: async () => [...values.keys()] };
  const api: SessionPresenceApi = { active: jest.fn<SessionPresenceApi['active']>().mockResolvedValue(active()), detail: jest.fn<SessionPresenceApi['detail']>().mockResolvedValue(ok(testDetail())) };
  const store = new SessionPresenceStore(api, storage, 'owner', options);
  const unused = async () => { throw new Error('Unexpected session write in a presence test'); };
  const controllerApi: ActiveSessionApi = { detail: async () => ok(testDetail()), cancel: async () => ok({ status: 'cancelled', sessionId: SESSION_ID }),
    sync: unused, save: unused, add: unused, remove: unused, reorder: unused, finish: unused };
  const controller = new ActiveSessionController(controllerApi, new SessionDraftRepository(storage, 'owner', SESSION_ID));
  return { store, api, storage, controller, controllerApi };
}

describe('session presence outside the workout', () => {
  it('retains the same deadline when the session screen detaches, without keeping a write controller alive', async () => {
    const { store, controller, storage } = setup();
    const detach = store.attach(SESSION_ID, controller); await controller.refresh(); controller.startRest(EXERCISE_ID);
    const deadline = controller.getTimer(); expect(deadline).not.toBeNull();
    detach(); controller.dispose();
    expect(store.getSnapshot().timer).toBe(deadline);
    await store.refresh(); expect(store.getSnapshot().timer).toEqual(deadline);
    const next = new ActiveSessionController({ detail: async () => ok(testDetail()) } as ActiveSessionApi, new SessionDraftRepository(storage, 'owner', SESSION_ID));
    const detachNext = store.attach(SESSION_ID, next); await next.refresh();
    expect(next.getTimer()).toEqual(deadline);
    next.skipRest(); expect(store.getSnapshot().timer).toBeNull();
    detachNext(); next.dispose(); store.dispose();
  });
  it('publishes the sets done and the next set, from the mounted session and from a read without it (#645)', async () => {
    const { store, controller } = setup();
    const detach = store.attach(SESSION_ID, controller); await controller.refresh();
    const total = testDetail().exercises.reduce((sum, exercise) => sum + exercise.payload.sets.length, 0);
    expect(store.getSnapshot().progress).toMatchObject({ totalSets: total });
    const before = store.getSnapshot().progress!.completedSets;
    const row = controller.getExercise(EXERCISE_ID)!.draft.sets.find(set => !set.isCompleted)!;
    controller.toggleSetCompleted(EXERCISE_ID, row.localId);
    expect(store.getSnapshot().progress?.completedSets).toBe(before + 1);
    detach(); controller.dispose();
    await store.refresh();
    expect(store.getSnapshot().progress).toMatchObject({ totalSets: total });
    store.dispose();
  });
  it.each(['app', 'lock'] as const)('advances confirmed progress once after a delayed %s save, with rest and the next set available immediately', async surface => {
    const { store, controller, controllerApi } = setup();
    const detail = testDetail();
    detail.exercises[0].payload.sets.push({ ...detail.exercises[0].payload.sets[0]!, setNumber: 2 });
    controllerApi.detail = async () => ok(detail);
    type SaveResult = Awaited<ReturnType<ActiveSessionApi['save']>>;
    let confirm!: (result: SaveResult) => void;
    const response = new Promise<SaveResult>(resolve => { confirm = resolve; });
    const save = jest.fn<ActiveSessionApi['save']>().mockReturnValue(response);
    controllerApi.save = save;
    const detach = store.attach(SESSION_ID, controller);
    await controller.refresh();
    controller.setAutomaticRest(true);
    const row = controller.getExercise(EXERCISE_ID)!.draft.sets[0]!;
    const state = () => liveActivityState(store.getSnapshot(), null, Date.now()).state!.props;
    if (surface === 'app') controller.toggleSetCompleted(EXERCISE_ID, row.localId);
    else {
      applyLiveActivityAction(controller, { kind: 'complete', exerciseId: EXERCISE_ID, setId: row.localId });
      applyLiveActivityAction(controller, { kind: 'complete', exerciseId: EXERCISE_ID, setId: row.localId });
    }
    expect(state()).toMatchObject({ sets: { done: 0, total: 3 }, next: { set: 'Serie 2 de 2' }, rest: { endAt: expect.any(Number) } });
    expect(state().completionRevision).toBeUndefined();
    const pending = controller.flush(EXERCISE_ID);
    confirm(ok({ sessionExerciseId: EXERCISE_ID, updatedAt: NEXT_VERSION }));
    await pending;
    expect(state()).toMatchObject({ sets: { done: 1, total: 3 }, completionRevision: 1, next: { set: 'Serie 2 de 2' } });
    expect(save).toHaveBeenCalledTimes(1);
    controller.adjustRest(15);
    expect(state().completionRevision).toBe(1);
    detach();
    expect(state().completionRevision).toBeUndefined();
    controller.dispose(); store.dispose();
  });
  it('keeps a failed final set out of progress and updates on explicit retry without an animation cue', async () => {
    const { store, controller, controllerApi } = setup();
    const detail = testDetail();
    detail.exercises = detail.exercises.filter(exercise => exercise.id === SECOND_ID);
    controllerApi.detail = async () => ok(detail);
    const save = jest.fn<ActiveSessionApi['save']>()
      .mockResolvedValueOnce({ status: 'unavailable', reason: 'network', meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' } })
      .mockResolvedValueOnce(ok({ sessionExerciseId: SECOND_ID, updatedAt: NEXT_VERSION }));
    controllerApi.save = save;
    controllerApi.sync = async () => ok({ status: 'active', updatedAt: VERSION, payload: testPayload() });
    const detach = store.attach(SESSION_ID, controller);
    await controller.refresh();
    const row = controller.getExercise(SECOND_ID)!.draft.sets[0]!;
    controller.toggleSetCompleted(SECOND_ID, row.localId);
    await controller.flush(SECOND_ID);
    expect(controller.getExercise(SECOND_ID)?.phase).toBe('retryable');
    expect(store.getSnapshot()).toMatchObject({ recordedSets: { done: 0, total: 1 }, completionRevision: 0 });
    await controller.checkExercise(SECOND_ID);
    expect(store.getSnapshot()).toMatchObject({ recordedSets: { done: 1, total: 1 }, completionRevision: 0 });
    expect(save).toHaveBeenCalledTimes(2);
    detach(); controller.dispose(); store.dispose();
  });
  it('offers the Live Activity buttons only while the session screen is mounted, and only for that session (#645)', async () => {
    const { store, controller } = setup();
    const detach = store.attach(SESSION_ID, controller); await controller.refresh();
    expect(store.getSnapshot().controls).toBe(true);
    expect(store.controllerFor(SESSION_ID)).toBe(controller); expect(store.controllerFor('other')).toBeNull();
    expect(store.getSnapshot().progress?.next?.setId).toEqual(expect.any(String));
    await store.refresh();
    expect(store.getSnapshot().controls).toBe(true); expect(store.getSnapshot().progress?.next?.setId).toEqual(expect.any(String));
    detach(); controller.dispose();
    expect(store.getSnapshot().controls).toBe(false); expect(store.controllerFor(SESSION_ID)).toBeNull();
    store.dispose();
  });
  it('keeps last confirmed presence on unavailable reads and clears only a confirmed empty/closed result', async () => {
    const { store, api } = setup(); await store.refresh();
    jest.mocked(api.active).mockResolvedValueOnce({ status: 'unavailable', reason: 'network', meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' } });
    await store.refresh(); expect(store.getSnapshot()).toMatchObject({ session: { id: SESSION_ID }, unavailable: true });
    jest.mocked(api.active).mockResolvedValueOnce(active(null)); await store.refresh(); expect(store.getSnapshot().session).toBeNull();
    const closed = testDetail(); closed.session.status = 'completed';
    jest.mocked(api.detail).mockResolvedValueOnce(ok(closed)); await store.refresh(); expect(store.getSnapshot().session).toBeNull(); store.dispose();
  });
  it('rejects stale discovery reads after a controller has published a newer timer', async () => {
    const { store, api, controller } = setup();
    let resolve!: (value: Awaited<ReturnType<SessionPresenceApi['active']>>) => void;
    jest.mocked(api.active).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const pending = store.refresh(); const detach = store.attach(SESSION_ID, controller);
    await controller.refresh(); controller.startRest(EXERCISE_ID);
    const deadline = controller.getTimer(); resolve(active(null)); await pending;
    expect(store.getSnapshot()).toMatchObject({ session: { id: SESSION_ID }, timer: deadline });
    detach(); controller.dispose(); store.dispose();
  });
  it('does not restore another account’s timer and ignores responses after disposal', async () => {
    const { store, api, controller, storage } = setup();
    await controller.refresh(); controller.startRest(EXERCISE_ID); controller.dispose();
    const other = new SessionPresenceStore(api, storage, 'other-owner'); await other.refresh(); expect(other.getSnapshot().timer).toBeNull(); other.dispose();
    const pending = store.refresh(); store.dispose(); await pending; expect(store.getSnapshot().session).toBeNull();
  });
  it('removes a completed session when its attached controller confirms closure', async () => {
    const { store, controller, storage } = setup(); const detach = store.attach(SESSION_ID, controller); await controller.refresh(); detach(); controller.dispose();
    const closed = testDetail(); closed.session.status = 'completed';
    const completed = new ActiveSessionController({ detail: async () => ok(closed) } as ActiveSessionApi, new SessionDraftRepository(storage, 'owner', SESSION_ID));
    const detachCompleted = store.attach(SESSION_ID, completed); await completed.refresh(); expect(store.getSnapshot().session).toBeNull();
    detachCompleted(); completed.dispose(); store.dispose();
  });
  it('clears both controls after cancellation is confirmed', async () => {
    const { store, controller } = setup(); const detach = store.attach(SESSION_ID, controller);
    await controller.refresh(); controller.startRest(EXERCISE_ID); expect(store.getSnapshot().timer).not.toBeNull();
    await controller.cancel(); expect(store.getSnapshot()).toMatchObject({ session: null, timer: null, recovery: false });
    detach(); controller.dispose(); store.dispose();
  });
  it('keeps the recovery route for an unresolved intent even if discovery reports no active session', async () => {
    const { store, api, controller, storage } = setup();
    await new SessionDraftRepository(storage, 'owner', SESSION_ID).writeIntent({ kind: 'cancel', idempotencyKey: 'cancel-key' });
    const detach = store.attach(SESSION_ID, controller); await controller.refresh();
    expect(store.getSnapshot().recovery).toBe(true); detach(); controller.dispose();
    jest.mocked(api.active).mockResolvedValueOnce(active(null)); await store.refresh(); expect(store.getSnapshot().session?.id).toBe(SESSION_ID);
    store.dispose();
  });
});


describe('bounded presence reuse between routes', () => {
  it('joins simultaneous visits, reuses confirmed presence for 30 seconds, then reads again', async () => {
    let now = 0;
    const { store, api } = setup({ now: () => now });
    await Promise.all([store.refreshIfNeeded(), store.refreshIfNeeded()]);
    for (let visit = 0; visit < 5; visit++) await store.refreshIfNeeded();
    expect(api.active).toHaveBeenCalledTimes(1); expect(api.detail).toHaveBeenCalledTimes(1);
    now = 30_000; await store.refreshIfNeeded();
    expect(api.active).toHaveBeenCalledTimes(2); expect(api.detail).toHaveBeenCalledTimes(2);
    store.dispose();
  });
  it('reuses confirmed absence, but a settled write forces rediscovery immediately', async () => {
    let writes = 0;
    const { store, api } = setup({ writeRevision: () => writes });
    jest.mocked(api.active).mockResolvedValueOnce(active(null));
    await store.refreshIfNeeded(); await store.refreshIfNeeded();
    expect(api.active).toHaveBeenCalledTimes(1); expect(api.detail).not.toHaveBeenCalled();
    writes++; await store.refreshIfNeeded();
    expect(api.active).toHaveBeenCalledTimes(2); expect(store.getSnapshot().session?.id).toBe(SESSION_ID);
    writes++; jest.mocked(api.active).mockResolvedValueOnce(active(null)); await store.refreshIfNeeded();
    expect(api.active).toHaveBeenCalledTimes(3); expect(store.getSnapshot().session).toBeNull(); store.dispose();
  });
  it('never caches failures as absence and retries on the next visit, even inside the window', async () => {
    const { store, api } = setup(); await store.refreshIfNeeded();
    jest.mocked(api.active).mockResolvedValueOnce({ status: 'unavailable', reason: 'network', meta: { durationMs: 0, httpStatus: null, outcome: 'unavailable' } });
    await store.refresh();
    expect(store.getSnapshot()).toMatchObject({ session: { id: SESSION_ID }, unavailable: true });
    await store.refreshIfNeeded(); expect(api.active).toHaveBeenCalledTimes(3);
    expect(store.getSnapshot().unavailable).toBe(false); store.dispose();
  });
  it('does not publish pre-write discovery and re-reads when a visit joins that obsolete flight', async () => {
    let writes = 0;
    const { store, api } = setup({ writeRevision: () => writes }); await store.refreshIfNeeded();
    let resolve!: (result: Awaited<ReturnType<SessionPresenceApi['active']>>) => void;
    jest.mocked(api.active).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const snapshots: unknown[] = []; store.subscribe(() => snapshots.push(store.getSnapshot().session));
    const old = store.refresh(); writes++; const visit = store.refreshIfNeeded();
    resolve(active(null)); await Promise.all([old, visit]);
    expect(snapshots).not.toContain(null); expect(api.active).toHaveBeenCalledTimes(3);
    expect(store.getSnapshot().session?.id).toBe(SESSION_ID); store.dispose();
  });
  it('does not publish pre-write detail or restore its timer after a later write', async () => {
    let writes = 0;
    const { store, api } = setup({ writeRevision: () => writes }); await store.refreshIfNeeded();
    let resolve!: (result: Awaited<ReturnType<SessionPresenceApi['detail']>>) => void;
    jest.mocked(api.detail).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const old = store.refresh(); await Promise.resolve(); writes++;
    const closed = testDetail(); closed.session.status = 'completed'; resolve(ok(closed)); await old;
    expect(api.active).toHaveBeenCalledTimes(3); expect(store.getSnapshot().session?.id).toBe(SESSION_ID); store.dispose();
  });
  it('does not schedule a post-write read after disposal', async () => {
    let writes = 0;
    const { store, api } = setup({ writeRevision: () => writes });
    let resolve!: (result: Awaited<ReturnType<SessionPresenceApi['active']>>) => void;
    jest.mocked(api.active).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const pending = store.refresh(); writes++; store.dispose(); resolve(active()); await pending;
    expect(api.active).toHaveBeenCalledTimes(1); expect(store.getSnapshot().session).toBeNull();
  });
});
