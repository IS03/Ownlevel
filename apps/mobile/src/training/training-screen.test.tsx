import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { clearConfirmedReads, confirmedReads, invalidateConfirmedReads } from '@/api/confirmed-read-cache';
import { sharedHomeRead } from '@/home/shared-home-read';
import { integrationStore } from '@/integrations/store';
import { Alert, AppState, RefreshControl } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { MobileHomeResponse } from '@/api/home';
import type { TrainingHistorySession } from '@/api/training-history';
import { OwnlevelThemeProvider } from '@/design-system';
import { resetRotationForTests } from './rotation-storage';
import { TrainingScreen } from './training-screen';

const mockHome = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockTraining = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockHistory = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockRoutines = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockStart = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockTrainingDay = jest.fn<(client: unknown, date: string) => Promise<unknown>>();
const mockPush = jest.fn(); const mockReplace = jest.fn(); const mockHaptic = jest.fn();
const mockClient = {};
const mockFocus: (() => (() => void) | void)[] = [];
// The integration hook's own focus effect runs as a plain effect: `mockFocus` stays the hub's focus effects only.
let mockIntegrationHook = false;
jest.mock('@/integrations/use-integration-request', () => {
  const actual = jest.requireActual<typeof import('@/integrations/use-integration-request')>('@/integrations/use-integration-request');
  const useIntegrationRequest: typeof actual.useIntegrationRequest = (actions, handle) => {
    mockIntegrationHook = true;
    try { actual.useIntegrationRequest(actions, handle); } finally { mockIntegrationHook = false; }
  };
  return { useIntegrationRequest };
});
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
const routineId = '11111111-1111-4111-8111-111111111111';
const sessionId = '22222222-2222-4222-8222-222222222222';
const active = { id: sessionId, routineId, name: 'PUSH', logDate: '2026-10-07', startedAt: '2026-10-07T12:00:00Z' };
const now = () => new Date('2026-10-07T18:00:00Z');

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: 'owner' } } }) }));
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/ui', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Host: View, RNHostView: View, BottomSheet: ({ isPresented, children }: { isPresented: boolean; children: React.ReactNode }) => isPresented ? <View>{children}</View> : null };
});
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: mockReplace }), useFocusEffect: (effect: () => (() => void) | void) => {
  if (mockIntegrationHook) jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]);
  else mockFocus.push(effect);
} }));
jest.mock('@/api/home', () => ({ fetchMobileHome: (...args: unknown[]) => mockHome(...args) }));
jest.mock('@/api/training', () => ({ fetchMobileTraining: (...args: unknown[]) => mockTraining(...args) }));
jest.mock('@/api/training-history', () => ({
  fetchTrainingDay: (client: unknown, date: string) => mockTrainingDay(client, date),
  // The single weekday read, served from the same per-day fixtures: same data, one request.
  fetchTrainingWeekdaySessions: async (client: unknown, date: string, weeks: number) => {
    const dates = Array.from({ length: weeks + 1 }, (_, i) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 7 * i); return d.toISOString().slice(0, 10); });
    const days = await Promise.all(dates.map(day => mockTrainingDay(client, day))) as { status: string; meta: unknown; data: { sessions: { id: string; routineId: string | null; logDate: string }[] } }[];
    const failed = days.find(day => day.status !== 'ok');
    if (failed) return failed;
    const sessions = days.flatMap(day => day.data.sessions.map(({ id, routineId, logDate }) => ({ id, routineId, logDate })));
    return { status: 'ok', meta: days[0]?.meta, data: { date, weeks, sessions } };
  },
  fetchTrainingHistory: (...args: unknown[]) => mockHistory(...args),
}));
jest.mock('@/api', () => ({
  useMobileApi: () => ({ client: mockClient }),
  useApiResource: (jest.requireActual('@/api/resource') as typeof import('@/api/resource')).useApiResource,
  fetchMobileTraining: (...args: unknown[]) => mockTraining(...args),
  fetchMobileTrainingRoutines: (...args: unknown[]) => mockRoutines(...args),
  startMobileTrainingSession: (...args: unknown[]) => mockStart(...args),
}));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: () => mockHaptic() } }));
// The SwiftUI calendar (iOS 26) is native; these tests drive the React Native version, same behavior.
// The anchored native confirmation (iOS) has its own platform file; here it renders its choice.
jest.mock('./start-confirm', () => ({
  StartConfirm: ({ onCancel, onConfirm, open, routineName }: { onCancel: () => void; onConfirm: () => void; open: boolean; routineName: string }) => {
    const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
    return open ? <View><Pressable accessibilityRole="button" onPress={onConfirm}><Text>Empezar {routineName}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={onCancel}><Text>Cancelar</Text></Pressable></View> : null;
  },
}));
jest.mock('./new-session-sheet', () => ({
  NewSessionSheet: (jest.requireActual('./new-session-sheet-rn') as typeof import('./new-session-sheet-rn')).NewSessionSheetRN,
}));
jest.mock('./training-week-calendar', () => ({
  TrainingWeekCalendar: (jest.requireActual('./training-week-calendar-rn') as typeof import('./training-week-calendar-rn')).TrainingWeekCalendarRN,
}));

const ok = <T,>(data: T) => ({ status: 'ok', data, meta });
type AlertButton = { text?: string; onPress?: () => void };
const lastAlert = () => {
  const call = (Alert.alert as unknown as jest.Mock).mock.calls.at(-1) as [string, string | undefined, AlertButton[]] | undefined;
  return call ? { buttons: call[2], title: call[0] } : null;
};
const pressAlert = (label: string) => act(() => { lastAlert()!.buttons.find(button => button.text === label)!.onPress?.(); });
async function play(view: ReturnType<typeof renderScreen>, name = 'PUSH') {
  await waitFor(() => expect(view.getByRole('button', { name: `Iniciar ${name}` })).toBeTruthy());
  fireEvent.press(view.getByRole('button', { name: `Iniciar ${name}` }));
  expect(mockStart).not.toHaveBeenCalled(); // ▶ only asks
  fireEvent.press(view.getByRole('button', { name: `Empezar ${name}` }));
}
const session = (id: string, date: string, name = 'PUSH', minutes = 74, hour = 12): TrainingHistorySession => ({
  id, routineId, routineName: name, routineColor: 'blue', logDate: date, startedAt: `${date}T${String(hour).padStart(2, '0')}:00:00Z`, endedAt: `${date}T13:00:00Z`,
  durationMilliseconds: minutes * 60_000, exercisesCompleted: 8, completedSets: 21, volumeKg: null,
});
function home(): MobileHomeResponse {
  return { date: '2026-10-07', profile: { status: 'unavailable' }, nutrition: { status: 'unavailable' }, training: {
    activeSession: { status: 'ok', data: null }, week: { status: 'unavailable' },
    workoutStartRoutines: { status: 'ok', data: [
      { id: routineId, name: 'PUSH', color: 'blue', exerciseCount: 8, setCount: 24 },
      { id: 'r2', name: 'PULL', color: null, exerciseCount: 10, setCount: 26 },
      { id: 'r3', name: 'LEGS', color: 'green', exerciseCount: 8, setCount: 24 },
      { id: 'r4', name: 'ABS', color: 'violet', exerciseCount: 4, setCount: 12 },
    ] },
  } };
}
function renderScreen(at = now) {
  return render(<SafeAreaProvider initialMetrics={{ frame: { height: 844, width: 390, x: 0, y: 0 }, insets: { top: 47, bottom: 34, left: 0, right: 0 } }}>
    <OwnlevelThemeProvider initialMode="light"><TrainingScreen now={at} /></OwnlevelThemeProvider>
  </SafeAreaProvider>);
}
let appStateListeners: ((state: string) => void)[] = [];
describe('Training native hub', () => {
  describe('rotation', () => {
    afterEach(() => resetRotationForTests());
    const order = [routineId, 'r2', 'r3', 'r4'];
    it('says what follows from the week reading, asks before starting it and adds no request', async () => {
      const plain = renderScreen(); await waitFor(() => expect(plain.getByText('PULL')).toBeTruthy());
      expect(plain.queryByText(/Te toca/)).toBeNull();
      const reads = mockHistory.mock.calls.length; plain.unmount();
      clearConfirmedReads(mockClient as never); mockHistory.mockClear();
      // The last one done was days before this week: `recent` still knows it.
      mockHistory.mockResolvedValue({ status: 'ok', meta, data: { sessions: [session('old', '2026-09-20')], nextCursor: null } });
      await resetRotationForTests('owner', { enabled: true, order, skipped: ['r2'] });
      const view = renderScreen();
      await waitFor(() => expect(view.getByText('Te toca: LEGS')).toBeTruthy());
      expect(view.getByText('Sigue en tu rotación')).toBeTruthy();
      expect(mockHistory.mock.calls.length).toBe(reads);
      fireEvent.press(view.getByRole('button', { name: 'Iniciar LEGS, la que te toca' }));
      expect(mockStart).not.toHaveBeenCalled();
      expect(view.getByRole('button', { name: 'Empezar LEGS' })).toBeTruthy();
      fireEvent.press(view.getByRole('button', { name: 'Te toca: LEGS, Sigue en tu rotación' }));
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/train/routines/prepare/[id]', params: { id: 'r3', name: 'LEGS' } });
      // Any other routine is still one tap away.
      expect(view.getByRole('button', { name: 'Iniciar PUSH' })).toBeTruthy();
    });
    it('without history it says nothing', async () => {
      mockHistory.mockResolvedValue({ status: 'ok', meta, data: { sessions: [], nextCursor: null } });
      await resetRotationForTests('owner', { enabled: true, order });
      const view = renderScreen(); await waitFor(() => expect(view.getByTestId('training-today-empty')).toBeTruthy());
      expect(view.queryByText(/Te toca/)).toBeNull();
    });
  });
  beforeEach(() => {
    // The shared /home reading is retained per client (#303 C2): every test starts from an empty cache.
    clearConfirmedReads(mockClient as never);
    mockFocus.length = 0;
    appStateListeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      appStateListeners.push(listener as (state: string) => void);
      return { remove: () => { appStateListeners = appStateListeners.filter(item => item !== listener); } } as never;
    });
    [mockHome, mockTraining, mockHistory, mockRoutines, mockStart, mockPush, mockReplace, mockHaptic, mockTrainingDay].forEach(mock => mock.mockReset());
    mockTrainingDay.mockImplementation(async (_client, date) => ok({ date, sessions: [], summary: { sessionCount: 0, exercisesCompleted: 0, completedSets: 0, durationMilliseconds: null, volumeKg: null } }));
    mockHome.mockResolvedValue(ok(home()));
    mockTraining.mockImplementation(async (_client, month) => ok({ activeSession: { status: 'ok', data: null }, calendar: { status: 'ok', data: { month, days: month === '2026-10' ? [
      { date: '2026-10-05', colors: ['blue', 'rose'] }, { date: '2026-10-07', colors: ['blue'] },
    ] : [] } } }));
    mockHistory.mockResolvedValue(ok({ sessions: [session('today', '2026-10-07'), session('monday', '2026-10-05', 'PULL')], nextCursor: null }));
    mockRoutines.mockResolvedValue(ok({ routines: { status: 'ok', data: [{ id: routineId, name: 'PUSH', color: 'blue', order: 1, isActive: true, exerciseCount: 8, setCount: 24 }] }, initialPlan: { status: 'ok', data: { imported: true, routinesFound: 1 } } }));
    mockStart.mockResolvedValue({ status: 'ok', data: { status: 'started', session: active }, meta });
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });
  it('coming back re-reads only expired reads, or everything after a settled write', async () => {
    const view = renderScreen(); await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar LEGS' })).toBeTruthy());
    const reads = () => mockHome.mock.calls.length + mockTraining.mock.calls.length + mockHistory.mock.calls.length;
    const initial = reads();
    await act(async () => { mockFocus.at(-1)!(); });
    expect(reads()).toBe(initial); // back from Rutinas/Historial a moment later: nothing re-read
    invalidateConfirmedReads(mockClient as never, '/api/mobile/v1/training/sessions/s/finish');
    await act(async () => { mockFocus.at(-1)!(); });
    expect(mockHome.mock.calls.length).toBe(2); expect(mockHistory.mock.calls.length).toBe(2);
    const afterWrite = reads(), start = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(start + 31_000);
    await act(async () => { mockFocus.at(-1)!(); });
    expect(reads()).toBe(afterWrite + 3); // home, the month and the week: the window expired
    jest.mocked(Date.now).mockRestore(); clearConfirmedReads(mockClient as never);
  });
  it('reads only the months its week shows up to today; the previous month waits for the open calendar', async () => {
    // Friday 30/10: the week runs from Monday 26/10 to Sunday 1/11, its only November day, still ahead.
    const view = renderScreen(() => new Date('2026-10-30T18:00:00Z'));
    await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar PUSH' })).toBeTruthy());
    expect(mockTraining.mock.calls.map(call => call[1])).toEqual(['2026-10']);
    expect(view.getByTestId('training-week-day-2026-11-01').props.accessibilityLabel).toBe('Domingo 1');
    await act(async () => fireEvent.press(view.getByTestId('training-week-strip')));
    expect(mockTraining.mock.calls.map(call => call[1])).toEqual(['2026-10', '2026-09']);
    await act(async () => fireEvent.press(within(view.getByTestId('training-month-calendar')).getByRole('button', { name: 'Mes anterior' })));
    expect(mockTraining).toHaveBeenCalledTimes(2);
  });
  it('a week that starts in the previous month still reads it for its past days', async () => {
    // Sunday 1/11: Monday 26/10 to Saturday 31/10 are past days of October.
    mockTraining.mockImplementation(async (_client, month) => ok({ activeSession: { status: 'ok', data: null },
      calendar: { status: 'ok', data: { month, days: month === '2026-10' ? [{ date: '2026-10-27', colors: ['blue'] }] : [] } } }));
    const view = renderScreen(() => new Date('2026-11-01T18:00:00Z'));
    await waitFor(() => expect(view.getByTestId('training-day-filled-2026-10-27')).toBeTruthy());
    expect(mockTraining.mock.calls.map(call => call[1]).sort()).toEqual(['2026-10', '2026-11']);
    expect(view.getByTestId('training-week-day-2026-10-28').props.accessibilityLabel).toBe('Miércoles 28, sin entrenamiento');
  });
  it('returning to the foreground re-reads the hub only while it is on screen; hidden, its next focus catches up', async () => {
    const foreground = () => act(async () => { [...appStateListeners].forEach(listener => listener('background')); [...appStateListeners].forEach(listener => listener('active')); });
    const reads = () => mockHome.mock.calls.length + mockTraining.mock.calls.length + mockHistory.mock.calls.length;
    const view = renderScreen(); await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar LEGS' })).toBeTruthy());
    let blur: (() => void) | void;
    await act(async () => { blur = mockFocus.at(-1)!(); });
    const initial = reads();
    await foreground();
    expect(reads()).toBe(initial + 3); // on screen: home, the month and the week
    await act(async () => { blur?.(); });
    const hidden = reads(), start = Date.now();
    await foreground();
    expect(reads()).toBe(hidden); // another tab or the active session on screen: nothing read for nobody
    jest.spyOn(Date, 'now').mockReturnValue(start + 31_000);
    await act(async () => { mockFocus.at(-1)!(); });
    expect(reads()).toBe(hidden + 3); // shown again after the window: everything expired is re-read
    jest.mocked(Date.now).mockRestore();
  });
  it('returning after a write drops an older pending hub read even if its response arrives last', async () => {
    let finish!: (result: unknown) => void;
    const old = home(), fresh = home();
    if (fresh.training.workoutStartRoutines.status === 'ok') fresh.training.workoutStartRoutines.data[0].name = 'ACTUALIZADA';
    mockHome.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue(ok(fresh));
    const view = renderScreen();
    await act(async () => { mockFocus.at(-1)!(); });
    const signal = mockHome.mock.calls[0][1] as AbortSignal;
    invalidateConfirmedReads(mockClient as never, '/api/mobile/v1/training/sessions/s/finish');
    await act(async () => { mockFocus.at(-1)!(); });
    await act(async () => { finish(ok(old)); });
    expect(mockHome).toHaveBeenCalledTimes(2);
    expect(signal.aborted).toBe(true);
    expect(view.getByRole('button', { name: 'Iniciar ACTUALIZADA' })).toBeTruthy();
    clearConfirmedReads(mockClient as never);
  });
  describe('selective revalidation by write domain (#303 C1; simulated request counts, not network measurements)', () => {
    const counts = () => ({ home: mockHome.mock.calls.length, month: mockTraining.mock.calls.length, week: mockHistory.mock.calls.length });
    async function focusedHub() {
      const view = renderScreen(); await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar LEGS' })).toBeTruthy());
      await act(async () => { mockFocus.at(-1)!(); });
      return { view, before: counts() };
    }
    // Before C1 any settled write re-read home, the month and the week (3 reads) on the next focus.
    it.each([
      ['a meal', '/api/mobile/v1/nutrition/days/2026-10-07/meals', { home: 1, month: 0, week: 0 }],
      ['a weight', '/api/mobile/v1/body/weights/2026-10-07', { home: 1, month: 0, week: 0 }],
      ['a metric definition', '/api/mobile/v1/metrics/definitions/m1', { home: 0, month: 0, week: 0 }],
      ['a Progreso view', '/api/mobile/v1/progress/views', { home: 0, month: 0, week: 0 }],
      ['a finished session', '/api/mobile/v1/training/sessions/s/finish', { home: 1, month: 1, week: 1 }],
      ['a routine edit', '/api/mobile/v1/training/routines/r1', { home: 1, month: 1, week: 1 }],
      ['an unmapped write (profile)', '/api/mobile/v1/profile', { home: 1, month: 1, week: 1 }],
    ])('after %s, focus re-reads only the hub reads of its domains', async (_name, path, delta) => {
      const { before } = await focusedHub();
      invalidateConfirmedReads(mockClient as never, path);
      await act(async () => { mockFocus.at(-1)!(); });
      expect(counts()).toEqual({ home: before.home + delta.home, month: before.month + delta.month, week: before.week + delta.week });
      const after = counts();
      await act(async () => { mockFocus.at(-1)!(); });
      expect(counts()).toEqual(after); // caught up
      clearConfirmedReads(mockClient as never);
    });
    it('a meal keeps an in-flight month read (it does not depend on it); a session finish drops it', async () => {
      const { before } = await focusedHub();
      let finishMonth!: (result: unknown) => void;
      const freshDays = [{ date: '2026-10-07', colors: ['rose'] }];
      mockTraining.mockImplementationOnce(() => new Promise(resolve => { finishMonth = resolve; }))
        .mockImplementation(async (_client, month) => ok({ activeSession: { status: 'ok', data: null }, calendar: { status: 'ok', data: { month, days: freshDays } } }));
      jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 31_000);
      await act(async () => { mockFocus.at(-1)!(); }); // window expired: the month read starts and stays pending
      jest.mocked(Date.now).mockRestore();
      expect(mockTraining.mock.calls.length).toBe(before.month + 1);
      const signal = mockTraining.mock.calls.at(-1)![2] as AbortSignal;
      invalidateConfirmedReads(mockClient as never, '/api/mobile/v1/nutrition/days/2026-10-07/meals');
      await act(async () => { mockFocus.at(-1)!(); });
      expect(signal.aborted).toBe(false); // unrelated: the pending month read is kept, not repeated
      expect(mockTraining.mock.calls.length).toBe(before.month + 1);
      invalidateConfirmedReads(mockClient as never, '/api/mobile/v1/training/sessions/s/finish');
      await act(async () => { mockFocus.at(-1)!(); });
      expect(signal.aborted).toBe(true); // it may predate the finish: dropped and read again
      expect(mockTraining.mock.calls.length).toBe(before.month + 2);
      await act(async () => { finishMonth(ok({ activeSession: { status: 'ok', data: null }, calendar: { status: 'ok', data: { month: '2026-10', days: [] } } })); });
      clearConfirmedReads(mockClient as never);
    });
    it('pull-to-refresh after an unrelated write still re-reads every hub read', async () => {
      const { view, before } = await focusedHub();
      invalidateConfirmedReads(mockClient as never, '/api/mobile/v1/progress/views');
      await act(async () => { view.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
      expect(counts()).toEqual({ home: before.home + 1, month: before.month + 1, week: before.week + 1 });
      clearConfirmedReads(mockClient as never);
    });
  });
  describe('the /home reading shared with Inicio (#303 C2; simulated request counts)', () => {
    it('opening Entrenar right after Inicio confirmed /home reuses it; after 30 s the hub reads it again', async () => {
      // Inicio confirmed today's /home a moment ago (same account, same Córdoba day).
      await act(async () => { await confirmedReads(mockClient as never).ensure(sharedHomeRead(mockClient as never, '2026-10-07'), 'initial'); });
      expect(mockHome).toHaveBeenCalledTimes(1);
      const view = renderScreen(); await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar LEGS' })).toBeTruthy());
      await act(async () => { mockFocus.at(-1)!(); });
      expect(mockHome).toHaveBeenCalledTimes(1); // before C2 the hub read its own copy: 2
      expect(mockTraining).toHaveBeenCalledTimes(1); expect(mockHistory).toHaveBeenCalledTimes(1); // its own reads unchanged
      const start = Date.now();
      jest.spyOn(Date, 'now').mockReturnValue(start + 31_000);
      await act(async () => { mockFocus.at(-1)!(); });
      expect(mockHome).toHaveBeenCalledTimes(2);
      jest.mocked(Date.now).mockRestore();
    });
    it('a reading of another day or account is never reused', async () => {
      await act(async () => { await confirmedReads(mockClient as never).ensure(sharedHomeRead(mockClient as never, '2026-10-06'), 'initial'); });
      const other = {};
      await act(async () => { await confirmedReads(other as never).ensure(sharedHomeRead(other as never, '2026-10-07'), 'initial'); });
      expect(mockHome).toHaveBeenCalledTimes(2);
      const view = renderScreen(); await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar LEGS' })).toBeTruthy());
      expect(mockHome).toHaveBeenCalledTimes(3);
      expect(mockHome.mock.calls[2][0]).toBe(mockClient);
      clearConfirmedReads(other as never);
    });
    it('the pull spinner shows only for the user\'s pull, not when a write revalidates the shared reading', async () => {
      const view = renderScreen(); await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar LEGS' })).toBeTruthy());
      await act(async () => { mockFocus.at(-1)!(); });
      let finish!: (value: unknown) => void;
      mockHome.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
      invalidateConfirmedReads(mockClient as never, '/api/mobile/v1/nutrition/days/2026-10-07/meals'); // on screen: revalidates now
      await act(async () => { mockFocus.at(-1)!(); });
      expect(view.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(false);
      await act(async () => { finish(ok(home())); });
      mockHome.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
      await act(async () => { view.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
      expect(view.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(true);
      await act(async () => { finish(ok(home())); });
      expect(view.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(false);
    });
    it('pull-to-refresh reads /home even when Inicio confirmed it a moment ago', async () => {
      await act(async () => { await confirmedReads(mockClient as never).ensure(sharedHomeRead(mockClient as never, '2026-10-07'), 'initial'); });
      const view = renderScreen(); await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar LEGS' })).toBeTruthy());
      expect(mockHome).toHaveBeenCalledTimes(1);
      await act(async () => { view.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
      expect(mockHome).toHaveBeenCalledTimes(2);
    });
  });
  describe('integration requests (F2.1)', () => {
    it('train.start opens the "Nueva sesión" sheet and starts nothing', async () => {
      integrationStore.setAuth({ status: 'signed_in', userId: 'owner' });
      try {
        const view = renderScreen();
        await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar LEGS' })).toBeTruthy());
        expect(view.queryByTestId('new-session-start')).toBeNull();
        act(() => integrationStore.offer({ action: 'train.start', date: null, params: {} }));
        await waitFor(() => expect(view.getByTestId('new-session-start')).toBeTruthy());
        expect(integrationStore.peek(['train.start'])).toBeNull();
        expect(mockStart).not.toHaveBeenCalled();
      } finally { act(() => integrationStore.setAuth({ status: 'signed_out' })); }
    });
  });
  it('shows skeleton then manual first three routines, without recency reads', async () => {
    const view = renderScreen(); expect(view.getByTestId('training-loading')).toBeTruthy();
    await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar LEGS' })).toBeTruthy());
    expect(view.getAllByRole('button').filter(node => node.props.accessibilityLabel?.startsWith('Iniciar ')).map(node => node.props.accessibilityLabel)).toEqual(['Iniciar PUSH', 'Iniciar PULL', 'Iniciar LEGS']);
    expect(view.queryByRole('button', { name: 'Iniciar ABS' })).toBeNull();
    expect(mockTraining.mock.calls.map(call => call[1])).toEqual(['2026-10']);
    expect(mockHistory).toHaveBeenCalledTimes(1); expect(mockStart).not.toHaveBeenCalled();
  });
  it('pinned week: no title or month row; trained days filled, today with its halo; tapping it expands the month in place, the backdrop closes it', async () => {
    const view = renderScreen(); await waitFor(() => expect(view.getByTestId('training-today-single')).toBeTruthy());
    expect(view.queryByRole('header', { name: 'Entrenar' })).toBeNull();
    expect(view.queryByText(/días entrenados/)).toBeNull();
    expect(view.getByTestId('training-day-filled-2026-10-05')).toBeTruthy();
    expect(view.getByTestId('training-day-filled-2026-10-07')).toBeTruthy();
    expect(view.getByTestId('training-day-halo-2026-10-07')).toBeTruthy();
    expect(view.queryByTestId('training-day-filled-2026-10-06')).toBeNull();
    fireEvent.press(view.getByTestId('training-week-strip'));
    const month = within(view.getByTestId('training-month-calendar'));
    expect(month.getByRole('header', { name: 'Octubre 2026' })).toBeTruthy();
    expect(month.queryByText(/días entrenados/)).toBeNull();
    expect(view.getByTestId('training-week-day-2026-10-05')).toBeTruthy(); // the strip stays on top
    expect(mockPush).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId('training-calendar-backdrop'));
    expect(view.queryByTestId('training-month-calendar')).toBeNull();
    fireEvent.press(view.getByTestId('training-week-strip'));
    fireEvent.press(view.getByTestId('training-week-strip')); // tapping the strip again closes it too
    expect(view.queryByTestId('training-month-calendar')).toBeNull();
    expect(mockHistory).toHaveBeenCalledTimes(1);
  });
  it('one session today: "Hecho" with its detail; Ver sesión opens it; Entrenar otra vez opens the start flow; library and routine rows route as before', async () => {
    const view = renderScreen(); await waitFor(() => expect(view.getByTestId('training-today-single')).toBeTruthy());
    expect(view.getByText('Miércoles 7 de octubre')).toBeTruthy();
    expect(view.getByTestId('training-done-chip')).toBeTruthy();
    expect(view.getByText('74 min · 21 series · 8 ejercicios')).toBeTruthy();
    fireEvent.press(view.getByTestId('training-view-session')); expect(mockPush).toHaveBeenCalledWith('/(tabs)/train/history/today');
    for (const [label, route] of [['Rutinas', 'routines'], ['Ejercicios', 'exercises'], ['Historial', 'history']]) {
      fireEvent.press(view.getByRole('button', { name: `Abrir ${label}` })); expect(mockPush).toHaveBeenCalledWith(`/(tabs)/train/${route}`);
    }
    fireEvent.press(view.getByRole('button', { name: 'PUSH, 8 ejercicios, hoy' })); expect(mockPush).toHaveBeenCalledWith(`/(tabs)/train/routines/${routineId}`);
    // #518 · Comparaciones: under today's activity, out of Biblioteca, with no figures; the same screen as Progreso and the session.
    // V2: two questions. No Comparaciones figures (no %, no arrows): only the routine and the dates the landing already has.
    const comparisons = view.getByTestId('training-comparisons');
    expect(within(comparisons).getByText('¿Cómo te fue?')).toBeTruthy(); expect(within(comparisons).getByText('¿Qué te acompañó?')).toBeTruthy();
    expect(within(comparisons).getByText(/^Tu PUSH de hoy frente al /)).toBeTruthy();
    expect(within(comparisons).queryByText(/%|↑|↓/)).toBeNull(); expect(view.queryByText('Insights')).toBeNull();
    const order = view.UNSAFE_root.findAll(node => node.props.testID === 'training-comparisons' || node.props.children === 'Biblioteca', { deep: true }).map(node => node.props.testID ?? 'Biblioteca');
    expect(order.indexOf('training-comparisons')).toBeLessThan(order.indexOf('Biblioteca'));
    fireEvent.press(view.getByTestId('training-compare-how')); expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/train/insights', params: { session: 'today' } });
    fireEvent.press(view.getByTestId('training-compare-what')); expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/(tabs)/train/insights', params: { view: 'relation', routine: routineId } });
    expect(mockStart).not.toHaveBeenCalled();
    // "Entrenar otra vez" opens the new session sheet; a free session starts once it is gone.
    fireEvent.press(view.getByRole('button', { name: 'Entrenar otra vez' }));
    expect(view.getByTestId('new-session-start')).toBeTruthy();
    fireEvent.press(view.getByTestId('new-session-free'));
    await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(mockStart.mock.calls[0]?.[1]).toMatchObject({ routineId: null });
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(`/(tabs)/train/session/${sessionId}`));
  });
  it('several sessions today: the longest is the main one, the rest under "También hoy", more than three link to the day', async () => {
    mockHistory.mockResolvedValue(ok({ sessions: [session('abs', '2026-10-07', 'ABS', 14, 9), session('today', '2026-10-07', 'PUSH', 81, 12),
      session('arms', '2026-10-07', 'BRAZOS', 31, 15), session('core', '2026-10-07', 'CORE', 10, 16), session('walk', '2026-10-07', 'CAMINATA', 20, 17)], nextCursor: null }));
    const view = renderScreen(); await waitFor(() => expect(view.getByTestId('training-today-multiple')).toBeTruthy());
    expect(view.getByRole('header', { name: 'PUSH' })).toBeTruthy();
    expect(view.getByText('También hoy')).toBeTruthy();
    expect(['training-other-arms', 'training-other-walk', 'training-other-abs'].map(id => view.getByTestId(id).props.accessibilityLabel))
      .toEqual(['BRAZOS, 31 min · 21 series', 'CAMINATA, 20 min · 21 series', 'ABS, 14 min · 21 series']);
    expect(view.queryByTestId('training-other-core')).toBeNull();
    fireEvent.press(view.getByTestId('training-other-abs')); expect(mockPush).toHaveBeenCalledWith('/(tabs)/train/history/abs');
    fireEvent.press(view.getByRole('button', { name: 'Ver las 1 restantes' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/train/history', params: { date: '2026-10-07' } });
  });
  it('nothing finished today: date, weekday and "Nueva sesión", which opens the start flow', async () => {
    mockHistory.mockResolvedValue(ok({ sessions: [session('monday', '2026-10-05', 'PULL')], nextCursor: null }));
    const view = renderScreen(); await waitFor(() => expect(view.getByTestId('training-today-empty')).toBeTruthy());
    expect(view.getByText('7 de octubre')).toBeTruthy(); expect(view.getByRole('header', { name: 'Miércoles' })).toBeTruthy();
    expect(view.getByText('Elegí una rutina o entrená libre')).toBeTruthy();
    expect(view.queryByTestId('training-done-chip')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Nueva sesión' }));
    // Not enough Wednesdays: no recommendation, only the two other options.
    await waitFor(() => expect(view.queryByTestId('new-session-recommended')).toBeNull());
    fireEvent.press(view.getByTestId('new-session-choose'));
    expect(view.getByTestId('new-session-routines')).toBeTruthy();
    fireEvent.press(view.getByTestId('new-session-back'));
    fireEvent.press(view.getByTestId('new-session-choose'));
    fireEvent.press(view.getByRole('button', { name: /^PUSH, 8 ejercicios · 24 series/ }));
    await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(mockStart.mock.calls[0]?.[1]).toMatchObject({ routineId });
  });
  it('recommends the routine most often done on this weekday in the last 12 weeks', async () => {
    mockHistory.mockResolvedValue(ok({ sessions: [session('monday', '2026-10-05', 'PULL')], nextCursor: null }));
    mockTrainingDay.mockImplementation(async (_client, date) => ok({ date, sessions: ['2026-09-30', '2026-09-23'].includes(date) ? [session(`w-${date}`, date)] : [],
      summary: { sessionCount: 0, exercisesCompleted: 0, completedSets: 0, durationMilliseconds: null, volumeKg: null } }));
    const view = renderScreen(); await waitFor(() => expect(view.getByTestId('training-today-empty')).toBeTruthy());
    fireEvent.press(view.getByRole('button', { name: 'Nueva sesión' }));
    await waitFor(() => expect(view.getByTestId('new-session-recommended')).toBeTruthy());
    expect(view.getByTestId('new-session-recommended').props.accessibilityLabel).toBe('Recomendada para miércoles: PUSH. Más repetida. 8 ejercicios · 24 series');
    fireEvent.press(view.getByTestId('new-session-close'));
    expect(view.queryByTestId('new-session-start')).toBeNull();
    expect(mockStart).not.toHaveBeenCalled();
  });
  it('preserves cached content after failed refresh without claiming false zeros', async () => {
    const view = renderScreen(); await waitFor(() => expect(view.getByTestId('training-today-single')).toBeTruthy());
    const failure = { status: 'unavailable', reason: 'network', meta };
    mockHome.mockResolvedValue(failure); mockTraining.mockResolvedValue(failure); mockHistory.mockResolvedValue(failure);
    await act(async () => fireEvent(view.UNSAFE_getByType(RefreshControl), 'refresh'));
    await waitFor(() => expect(view.getByTestId('training-stale')).toBeTruthy());
    expect(view.getByTestId('training-today-single')).toBeTruthy(); expect(view.queryByTestId('training-today-empty')).toBeNull();
  });
  it('distinguishes unavailable from empty and keeps the normal free-session flow', async () => {
    mockHistory.mockResolvedValue({ status: 'unavailable', reason: 'network', meta });
    const view = renderScreen(); await waitFor(() => expect(view.getByText('No pudimos cargar tus sesiones de hoy.')).toBeTruthy());
    expect(view.queryByTestId('training-today-empty')).toBeNull(); expect(view.queryByText('Elegí una rutina o entrená libre')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Nueva sesión' }));
    await waitFor(() => expect(view.queryByTestId('new-session-recommended')).toBeNull());
    expect(view.getByTestId('new-session-free')).toBeTruthy(); expect(mockStart).not.toHaveBeenCalled();
  });
  it('▶ asks first, then starts once with the shared idempotent flow and no chooser', async () => {
    const view = renderScreen();
    await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar PUSH' })).toBeTruthy());
    fireEvent.press(view.getByRole('button', { name: 'Iniciar PUSH' }));
    fireEvent.press(view.getByRole('button', { name: 'Cancelar' }));
    expect(view.queryByRole('button', { name: 'Empezar PUSH' })).toBeNull();
    await play(view);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(`/(tabs)/train/session/${sessionId}`));
    expect(mockStart).toHaveBeenCalledTimes(1); expect(mockStart.mock.calls[0]?.[1]).toMatchObject({ routineId, idempotencyKey: expect.any(String) });
    expect(view.queryByRole('radio')).toBeNull(); // the old chooser never shows
  });
  it('an existing active session is offered to continue, with no write', async () => {
    mockTraining.mockImplementation(async (_client, month) => ok({ activeSession: { status: 'ok', data: active }, calendar: { status: 'ok', data: { month, days: [] } } }));
    const view = renderScreen(); await play(view);
    await waitFor(() => expect(lastAlert()?.title).toBe('Ya tenés una sesión en curso')); expect(mockStart).not.toHaveBeenCalled();
    pressAlert('Continuar'); expect(mockReplace).toHaveBeenCalledWith(`/(tabs)/train/session/${sessionId}`);
  });
  it('handles ACTIVE_SESSION_EXISTS from play with the continue choice, no retry', async () => {
    mockStart.mockResolvedValue({ status: 'conflict', code: 'ACTIVE_SESSION_EXISTS', data: { status: 'active', code: 'ACTIVE_SESSION_EXISTS', session: active }, message: 'active', meta });
    const view = renderScreen(); await play(view);
    await waitFor(() => expect(lastAlert()?.title).toBe('Ya tenés una sesión en curso')); expect(mockStart).toHaveBeenCalledTimes(1); expect(mockReplace).not.toHaveBeenCalled();
  });
  it('requires explicit retry after an ambiguous play result, retaining its key', async () => {
    mockStart.mockResolvedValueOnce({ status: 'unavailable', reason: 'network', meta });
    const view = renderScreen(); await play(view);
    await waitFor(() => expect(lastAlert()?.title).toBe('No pudimos iniciar el entrenamiento')); expect(mockStart).toHaveBeenCalledTimes(1);
    pressAlert('Reintentar');
    await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(2)); expect(mockStart.mock.calls[1]?.[1]).toEqual(mockStart.mock.calls[0]?.[1]);
  });
  it('renders a resolved empty month/week honestly and offers routine creation', async () => {
    const data = home(); data.training.workoutStartRoutines = { status: 'ok', data: [] };
    mockHome.mockResolvedValue(ok(data));
    mockTraining.mockImplementation(async (_client, month) => ok({ activeSession: { status: 'ok', data: null }, calendar: { status: 'ok', data: { month, days: [] } } }));
    mockHistory.mockResolvedValue(ok({ sessions: [], nextCursor: null }));
    const view = renderScreen(); await waitFor(() => expect(view.getByTestId('training-today-empty')).toBeTruthy());
    expect(view.queryByRole('button', { name: 'Iniciar PUSH' })).toBeNull();
    expect(view.queryAllByTestId(/training-day-filled-/)).toHaveLength(0);
    fireEvent.press(view.getByRole('button', { name: 'Creá tu primera rutina' })); expect(mockPush).toHaveBeenCalledWith('/(tabs)/train/routines');
    fireEvent.press(view.getByTestId('training-week-strip'));
    const month = within(view.getByTestId('training-month-calendar'));
    expect(month.queryAllByTestId(/training-month-dot-/)).toHaveLength(0);
  });
  it('keeps a missing month unavailable rather than displaying zeros', async () => {
    const failure = { status: 'unavailable', reason: 'network', meta };
    mockTraining.mockResolvedValue(failure); mockHistory.mockResolvedValue(failure);
    const view = renderScreen(); await waitFor(() => expect(view.getByTestId('training-stale')).toBeTruthy());
    expect(view.getByTestId('training-week-day-2026-10-05').props.accessibilityLabel).toBe('Lunes 5, actividad no disponible');
    fireEvent.press(view.getByTestId('training-week-strip'));
    const month = within(view.getByTestId('training-month-calendar'));
    expect(month.queryByText(/^\d+ días entrenados/)).toBeNull(); expect(month.getByText('No pudimos cargar los días entrenados de este mes.')).toBeTruthy();
  });
  it('a month that could not be read offers Reintentar in place, and reads it again (#806)', async () => {
    const failure = { status: 'unavailable', reason: 'network', meta };
    mockTraining.mockResolvedValue(failure); mockHistory.mockResolvedValue(failure);
    const view = renderScreen(); await waitFor(() => expect(view.getByTestId('training-stale')).toBeTruthy());
    fireEvent.press(view.getByTestId('training-week-strip'));
    const block = within(view.getByTestId('training-month-error'));
    mockTraining.mockClear();
    mockTraining.mockImplementation(async (_client, month) => ok({ activeSession: { status: 'ok', data: null }, calendar: { status: 'ok', data: { month, days: [] } } }));
    fireEvent.press(block.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(view.queryByTestId('training-month-error')).toBeNull());
    expect(mockTraining).toHaveBeenCalled();
  });
  it('a denied month keeps its notice, without a retry (#806)', async () => {
    const denied = { status: 'unauthorized', meta: { ...meta, httpStatus: 401, outcome: 'unauthorized' } };
    mockTraining.mockResolvedValue(denied as never);
    const view = renderScreen();
    fireEvent.press(await waitFor(() => view.getByTestId('training-week-strip')));
    const month = within(view.getByTestId('training-month-calendar'));
    await waitFor(() => expect(month.getByText('No pudimos cargar los días entrenados de este mes.')).toBeTruthy());
    expect(month.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });
  it('month: navigates with cached monthly reads (always six weeks, no footer); a past day closes the calendar and opens History; future days are inert', async () => {
    const view = renderScreen(); await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar PUSH' })).toBeTruthy());
    fireEvent.press(view.getByTestId('training-week-strip'));
    const month = () => within(view.getByTestId('training-month-calendar'));
    expect(month().getAllByTestId(/training-month-dot-/)).toHaveLength(2);
    expect(month().getByTestId('training-month-day-2026-10-20').props.accessibilityRole).toBeUndefined();
    fireEvent.press(month().getByRole('button', { name: 'Mes anterior' }));
    expect(month().getByText('Septiembre 2026')).toBeTruthy();
    fireEvent.press(month().getByRole('button', { name: 'Mes siguiente' }));
    expect(mockTraining).toHaveBeenCalledTimes(2); expect(mockHistory).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.press(month().getByRole('button', { name: 'Mes siguiente' })));
    expect(month().getByText('Noviembre 2026')).toBeTruthy(); expect(mockTraining).toHaveBeenCalledTimes(3); expect(mockHistory).toHaveBeenCalledTimes(1);
    fireEvent.press(month().getByRole('button', { name: 'Mes anterior' }));
    expect(month().getByText('Octubre 2026')).toBeTruthy();
    expect(month().queryByText('Ir a hoy')).toBeNull();
    fireEvent.press(month().getByTestId('training-month-day-2026-10-05'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/train/history', params: { date: '2026-10-05' } });
    expect(view.queryByTestId('training-month-calendar')).toBeNull();
  });
  it('continues the shared active hero without duplicating it among completed sessions', async () => {
    const data = home(); data.training.activeSession = { status: 'ok', data: { ...active, exercisesCompleted: 2, totalExercises: 8, completedSets: 6, totalSets: 24, progressPercent: 25 } };
    mockHome.mockResolvedValue(ok(data));
    const view = renderScreen(); await waitFor(() => expect(view.getByTestId('training-active-session')).toBeTruthy());
    expect(view.queryByTestId(`training-other-${sessionId}`)).toBeNull();
    await act(async () => fireEvent.press(view.getByRole('button', { name: 'Volver' })));
    expect(mockPush).toHaveBeenCalledWith(`/(tabs)/train/session/${sessionId}`); expect(mockStart).not.toHaveBeenCalled();
  });
  it('does not start when the active-session read cannot be verified', async () => {
    const view = renderScreen(); await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar PUSH' })).toBeTruthy());
    mockTraining.mockResolvedValue({ status: 'unavailable', reason: 'network', meta });
    await play(view);
    await waitFor(() => expect(lastAlert()?.title).toBe('No pudimos verificar tu sesión')); expect(mockStart).not.toHaveBeenCalled();
  });
});
