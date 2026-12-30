import { useState, type ReactElement } from 'react';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert, Dimensions, RefreshControl, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { SessionDetailDto } from '@/api/active-session';
import type { MobileApiResultMeta } from '@/api/results';
import type { TrainingHistorySession } from '@/api/training-history';
import { MobileApiProvider, useMobileApi as useRealMobileApi } from '@/api/provider';
import { invalidateConfirmedReads } from '@/api/confirmed-read-cache';
import { OwnlevelThemeProvider, ScrollScreen } from '@/design-system';
import { ExerciseConfigurationJournal } from '@/api/training-exercise-configuration';
import type { ConfigurationValue } from '../../../../src/lib/mobile-api/training-exercise-configuration-contract';
import { testDetail, testFinished, testExercise } from './active-session-test-fixtures';
import { CompletedSessionScreen, type CompletedSessionApi } from './history-session-screen';
import { SessionCorrectionScreen } from './session-correction-screen';
import { ExerciseHistoryScreen } from './exercise-history-screen';
import { HistoryScreen } from './history-screen';

let mockScreenFocused = true;
const mockFocusListeners = new Set<() => void>();
const setFocused = (focused: boolean) => act(() => { mockScreenFocused = focused; mockFocusListeners.forEach(listener => listener()); });
const mockNavigate = jest.fn();
const mockPush = jest.fn(), mockReplace = jest.fn(), mockBack = jest.fn(), mockSetOptions = jest.fn();
const mockParams: { current: Record<string, string> } = { current: {} };
const mockFetchDetail = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockCorrect = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockHistory = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockExerciseHistory = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockExercises = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockDay = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockTraining = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockMonth = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockSuccess = jest.fn();
let mockOwner: string | null = null;
const mockAccess = jest.fn(), mockRevalidate = jest.fn();
const mockClient = { request: jest.fn(), read: jest.fn() };
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
// The completed session can show variants (#367): without a signed-in user here it renders exactly as before.
jest.mock('@/auth', () => ({ ...jest.requireActual<object>('@/auth'), useMobileAuth: () => ({ session: mockOwner ? { user: { id: mockOwner } } : null, getAccessTokenForApi: mockAccess, revalidateApiSession: mockRevalidate }) }));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined, getAllKeys: async () => [] } }));
jest.mock('@/api/config', () => ({ readMobileApiConfig: () => ({ appEnv: 'development', baseUrl: 'https://example.test', host: 'example.test', timeoutMs: 1000 }) }));
jest.mock('@/api/runtime', () => ({ createMobileClientRuntime: () => ({ appVersion: '1', build: '1', platform: 'ios' }), createMobileClientHeaders: () => ({}) }));
jest.mock('expo-router', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const Container = ({ children }: { children?: React.ReactNode }) => children ?? null;
  // Toolbar menu actions render as plain buttons so the ••• actions stay testable.
  const MenuAction = ({ children, onPress }: { children: string; onPress: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={children} onPress={onPress}><Text>{children}</Text></Pressable>;
  return { useRouter: () => ({ push: mockPush, navigate: mockNavigate, replace: mockReplace, back: mockBack, canGoBack: () => true }),
    useNavigation: () => ({ setOptions: mockSetOptions, dispatch: jest.fn() }),
    useLocalSearchParams: () => mockParams.current, useFocusEffect: (callback: () => void | (() => void)) => {
      const { useEffect, useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
      const focused = useSyncExternalStore(listener => { mockFocusListeners.add(listener); return () => { mockFocusListeners.delete(listener); }; }, () => mockScreenFocused);
      useEffect(() => { if (focused) return callback(); }, [callback, focused]);
    },
    // #814 · D9: the preview link only adds the long press; here its row renders as is.
    Link: Object.assign(Container, { Trigger: Container, Preview: () => null }),
    Stack: { Screen: () => null, Toolbar: Object.assign(Container, { Menu: Container, MenuAction }) } };
});
jest.mock('./exercise-segmented', () => jest.requireActual('./exercise-segmented.tsx'));
jest.mock('./training-week-calendar', () => ({
  TrainingWeekCalendar: (jest.requireActual('./training-week-calendar-rn') as typeof import('./training-week-calendar-rn')).TrainingWeekCalendarRN,
}));
jest.mock('expo-router/build/react-navigation/core/usePreventRemove', () => ({ usePreventRemove: () => undefined }));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), haptics: { selection: jest.fn(), success: () => mockSuccess(), warning: jest.fn() }, triggerHaptic: () => mockSuccess() }));
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }),
  fetchMobileTraining: (...args: unknown[]) => mockTraining(...args) }));
jest.mock('@/api/active-session', () => ({ ...jest.requireActual<object>('@/api/active-session'), fetchSessionDetail: (...args: unknown[]) => mockFetchDetail(...args) }));
jest.mock('@/api/training-history', () => ({ ...jest.requireActual<object>('@/api/training-history'),
  fetchTrainingExerciseHistory: (...args: unknown[]) => mockExerciseHistory(...args),
  correctSession: (...args: unknown[]) => mockCorrect(...args), fetchTrainingHistory: (...args: unknown[]) => mockHistory(...args),
  fetchTrainingHistoryExercises: (...args: unknown[]) => mockExercises(...args), fetchTrainingDay: (...args: unknown[]) => mockDay(...args),
  fetchTrainingHistoryMonth: (...args: unknown[]) => mockMonth(...args) }));

const meta: MobileApiResultMeta = { durationMs: 1, httpStatus: 200, outcome: 'ok' };
const ok = <T,>(data: T) => ({ status: 'ok' as const, data, meta });
const lost = { status: 'unavailable' as const, reason: 'network' as const, meta: { ...meta, httpStatus: null, outcome: 'unavailable' as const } };
const flush = () => act(async () => { for (let index = 0; index < 10; index++) await Promise.resolve(); });
function historyRoot(element: ReactElement) {
  return (<GestureHandlerRootView><SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <OwnlevelThemeProvider initialMode="light">{element}</OwnlevelThemeProvider></SafeAreaProvider></GestureHandlerRootView>);
}
function wrap(element: ReactElement) { return render(historyRoot(element)); }
function completedDetail(): SessionDetailDto {
  const detail = testDetail();
  detail.session = { ...detail.session, status: 'completed', endedAt: '2026-09-30T13:05:00.000000+00:00' };
  detail.exercises[0].payload.sets[0].isCompleted = true;
  return detail;
}
const row = (id: string, logDate: string): TrainingHistorySession => ({ id, routineId: null, routineName: `R-${id.slice(-1)}`, routineColor: 'violet',
  logDate, startedAt: `${logDate}T12:00:00Z`, endedAt: `${logDate}T13:00:00Z`, durationMilliseconds: 3_600_000, exercisesCompleted: 2, completedSets: 6, volumeKg: 1200 });
const ID = (n: number) => `34300000-0000-4000-8000-00000000000${n}`;

beforeEach(() => {
  jest.clearAllMocks(); jest.restoreAllMocks(); mockParams.current = {}; mockScreenFocused = true; mockOwner = null;
});

describe('completed session: correct + discard (M3.4-3)', () => {
  function api(discard: CompletedSessionApi['discard']): CompletedSessionApi {
    return { detail: jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(ok(completedDetail())), discard };
  }
  it('shows original completed sets and returns to the originating exercise chart, including a failed detail read', async () => {
    const exerciseId = ID(7);
    const original = completedDetail();
    original.exercises = Array.from({ length: 7 }, (_, i) => { const e = testExercise(ID(i + 1), i + 1); e.payload.sets[0].isCompleted = true; return e; });
    mockParams.current = { id: ID(1), fromProgressExercise: exerciseId };
    const view = wrap(<CompletedSessionScreen api={{ ...api(jest.fn<CompletedSessionApi['discard']>()), detail: jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(ok(original)) }} sessionId={ID(1)} initialDetail={original} onHome={jest.fn()} />);
    await flush();
    expect(view.getByTestId('completed-session')).toBeTruthy();
    expect(within(view.getByTestId(`revisit-detail-${exerciseId}`)).getByLabelText('Serie 1: 40 kg × 8')).toBeTruthy();
    expect(view.getByTestId(`revisit-toggle-${exerciseId}`).props.accessibilityState.expanded).toBe(true);
    fireEvent.press(view.getByRole('button', { name: 'Volver al gráfico del ejercicio' }));
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/(tabs)/progress/trends/exercise/[id]', params: { id: exerciseId } });
    view.unmount();
    const detail = jest.fn<CompletedSessionApi['detail']>().mockResolvedValue({ status: 'unavailable', reason: 'network', meta });
    const failed = wrap(<CompletedSessionScreen api={{ detail, discard: jest.fn<CompletedSessionApi['discard']>() }} sessionId={ID(1)} onHome={jest.fn()} />); await flush();
    expect(failed.getByRole('button', { name: 'Volver al gráfico del ejercicio' })).toBeTruthy();
  });
  it('keeps context accessible after closing the receipt and reopening an old session, without reading Insights', async () => {
    const detail = completedDetail(); detail.session.logDate = '2025-01-02';
    const receipt = { ...testFinished(), logDate: detail.session.logDate };
    const load = jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(ok(detail));
    const api = { detail: load, discard: jest.fn<CompletedSessionApi['discard']>() };
    const view = wrap(<CompletedSessionScreen api={api} sessionId={detail.session.id} initialDetail={detail} finished={receipt} onHome={jest.fn()} />);
    await flush();
    fireEvent.press(within(view.getByTestId('post-workout-screen')).getByRole('button', { name: 'Ver sesión' }));
    expect(view.queryByTestId('post-workout-screen')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Ver qué cambió' }));
    const href = { pathname: '/(tabs)/train/insights', params: { session: detail.session.id, date: '2025-01-02', fromSession: '1' } };
    expect(mockPush).toHaveBeenLastCalledWith(href);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockClient.read.mock.calls.filter(([options]) => String((options as { path: string }).path).includes('performance-insights'))).toHaveLength(0);
    view.unmount();
    const reopened = wrap(<CompletedSessionScreen api={api} sessionId={detail.session.id} onHome={jest.fn()} />);
    await flush();
    fireEvent.press(reopened.getByRole('button', { name: 'Ver qué cambió' }));
    expect(mockPush).toHaveBeenLastCalledWith(href);
  });
  it('retires the completed detail and its context link on a direct account switch through the real provider', async () => {
    mockOwner = 'a';
    const detail = completedDetail();
    let finishOther!: (value: Awaited<ReturnType<CompletedSessionApi['detail']>>) => void;
    const first = { detail: jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(ok(detail)), discard: jest.fn<CompletedSessionApi['discard']>() };
    const other = { detail: jest.fn<CompletedSessionApi['detail']>().mockImplementation(() => new Promise(resolve => { finishOther = resolve; })), discard: jest.fn<CompletedSessionApi['discard']>() };
    function ScopedSession() {
      const { client } = useRealMobileApi();
      const [api] = useState(() => mockOwner === 'a' ? first : other);
      return client ? <CompletedSessionScreen api={api} sessionId={detail.session.id} onHome={jest.fn()} /> : null;
    }
    const tree = () => historyRoot(<MobileApiProvider><ScopedSession /></MobileApiProvider>);
    const view = render(tree()); await flush();
    expect(view.getByRole('button', { name: 'Ver qué cambió' })).toBeTruthy();
    mockOwner = 'b'; view.rerender(tree()); await flush();
    expect(view.queryByRole('button', { name: 'Ver qué cambió' })).toBeNull();
    expect(other.detail).toHaveBeenCalledTimes(1); expect(first.detail).toHaveBeenCalledTimes(1);
    await act(async () => { finishOther({ status: 'not_found', message: 'No disponible', meta }); });
    expect(view.queryByTestId('completed-session')).toBeNull();
    expect(view.queryByRole('button', { name: 'Ver qué cambió' })).toBeNull();
  });
  it.each(['in_progress', 'discarded', 'invalid_id', 'invalid_date', 'not_found'] as const)('does not link %s to Insights', async kind => {
    const detail = completedDetail();
    if (kind === 'in_progress' || kind === 'discarded') detail.session.status = kind;
    if (kind === 'invalid_id') detail.session.id = 'bad/id';
    if (kind === 'invalid_date') detail.session.logDate = '2026-02-30';
    const load = jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(kind === 'not_found' ? { status: 'not_found', message: 'No disponible', meta } : ok(detail));
    const view = wrap(<CompletedSessionScreen api={{ detail: load, discard: jest.fn<CompletedSessionApi['discard']>() }} sessionId={detail.session.id} onHome={jest.fn()} />);
    await flush();
    expect(view.queryByRole('button', { name: 'Ver qué cambió' })).toBeNull();
  });
  it('confirms, replays an unconfirmed discard with the same key, and leaves only after server confirmation', async () => {
    const discard = jest.fn<CompletedSessionApi['discard']>().mockResolvedValueOnce(lost)
      .mockResolvedValueOnce(ok({ status: 'discarded', sessionId: ID(1), sessionUpdatedAt: '2026-10-01T00:00:00Z' }));
    const alert = jest.spyOn(Alert, 'alert');
    const view = wrap(<CompletedSessionScreen api={api(discard)} sessionId={ID(1)} initialDetail={completedDetail()} onHome={jest.fn()} />);
    await flush();
    fireEvent.press(view.getByRole('button', { name: 'Eliminar sesión' }));
    expect(alert).toHaveBeenCalledWith('¿Eliminar esta sesión?', expect.stringContaining('dejará de aparecer en historial'), expect.any(Array));
    expect(discard).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    await act(async () => { buttons.find(button => button.text === 'Eliminar sesión')?.onPress?.(); });
    await flush();
    expect(view.getByText(/No pudimos confirmar si la sesión se eliminó/)).toBeTruthy(); expect(mockBack).not.toHaveBeenCalled();
    fireEvent.press(view.getAllByRole('button', { name: 'Reintentar eliminación' })[0]!);
    await flush();
    expect(discard).toHaveBeenCalledTimes(2); expect(discard.mock.calls[1][0]).toBe(discard.mock.calls[0][0]);
    expect(mockSuccess).not.toHaveBeenCalled(); expect(mockBack).toHaveBeenCalledTimes(1);
  });
  it('treats an already-discarded session as done, and routes correction and exercise history', async () => {
    const discard = jest.fn<CompletedSessionApi['discard']>().mockResolvedValue({ status: 'conflict', code: 'SESSION_DISCARDED', message: 'x', meta });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => { buttons?.find(button => button.style === 'destructive')?.onPress?.(); });
    const detail = completedDetail();
    const view = wrap(<CompletedSessionScreen api={api(discard)} sessionId={ID(1)} initialDetail={detail} onHome={jest.fn()} />);
    await flush();
    fireEvent.press(view.getByRole('button', { name: 'Corregir sesión' }));
    expect(mockPush).toHaveBeenCalledWith(`/(tabs)/train/correct/${ID(1)}`);
    fireEvent.press(view.getByTestId(`revisit-toggle-${detail.exercises[0].id}`));
    fireEvent.press(view.getByRole('button', { name: 'Ver historial de PRESS' }));
    expect(mockPush).toHaveBeenCalledWith(`/(tabs)/train/history/exercise/${detail.exercises[0].exerciseId}`);
    fireEvent.press(view.getByRole('button', { name: 'Eliminar sesión' }));
    await flush();
    expect(alert).toHaveBeenCalled(); expect(mockBack).toHaveBeenCalledTimes(1);
  });
  it('SF1: the coordinated comparison opens set by set with "antes"', async () => {
    const detail = completedDetail(), press = detail.exercises[0];
    const summary = jest.fn<NonNullable<CompletedSessionApi['summary']>>().mockResolvedValue(ok({ sessionId: detail.session.id, volumeKg: 320, highlights: [],
      exercises: [{ sessionExerciseId: press.id, exerciseId: press.exerciseId, status: 'improved' as const, change: { kind: 'reps' as const, amount: 1 },
        previous: { sessionId: ID(2), endedAt: '2026-09-26T13:00:00Z', sets: [{ weightKg: 40, reps: 7 }] } }] }));
    const view = wrap(<CompletedSessionScreen api={{ ...api(jest.fn<CompletedSessionApi['discard']>()), summary }} sessionId={ID(1)} initialDetail={detail} onHome={jest.fn()} />);
    await flush();
    expect(view.getByText('1 serie en 1 h 04 min.')).toBeTruthy();
    expect(view.getByTestId('revisit-achievement').props.children).toBe('1 ejercicio mejor que la última vez.');
    expect(view.getByTestId(`revisit-status-${press.id}`).props.children).toBe('↗ 1 rep');
    expect(view.queryByText('antes 40×7')).toBeNull();
    fireEvent.press(view.getByTestId(`revisit-toggle-${press.id}`));
    expect(view.getByText('antes 40×7')).toBeTruthy();
  });
  it('SF1: collapsed, the list keeps any record in view (the sentence names it)', async () => {
    const detail = completedDetail(), base = detail.exercises[0];
    const id = (n: number) => `56000000-0000-4000-8000-00000000000${n}`;
    detail.exercises = Array.from({ length: 7 }, (_, n) => ({ ...base, id: id(n), exerciseId: id(n), nameSnapshot: `EJ ${n}`,
      payload: { ...base.payload, sets: [{ ...base.payload.sets[0], isCompleted: true, actualWeightKg: 40, actualReps: 8 }] } }));
    const summary = jest.fn<NonNullable<CompletedSessionApi['summary']>>().mockResolvedValue(ok({ sessionId: detail.session.id, volumeKg: 2240,
      highlights: [{ kind: 'record' as const, exerciseId: id(6), name: 'EJ 6', weightMode: 'Peso total', mark: { weightKg: 40, reps: 8 }, previous: { weightKg: 35, reps: 8 } }],
      exercises: detail.exercises.map(exercise => ({ sessionExerciseId: exercise.id, exerciseId: exercise.exerciseId, status: 'first' as const, change: null, previous: null })) }));
    const view = wrap(<CompletedSessionScreen api={{ detail: jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(ok(detail)), discard: jest.fn<CompletedSessionApi['discard']>(), summary }}
      sessionId={ID(1)} initialDetail={detail} onHome={jest.fn()} />);
    await flush();
    expect(view.getByText(/^EJ 3\b/)).toBeTruthy(); expect(view.queryByText(/^EJ 4\b/)).toBeNull(); expect(view.getByText(/^EJ 6\b/)).toBeTruthy();
    expect(view.getByText('+ 2 ejercicios más')).toBeTruthy();
    fireEvent.press(view.getByTestId('revisit-show-all'));
    expect(view.getByText(/^EJ 4\b/)).toBeTruthy(); expect(view.queryByTestId('revisit-show-all')).toBeNull();
  });
  it('shows a discarded session without correction or discard actions', async () => {
    const detail = completedDetail(); detail.session.status = 'discarded';
    const view = wrap(<CompletedSessionScreen api={{ detail: jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(ok(detail)), discard: jest.fn<CompletedSessionApi['discard']>() }}
      sessionId={ID(1)} initialDetail={detail} onHome={jest.fn()} />);
    await flush();
    expect(view.getByTestId('discarded-session')).toBeTruthy();
    expect(view.queryByRole('button', { name: 'Corregir sesión' })).toBeNull(); expect(view.queryByRole('button', { name: 'Eliminar sesión' })).toBeNull();
    expect(mockSetOptions).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Sesión eliminada' }));
  });
});

describe('#475: completed session as a summary, variants folded', () => {
  const XID = (n: number) => `56000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  /** `count` exercises over `groups` muscle groups; exercise n has count − n completed sets, so the groups come ordered. */
  function sessionWith(count: number, groups = count, completed = true): SessionDetailDto {
    const detail = completedDetail(), base = detail.exercises[0], set = base.payload.sets[0];
    detail.exercises = Array.from({ length: count }, (_, n) => ({ ...base, id: XID(n), exerciseId: XID(100 + n), order: n + 1, nameSnapshot: `EJ ${n}`,
      muscleGroupLabelSnapshot: `Grupo ${n % groups}`,
      payload: { ...base.payload, sets: Array.from({ length: count - n }, (_unused, s) => ({ ...set, setNumber: s + 1, isCompleted: completed, actualWeightKg: 40, actualReps: 8 })) } }));
    return detail;
  }
  type Port = ConstructorParameters<typeof ExerciseConfigurationJournal>[1];
  function journalFor(detail: SessionDetailDto, values: Record<number, ConfigurationValue> = {}, port: Partial<Port> = {}) {
    const server = { contractVersion: 'training-exercise-configuration/1' as const, sessionId: detail.session.id, sessionStatus: 'completed' as const,
      items: detail.exercises.map((exercise, n) => ({ sessionExerciseId: exercise.id, exerciseId: exercise.exerciseId, revision: values[n] ? 1 : 0,
        value: values[n] ? { ...values[n], recordedPhase: 'after_session' as const } : null, previous: null })) };
    const read = jest.fn<Port['read']>(port.read ?? (async () => ({ status: 'ok', data: server })));
    const write = jest.fn<Port['write']>(port.write ?? (async () => ({ status: 'unavailable' })));
    let keys = 0;
    const journal = new ExerciseConfigurationJournal({ getItem: async () => null, setItem: async () => undefined }, { read, write }, 'owner', detail.session.id, () => `k-${++keys}`);
    return { journal, read, write };
  }
  async function open(detail: SessionDetailDto, journal?: ExerciseConfigurationJournal) {
    const view = wrap(<CompletedSessionScreen api={{ detail: jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(ok(detail)), discard: jest.fn<CompletedSessionApi['discard']>() }}
      sessionId={detail.session.id} initialDetail={detail} onHome={jest.fn()} configurations={journal} />);
    // The screen's hook starts this read; here the journal is handed in, so the test starts it once.
    if (journal) await act(async () => { await journal.refresh(); });
    await flush();
    return view;
  }
  const muscleRows = (view: ReturnType<typeof wrap>) => within(view.getByTestId('revisit-muscles')).queryAllByLabelText(/^Grupo \d+: \d+ series?$/);

  it.each([[0, 0], [1, 1], [3, 3], [9, 3]])('with %i muscle groups shows %i at first, in the same order, and keeps access to all', async (groups, first) => {
    const detail = groups ? sessionWith(9, groups) : sessionWith(1, 1, false);
    const view = await open(detail);
    if (!groups) { expect(view.queryByTestId('revisit-muscles')).toBeNull(); return; }
    expect(muscleRows(view).map(row => row.props.accessibilityLabel.split(':')[0])).toEqual(Array.from({ length: first }, (_, n) => `Grupo ${n}`));
    if (groups <= 3) { expect(view.queryByTestId('revisit-muscles-toggle')).toBeNull(); return; }
    const toggle = view.getByTestId('revisit-muscles-toggle');
    expect(view.getByText('+ 6 grupos más')).toBeTruthy();
    expect(toggle.props.accessibilityState.expanded).toBe(false); expect(toggle.props.accessibilityLabel).toBe('Ver 6 grupos musculares más');
    fireEvent.press(toggle);
    expect(muscleRows(view)).toHaveLength(9); expect(view.getByLabelText('Grupo 8: 1 serie')).toBeTruthy();
    expect(view.getByTestId('revisit-muscles-toggle').props.accessibilityState.expanded).toBe(true); expect(view.getByText('Mostrar menos')).toBeTruthy();
    fireEvent.press(view.getByTestId('revisit-muscles-toggle'));
    expect(muscleRows(view)).toHaveLength(3);
  });

  it.each([[0, 0], [1, 1], [4, 4], [12, 4]])('with %i exercises lists %i at first and folds every variant without reading again', async (count, shown) => {
    const detail = sessionWith(count, Math.min(count, 3) || 1);
    const { journal, read, write } = journalFor(detail);
    const view = await open(detail, journal);
    expect(view.queryAllByTestId(/^completed-exercise-/)).toHaveLength(shown);
    if (count > shown) expect(view.getByText(`+ ${count - shown} ejercicios más`)).toBeTruthy();
    // Nothing unrecorded reads as a pending task while folded.
    expect(view.queryByText(/Sin registrar/)).toBeNull(); expect(view.queryByText('Registrar')).toBeNull();
    expect(view.queryByTestId('session-variants-notice')).toBeNull();
    if (!count) { expect(view.queryByTestId('session-variants')).toBeNull(); return; }
    expect(view.getByTestId('session-variants-status').props.children).toBe('Opcional');
    const toggle = view.getByTestId('session-variants-toggle');
    expect(toggle.props.accessibilityState.expanded).toBe(false); expect(toggle.props.accessibilityLabel).toBe('Variantes de ejercicios. Opcional');
    fireEvent.press(toggle); await flush();
    expect(view.getAllByText('Variante · Sin registrar')).toHaveLength(count);
    expect(view.getByTestId('session-variants-toggle').props.accessibilityState.expanded).toBe(true);
    expect(read).toHaveBeenCalledTimes(1); expect(write).not.toHaveBeenCalled();
  });

  it('places the summary first and the folded variants after the exercises, counting only what was recorded', async () => {
    const detail = sessionWith(3);
    const { journal } = journalFor(detail, { 0: { kind: 'recorded', label: 'Agarre neutro', source: 'entered', repeatedFrom: null }, 1: { kind: 'not_applicable', label: null, source: 'entered', repeatedFrom: null } });
    const view = await open(detail, journal);
    const tree = JSON.stringify(view.toJSON());
    const at = (id: string) => tree.indexOf(`"testID":"${id}"`);
    expect(at('revisit-hero')).toBeLessThan(at('revisit-muscles'));
    expect(at('revisit-muscles')).toBeLessThan(at(`completed-exercise-${XID(0)}`));
    expect(at(`completed-exercise-${XID(2)}`)).toBeLessThan(at('session-variants'));
    expect(view.getByTestId('session-variants-status').props.children).toBe('2 registradas');
    fireEvent.press(view.getByTestId('session-variants-toggle')); await flush();
    // null, not_applicable and a value recorded after the session stay distinct.
    expect(view.getByText('Variante · Agarre neutro · registrada después')).toBeTruthy();
    expect(view.getByText('Variante · No aplica · registrada después')).toBeTruthy();
    expect(view.getByText('Variante · Sin registrar')).toBeTruthy();
  });

  it('a failed read is announced outside the folded section, and only an explicit retry reads again', async () => {
    const detail = sessionWith(3);
    let fail = true;
    const server = journalFor(detail).read;
    const { journal, read } = journalFor(detail, {}, { read: async () => fail ? { status: 'unavailable' } : server() });
    const view = await open(detail, journal);
    const notice = view.getByTestId('session-variants-notice');
    expect(within(notice).getByText('No pudimos leer las variantes. Podés seguir entrenando.')).toBeTruthy();
    expect(view.queryByTestId('session-variants-rows')).toBeNull();
    expect(within(notice).queryByText('Ver variantes')).toBeNull();
    fail = false;
    fireEvent.press(within(notice).getByText('Volver a leer')); await flush();
    expect(read).toHaveBeenCalledTimes(2);
    expect(view.queryByTestId('session-variants-notice')).toBeNull();
  });

  it('an unconfirmed write stays visible while folded and is replayed with the same key, never a second attempt', async () => {
    const detail = sessionWith(3);
    const { journal, write } = journalFor(detail);
    const view = await open(detail, journal);
    await act(async () => { await journal.choose(XID(1), { kind: 'recorded', label: 'Banco a 30°', source: 'entered', repeatedFrom: null }); });
    await flush();
    const notice = view.getByTestId('session-variants-notice');
    expect(within(notice).getByText('Variante sin confirmar. Reintentá: es la misma operación y no se duplica.')).toBeTruthy();
    expect(view.queryByTestId('session-variants-rows')).toBeNull();
    fireEvent.press(within(notice).getByText('Reintentar')); await flush();
    expect(write).toHaveBeenCalledTimes(2);
    expect(write.mock.calls[1]![0]).toEqual(write.mock.calls[0]![0]);
    fireEvent.press(within(view.getByTestId('session-variants-notice')).getByText('Ver variantes')); await flush();
    expect(view.getByTestId('session-variants-rows')).toBeTruthy();
    expect(view.getByTestId('session-variants-toggle').props.accessibilityState.expanded).toBe(true);
  });

  it('a conflict shows the saved value on request, from outside the folded section', async () => {
    const detail = sessionWith(2);
    const { journal } = journalFor(detail, { 0: { kind: 'recorded', label: 'Agarre prono', source: 'entered', repeatedFrom: null } }, { write: async () => ({ status: 'conflict' }) });
    const view = await open(detail, journal);
    await act(async () => { await journal.choose(XID(0), { kind: 'not_applicable', label: null, source: 'entered', repeatedFrom: null }); });
    await flush();
    const notice = view.getByTestId('session-variants-notice');
    expect(within(notice).getByText('La variante cambió en otro lugar. Mostramos la guardada; elegila de nuevo si querés cambiarla.')).toBeTruthy();
    fireEvent.press(within(notice).getByText('Ver variantes')); await flush();
    expect(view.getByText('Variante · Agarre prono · registrada después')).toBeTruthy();
  });

  it('without a signed-in owner (no journal) shows no variants at all, as before', async () => {
    const view = await open(sessionWith(3));
    expect(view.queryByTestId('session-variants')).toBeNull(); expect(view.queryByTestId('session-variants-notice')).toBeNull();
  });
});

describe('historical correction screen', () => {
  beforeEach(() => { mockParams.current = { id: ID(1) }; });
  it('saves only after an edit, with CAS versions, then returns to the re-read session', async () => {
    const detail = completedDetail();
    mockFetchDetail.mockResolvedValue(ok(detail));
    mockCorrect.mockResolvedValue(ok({}));
    const raf = jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(callback => { callback(0); return 0; });
    const view = wrap(<SessionCorrectionScreen />);
    await flush();
    expect(view.getByRole('button', { name: 'Guardar corrección' })).toBeDisabled();
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '45,5');
    fireEvent.press(view.getByRole('button', { name: 'Guardar corrección' }));
    await flush();
    expect(mockCorrect).toHaveBeenCalledTimes(1);
    const [, sessionId, input] = mockCorrect.mock.calls[0] as [unknown, string, { expectedSessionUpdatedAt: string; exercises: { expectedUpdatedAt: string; sets: { actualWeightKg: number | null }[] }[] }];
    expect(sessionId).toBe(detail.session.id); expect(input.expectedSessionUpdatedAt).toBe(detail.session.updatedAt);
    expect(input.exercises[0].expectedUpdatedAt).toBe(detail.exercises[0].updatedAt); expect(input.exercises[0].sets[0].actualWeightKg).toBe(45.5);
    expect(mockSuccess).not.toHaveBeenCalled(); expect(mockBack).toHaveBeenCalledTimes(1);
    raf.mockRestore();
  });
  it('keeps an unknown outcome explicit and replays the identical request; a CAS conflict asks to reload server truth', async () => {
    mockFetchDetail.mockResolvedValue(ok(completedDetail()));
    mockCorrect.mockResolvedValueOnce(lost).mockResolvedValueOnce({ status: 'conflict', code: 'SESSION_CHANGED', message: 'x', meta });
    const view = wrap(<SessionCorrectionScreen />);
    await flush();
    fireEvent.changeText(view.getByLabelText('Reps serie 1 de PRESS'), '9');
    fireEvent.press(view.getByRole('button', { name: 'Guardar corrección' }));
    await flush();
    expect(view.getByText(/No pudimos confirmar si la corrección se guardó/)).toBeTruthy();
    expect(view.getByLabelText('Reps serie 1 de PRESS').props.editable).toBe(false);
    fireEvent.press(view.getByRole('button', { name: 'Reintentar' }));
    await flush();
    expect(mockCorrect.mock.calls[1][2]).toEqual(mockCorrect.mock.calls[0][2]);
    expect(view.getByText(/La sesión cambió desde que abriste la corrección/)).toBeTruthy(); expect(mockBack).not.toHaveBeenCalled();
    fireEvent.press(view.getByRole('button', { name: 'Recargar datos' }));
    await flush();
    expect(mockFetchDetail).toHaveBeenCalledTimes(2);
    expect(view.getByRole('button', { name: 'Guardar corrección' })).toBeDisabled();
  });
  it('rejects invalid values locally without sending', async () => {
    mockFetchDetail.mockResolvedValue(ok(completedDetail()));
    const view = wrap(<SessionCorrectionScreen />);
    await flush();
    fireEvent.changeText(view.getByLabelText('Reps serie 1 de PRESS'), '8,5');
    fireEvent.press(view.getByRole('button', { name: 'Guardar corrección' }));
    expect(view.getByText(/reps de la serie 1 de PRESS/)).toBeTruthy(); expect(mockCorrect).not.toHaveBeenCalled();
  });
  it('shows the save in the button itself while it is in flight, without a second request', async () => {
    mockFetchDetail.mockResolvedValue(ok(completedDetail()));
    mockCorrect.mockReturnValue(new Promise(() => undefined));
    const view = wrap(<SessionCorrectionScreen />);
    await flush();
    fireEvent.changeText(view.getByLabelText('Reps serie 1 de PRESS'), '9');
    fireEvent.press(view.getByRole('button', { name: 'Guardar corrección' }));
    const button = view.getByRole('button', { name: 'Guardando' });
    expect(button.props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(view.queryByRole('button', { name: 'Guardar corrección' })).toBeNull();
    expect(mockCorrect).toHaveBeenCalledTimes(1); expect(mockBack).not.toHaveBeenCalled();
  });
  it('a confirmed rejection comes back to the button, with the message as its hint, and editing clears it', async () => {
    mockFetchDetail.mockResolvedValue(ok(completedDetail()));
    mockCorrect.mockResolvedValue({ status: 'validation', code: 'INVALID', message: 'Ese peso no es válido.', meta });
    const view = wrap(<SessionCorrectionScreen />);
    await flush();
    fireEvent.changeText(view.getByLabelText('Reps serie 1 de PRESS'), '9');
    fireEvent.press(view.getByRole('button', { name: 'Guardar corrección' }));
    await flush();
    expect(view.getByRole('button', { name: 'Guardar corrección' }).props.accessibilityHint).toBe('Ese peso no es válido.');
    expect(view.getByText('Ese peso no es válido.')).toBeTruthy(); expect(mockBack).not.toHaveBeenCalled();
    fireEvent.changeText(view.getByLabelText('Reps serie 1 de PRESS'), '10');
    expect(view.getByRole('button', { name: 'Guardar corrección' }).props.accessibilityHint).toBeUndefined();
  });
  it('refuses to correct a session that is not completed', async () => {
    const detail = completedDetail(); detail.session.status = 'discarded';
    mockFetchDetail.mockResolvedValue(ok(detail));
    const view = wrap(<SessionCorrectionScreen />);
    await flush();
    expect(view.getByText('No se puede corregir')).toBeTruthy(); expect(view.queryByRole('button', { name: 'Guardar corrección' })).toBeNull();
  });
});

describe('history: one screen with calendar, day and exercises (HI1–HI3)', () => {
  const now = () => new Date(2026, 9, 2, 12);
  beforeEach(() => { mockParams.current = {}; mockMonth.mockImplementation(async (...args) => ok({ month: args[1], days: [{ date: '2026-10-01', sessions: 1, completedSets: 20, level: 3 }].filter(day => day.date.startsWith(args[1] as string)) })); });
  it('adopts a new exact route date on an already-mounted Training history while retaining the History origin', async () => {
    mockParams.current = { date: '2026-10-01', historyDate: '2026-10-01', historyMonth: '2026-09' };
    mockDay.mockImplementation(async (...args) => ok({ date: args[1], sessions: [row(ID(1), String(args[1]))], summary: { sessionCount: 1, durationMilliseconds: 3600000, completedSets: 6, volumeKg: 1200 } }));
    const view = wrap(<HistoryScreen now={now} />); await flush();
    expect(mockDay.mock.calls.at(-1)![1]).toBe('2026-10-01');
    mockExercises.mockResolvedValue(ok([]));
    fireEvent.press(view.getByRole('radio', { name: 'Ejercicios' })); await flush();
    mockParams.current = { date: '2026-09-30', historyDate: '2026-09-30', historyMonth: '2026-09' };
    view.rerender(historyRoot(<HistoryScreen now={now} />)); await flush();
    expect(mockDay.mock.calls.at(-1)![1]).toBe('2026-09-30');
    expect(view.getByRole('radio', { name: 'Sesiones' }).props.accessibilityState.checked).toBe(true);
    fireEvent.press(view.getByTestId(`history-session-${ID(1)}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/train/history/[id]', params: { id: ID(1), historyDate: '2026-09-30', historyMonth: '2026-09' } });
    fireEvent.press(view.getByRole('button', { name: 'Volver al día' }));
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/history/day/[date]', params: { date: '2026-09-30', historyMonth: '2026-09' } });
  });
  it('starts only one sessions request when mounting an already-focused history', async () => {
    mockHistory.mockReturnValue(new Promise(() => {}));
    const view = wrap(<HistoryScreen now={now} />);
    await flush();
    expect(mockHistory).toHaveBeenCalledTimes(1);
    expect(mockMonth.mock.calls.map(call => call[1])).toEqual(['2026-09', '2026-10']);
    view.unmount();
  });
  describe('reads after mount (focus, writes, pull-to-refresh)', () => {
    const page = ok({ sessions: [row(ID(1), '2026-10-02')], nextCursor: null });
    const write = () => invalidateConfirmedReads(mockClient as never, '/api/mobile/v1/training/sessions/fixture/discard');
    it('returning re-reads the sessions; the calendar only after a settled write', async () => {
      mockHistory.mockResolvedValue(page);
      const view = wrap(<HistoryScreen now={now} />);
      await flush();
      setFocused(false); setFocused(true); await flush();
      expect(mockHistory).toHaveBeenCalledTimes(2);
      expect(mockMonth).toHaveBeenCalledTimes(2);
      setFocused(false); write(); setFocused(true); await flush();
      expect(mockHistory).toHaveBeenCalledTimes(3);
      expect(mockMonth.mock.calls.slice(2).map(call => call[1])).toEqual(['2026-09', '2026-10']);
      view.unmount();
    });
    it('pull-to-refresh reads each resource once, and later renders do not read again', async () => {
      mockHistory.mockResolvedValue(page);
      const view = wrap(<HistoryScreen now={now} />);
      await flush();
      await act(async () => view.UNSAFE_getByType(RefreshControl).props.onRefresh());
      await flush();
      expect(mockHistory).toHaveBeenCalledTimes(2);
      expect(mockMonth).toHaveBeenCalledTimes(4);
      // Renders that change nothing it reads (opening the calendar shows a month already loaded).
      fireEvent.press(view.getByRole('button', { name: 'Semana' })); await flush();
      fireEvent.press(view.getByRole('button', { name: 'Semana' })); await flush();
      expect(mockHistory).toHaveBeenCalledTimes(2);
      expect(mockMonth).toHaveBeenCalledTimes(4);
      view.unmount();
    });
    const month = (level: number | null) => (...args: unknown[]) => Promise.resolve(ok({ month: args[1],
      days: level === null ? [] : [{ date: '2026-10-01', sessions: 1, completedSets: 20, level }].filter(day => day.date.startsWith(args[1] as string)) }));
    const calendarDay = (view: ReturnType<typeof wrap>) => {
      fireEvent.press(view.getByRole('button', { name: 'Semana' }));
      const label = view.getByTestId('training-month-day-2026-10-01').props.accessibilityLabel as string;
      fireEvent.press(view.getByRole('button', { name: 'Semana' }));
      return label;
    };
    it('after registering a session elsewhere, returning shows it and its intensity', async () => {
      mockHistory.mockResolvedValue(page); mockMonth.mockImplementation(month(null));
      const view = wrap(<HistoryScreen now={now} />);
      await flush();
      expect(calendarDay(view)).toBe('Jueves 1, sin entrenamiento');
      setFocused(false); write();
      mockHistory.mockResolvedValue(ok({ sessions: [row(ID(1), '2026-10-02'), row(ID(4), '2026-10-01')], nextCursor: null }));
      mockMonth.mockImplementation(month(2));
      setFocused(true); await flush();
      expect(view.getByTestId(`history-session-${ID(4)}`)).toBeTruthy();
      expect(calendarDay(view)).toBe('Jueves 1, intensidad 2 de 4');
      view.unmount();
    });
    it('after editing or discarding a session elsewhere, returning drops what changed', async () => {
      mockHistory.mockResolvedValue(ok({ sessions: [row(ID(1), '2026-10-02'), row(ID(4), '2026-10-01')], nextCursor: null }));
      mockMonth.mockImplementation(month(3));
      const view = wrap(<HistoryScreen now={now} />);
      await flush();
      setFocused(false); write();
      mockHistory.mockResolvedValue(page); mockMonth.mockImplementation(month(null));
      setFocused(true); await flush();
      expect(view.queryByTestId(`history-session-${ID(4)}`)).toBeNull();
      expect(calendarDay(view)).toBe('Jueves 1, sin entrenamiento');
      view.unmount();
    });
    it('a failed refresh keeps the last confirmed data, and the next refresh recovers', async () => {
      mockHistory.mockResolvedValue(page); mockMonth.mockImplementation(month(3));
      const view = wrap(<HistoryScreen now={now} />);
      await flush();
      mockHistory.mockResolvedValue(lost); mockMonth.mockResolvedValue(lost);
      await act(async () => view.UNSAFE_getByType(RefreshControl).props.onRefresh()); await flush();
      expect(view.getByTestId(`history-session-${ID(1)}`)).toBeTruthy();
      expect(calendarDay(view)).toBe('Jueves 1, intensidad 3 de 4');
      mockHistory.mockResolvedValue(ok({ sessions: [row(ID(1), '2026-10-02'), row(ID(4), '2026-10-01')], nextCursor: null }));
      mockMonth.mockImplementation(month(4));
      await act(async () => view.UNSAFE_getByType(RefreshControl).props.onRefresh()); await flush();
      expect(view.getByTestId(`history-session-${ID(4)}`)).toBeTruthy();
      expect(calendarDay(view)).toBe('Jueves 1, intensidad 4 de 4');
      view.unmount();
    });
    it('leaving while the first read is in flight cancels it; opening again reads once and shows the data', async () => {
      const signals: AbortSignal[] = [];
      mockHistory.mockImplementation((...args) => { signals.push(args[2] as AbortSignal); return new Promise(() => {}); });
      const first = wrap(<HistoryScreen now={now} />);
      await flush(); first.unmount();
      expect(signals).toHaveLength(1); expect(signals[0]!.aborted).toBe(true);
      mockHistory.mockReset(); mockHistory.mockResolvedValue(page);
      const again = wrap(<HistoryScreen now={now} />);
      await flush();
      expect(mockHistory).toHaveBeenCalledTimes(1);
      expect(again.getByTestId(`history-session-${ID(1)}`)).toBeTruthy();
      again.unmount();
    });
    it('changing the visible months keeps a post-write reload of a month it already had', async () => {
      mockHistory.mockResolvedValue(page);
      const view = wrap(<HistoryScreen now={now} />);
      await flush();
      let finish!: () => void;
      mockMonth.mockImplementation(async (...args) => {
        if (args[1] === '2026-10') await new Promise<void>(resolve => { finish = resolve; });
        return ok({ month: args[1], days: [{ date: '2026-10-01', sessions: 2, completedSets: 40, level: 4 }].filter(day => day.date.startsWith(args[1] as string)) });
      });
      setFocused(false); write(); setFocused(true); await flush();
      fireEvent.press(view.getByRole('button', { name: 'Semana' })); await flush();
      await act(async () => finish()); await flush();
      expect(view.getByLabelText('Jueves 1, intensidad 4 de 4')).toBeTruthy();
      view.unmount();
    });
  });
  it('groups sessions by day with totals, appends the next page with the cursor and opens a session', async () => {
    mockHistory.mockResolvedValueOnce(ok({ sessions: [row(ID(1), '2026-10-02'), row(ID(2), '2026-10-01')], nextCursor: 'next_1' }))
      .mockResolvedValueOnce(ok({ sessions: [row(ID(2), '2026-10-01'), row(ID(3), '2026-09-20')], nextCursor: null }));
    const view = wrap(<HistoryScreen now={now} />);
    await flush();
    expect(view.getByText('Viernes 2')).toBeTruthy();
    expect(mockMonth.mock.calls.map(call => call[1])).toEqual(['2026-09', '2026-10']);
    fireEvent.press(view.getByRole('button', { name: 'Semana' }));
    expect(view.getByLabelText('Jueves 1, intensidad 3 de 4')).toBeTruthy(); expect(view.getByLabelText('Viernes 2, hoy, sin entrenamiento')).toBeTruthy();
    expect(view.getByLabelText('Escala de intensidad: de menos a más')).toBeTruthy();
    // Reaching the end loads the next page (no "Ver más" button).
    fireEvent.scroll(view.getByTestId('history-screen'), { nativeEvent: { contentOffset: { y: 400 }, contentSize: { height: 900 }, layoutMeasurement: { height: 800 } } });
    await flush();
    expect(mockHistory).toHaveBeenLastCalledWith(expect.anything(), 'next_1');
    expect(view.getAllByTestId(/history-session-/)).toHaveLength(3); expect(view.getByText('Domingo 20 de septiembre')).toBeTruthy();
    fireEvent.press(view.getByTestId(`history-session-${ID(3)}`));
    expect(mockPush).toHaveBeenCalledWith(`/(tabs)/train/history/${ID(3)}`);
  });
  it('distinguishes an empty history from an unavailable read, and unavailable intensity from not trained', async () => {
    mockHistory.mockResolvedValueOnce(ok({ sessions: [], nextCursor: null }));
    const empty = wrap(<HistoryScreen now={now} />);
    await flush();
    expect(empty.getByText('Todavía no terminaste ningún entrenamiento')).toBeTruthy();
    empty.unmount();
    mockHistory.mockResolvedValueOnce(lost); mockMonth.mockResolvedValue(lost);
    const unavailable = wrap(<HistoryScreen now={now} />);
    await flush();
    expect(unavailable.getByText(/No pudimos cargar tus sesiones/)).toBeTruthy(); expect(unavailable.queryByText('Todavía no terminaste ningún entrenamiento')).toBeNull();
    expect(unavailable.getByTestId('history-sessions-error')).toBeTruthy();
    expect(unavailable.getByRole('button', { name: 'Reintentar' }).props.accessibilityHint).toBe('No pudimos cargar tus sesiones. Tus datos siguen seguros.');
    fireEvent.press(unavailable.getByRole('button', { name: 'Semana' }));
    expect(unavailable.getByText(/No pudimos cargar los días entrenados/)).toBeTruthy(); expect(unavailable.queryByLabelText(/sin entrenamiento/)).toBeNull();
  });
  it('searches recorded exercises and opens an exercise history', async () => {
    mockHistory.mockResolvedValue(ok({ sessions: [], nextCursor: null }));
    mockExercises.mockResolvedValue(ok([
      { id: ID(4), name: 'Press banca', muscleGroup: 'pecho', muscleLabel: null, implement: 'barra', weightMode: null, lastDate: '2026-10-01', sessions: 3, lastMark: { weightKg: 60, reps: 5 }, bestMark: null },
      { id: ID(5), name: 'Remo', muscleGroup: 'espalda', muscleLabel: null, implement: null, weightMode: null, lastDate: '2026-09-01', sessions: 1, lastMark: null, bestMark: null },
    ]));
    const view = wrap(<HistoryScreen now={now} />);
    await flush();
    fireEvent.press(view.getByRole('radio', { name: 'Ejercicios' }));
    await flush();
    expect(within(view.getByTestId(`history-exercise-${ID(4)}`)).getByText('60 kg × 5')).toBeTruthy();
    fireEvent.changeText(view.getByLabelText('Buscar ejercicio'), 'ESPALDA');
    expect(view.queryByTestId(`history-exercise-${ID(4)}`)).toBeNull();
    fireEvent.press(view.getByTestId(`history-exercise-${ID(5)}`));
    expect(mockPush).toHaveBeenCalledWith(`/(tabs)/train/history/exercise/${ID(5)}`);
  });
  it('opens a chosen day (old Día route) with its summary, an explicit empty day, and "Ver todo" back', async () => {
    mockParams.current = { date: '2026-10-01' };
    mockHistory.mockResolvedValue(ok({ sessions: [row(ID(2), '2026-09-29')], nextCursor: null }));
    mockDay.mockResolvedValueOnce(ok({ date: '2026-10-01', sessions: [row(ID(1), '2026-10-01')],
      summary: { sessionCount: 1, exercisesCompleted: 2, completedSets: 6, durationMilliseconds: null, volumeKg: null } }));
    const view = wrap(<HistoryScreen now={now} />);
    await flush();
    const day = within(view.getByTestId('history-day'));
    expect(day.getByText('Jueves 1')).toBeTruthy(); expect(day.getByText('6')).toBeTruthy(); expect(day.queryByText('volumen')).toBeNull();
    fireEvent.press(view.getByTestId(`history-session-${ID(1)}`));
    expect(mockPush).toHaveBeenCalledWith(`/(tabs)/train/history/${ID(1)}`);
    fireEvent.press(view.getByRole('button', { name: 'Ver todo' })); await flush();
    expect(view.queryByTestId('history-day')).toBeNull(); expect(view.getByTestId(`history-session-${ID(2)}`)).toBeTruthy();
    mockDay.mockResolvedValueOnce(ok({ date: '2026-10-02', sessions: [], summary: { sessionCount: 0, exercisesCompleted: 0, completedSets: 0, durationMilliseconds: null, volumeKg: null } }));
    fireEvent.press(view.getByRole('button', { name: 'Semana' })); await flush();
    expect(view.getByText('Octubre 2026')).toBeTruthy();
    fireEvent.press(view.getByTestId('training-month-day-2026-10-02')); await flush();
    expect(view.getByText('No entrenaste este día')).toBeTruthy(); expect(view.queryByText('Octubre 2026')).toBeNull();
  });
});


describe('exercise history routine scope', () => {
  it('starts in the origin routine, switches server scope, and keeps unavailable distinct from empty', async () => {
    mockParams.current = { id: ID(3), routineId: ID(1) };
    const data = { exercise: { id: ID(3), name: 'PRESS', muscleGroup: null, muscleLabel: null, implement: null, weightMode: null },
      latest: null, best: null, sessions: [], hasMore: false, routines: [{ id: ID(1), name: 'PUSH' }, { id: ID(2), name: 'PULL' }] };
    mockExerciseHistory.mockImplementation(async (...args) => args[4] === ID(2) ? lost : ok(data));
    const view = wrap(<ExerciseHistoryScreen />); await flush();
    expect(view.getByText('Todavía no lo hiciste en PUSH')).toBeTruthy();
    expect(mockExerciseHistory).toHaveBeenLastCalledWith(mockClient, ID(3), 20, expect.anything(), ID(1));
    fireEvent.press(view.getByRole('checkbox', { name: 'Todas' })); await flush();
    expect(mockExerciseHistory).toHaveBeenLastCalledWith(mockClient, ID(3), 20, expect.anything(), null);
    expect(view.getByText('Todavía no lo hiciste')).toBeTruthy();
    fireEvent.press(view.getByRole('checkbox', { name: 'PULL' })); await flush();
    expect(view.queryByText('Todavía no lo hiciste')).toBeNull();
    expect(view.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(view.getByRole('checkbox', { name: 'Todas' })).toBeTruthy();
  });
});

describe('Ejercicios más claros · un ejercicio', () => {
  it('shows the last time as the big number, the reps over weights and each session\'s sets', async () => {
    mockParams.current = { id: ID(3) };
    const sets = (reps: number[]) => reps.map(value => ({ weightKg: 20, reps: value }));
    const session = (id: number, date: string, weight: number, reps: number, setReps: number[]) => ({ routineId: ID(1), sessionId: ID(id), logDate: date, routineName: 'PULL', mark: { weightKg: weight, reps }, completedSets: setReps.length, rirValues: [], sets: weight === 20 ? sets(setReps) : setReps.map(value => ({ weightKg: weight, reps: value })) });
    const latest = session(5, '2026-11-17', 20, 12, [12, 12, 12]);
    mockExerciseHistory.mockResolvedValue(ok({ exercise: { id: ID(3), name: 'REMO', muscleGroup: null, muscleLabel: null, implement: null, weightMode: 'Por brazo' },
      latest, best: latest, hasMore: false, routines: [{ id: ID(1), name: 'PULL' }],
      sessions: [latest, session(4, '2026-11-14', 20, 11, [11, 10]), session(2, '2026-11-10', 17.5, 12, [12])] }));
    const view = wrap(<ExerciseHistoryScreen />); await flush();
    expect(within(view.getByTestId('exercise-history-marks')).getByText('20 kg × 12')).toBeTruthy();
    expect(within(view.getByTestId('exercise-history-marks')).getByText('Récord')).toBeTruthy();
    expect(view.getByLabelText('Reps de tu mejor serie en cada sesión, sobre su peso. 17,5 kg: 12. 20 kg: 11, 12.')).toBeTruthy();
    // #814 · D5: tapping or dragging reads one session with its date; nothing else is asked to the server.
    const plot = () => view.getByTestId('exercise-history-plot');
    fireEvent(plot(), 'layout', { nativeEvent: { layout: { width: 300 } } });
    fireEvent(plot(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(plot().props.accessibilityLabel).toContain('12 reps, Tu mejor serie, 17,5 kg');
    expect(view.getByTestId('exercise-history-cursor', { includeHiddenElements: true })).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Quitar selección del gráfico' }));
    fireEvent.press(plot(), { nativeEvent: { locationX: 299 } });
    expect(plot().props.accessibilityLabel).toContain('12 reps, Tu mejor serie, 20 kg');
    expect(view.getByLabelText(/^Martes, 17 de noviembre, PULL\. Mejor serie 20 kg × 12\. Series: 12, 12, 12, todas con 20 kg$/)).toBeTruthy();
  });
});

describe('detail screens read once per visit', () => {
  it('a completed session: one detail read when it opens, one more when returning from correction', async () => {
    mockParams.current = { id: ID(1) };
    const detail = jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(ok(completedDetail()));
    const view = wrap(<CompletedSessionScreen api={{ detail, discard: jest.fn<CompletedSessionApi['discard']>() }} sessionId={ID(1)} onHome={jest.fn()} />);
    await flush();
    expect(detail).toHaveBeenCalledTimes(1);
    expect(detail.mock.calls[0][0]?.aborted).toBe(false);
    setFocused(false); setFocused(true); await flush();
    expect(detail).toHaveBeenCalledTimes(2);
    view.unmount();
  });
  it('handed over by finish: shown at once and confirmed with a single read', async () => {
    const detail = jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(ok(completedDetail()));
    const view = wrap(<CompletedSessionScreen api={{ detail, discard: jest.fn<CompletedSessionApi['discard']>() }} sessionId={ID(1)} initialDetail={completedDetail()} onHome={jest.fn()} />);
    await flush();
    expect(detail).toHaveBeenCalledTimes(1);
    view.unmount();
  });
  it('an exercise history: one read when it opens, one more when returning', async () => {
    mockParams.current = { id: ID(3) };
    mockExerciseHistory.mockResolvedValue(ok({ exercise: { id: ID(3), name: 'PRESS', muscleGroup: null, muscleLabel: null, implement: null, weightMode: null },
      latest: null, best: null, sessions: [], hasMore: false, routines: [] }));
    const view = wrap(<ExerciseHistoryScreen />); await flush();
    expect(mockExerciseHistory).toHaveBeenCalledTimes(1);
    setFocused(false); setFocused(true); await flush();
    expect(mockExerciseHistory).toHaveBeenCalledTimes(2);
    view.unmount();
  });
});


describe('History day origin through completed session and correction', () => {
  const origin = { historyDate: '2026-09-30', historyMonth: '2026-08' };
  it('passes the origin into the existing correction editor and keeps the original day after saving', async () => {
    mockParams.current = { id: ID(1), ...origin };
    const detail = completedDetail();
    const view = wrap(<CompletedSessionScreen api={{ detail: jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(ok(detail)), discard: jest.fn<CompletedSessionApi['discard']>() }} sessionId={ID(1)} onHome={jest.fn()} />); await flush();
    fireEvent.press(view.getByRole('button', { name: 'Corregir sesión' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/train/correct/[id]', params: { id: ID(1), ...origin } });
    view.unmount();
    mockFetchDetail.mockResolvedValue(ok(detail)); mockCorrect.mockResolvedValue(ok({}));
    const raf = jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(callback => { callback(0); return 0; });
    try {
      const correction = wrap(<SessionCorrectionScreen />); await flush();
      fireEvent.changeText(correction.getByLabelText('Peso serie 1 de PRESS'), '45,5');
      fireEvent.press(correction.getByRole('button', { name: 'Guardar corrección' })); await flush();
      expect(mockCorrect).toHaveBeenCalledTimes(1); expect(mockBack).toHaveBeenCalledTimes(1);
      fireEvent.press(correction.getByRole('button', { name: 'Volver al día' }));
      expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/history/day/[date]', params: { date: origin.historyDate, historyMonth: origin.historyMonth } });
    } finally { raf.mockRestore(); }
  });
  it.each(['discarded', 'not_found', 'unavailable'] as const)('still returns to the original date from %s without correction actions', async state => {
    mockParams.current = { id: ID(1), ...origin };
    const detail = completedDetail(); detail.session.status = 'discarded';
    const read = jest.fn<CompletedSessionApi['detail']>().mockResolvedValue(state === 'discarded' ? ok(detail) : state === 'not_found' ? { status: 'not_found', message: 'No disponible', meta } : lost);
    const view = wrap(<CompletedSessionScreen api={{ detail: read, discard: jest.fn<CompletedSessionApi['discard']>() }} sessionId={ID(1)} onHome={jest.fn()} />); await flush();
    expect(view.queryByRole('button', { name: 'Corregir sesión' })).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Volver al día' }));
    expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/history/day/[date]', params: { date: origin.historyDate, historyMonth: origin.historyMonth } });
  });
});

describe('history session presentation polish', () => {
  it('keeps the cold skeleton until detail, comparisons and feelings have all settled', async () => {
    const detail = completedDetail();
    let resolveSummary!: (value: Awaited<ReturnType<NonNullable<CompletedSessionApi['summary']>>>) => void;
    let resolveFeelings!: (value: Awaited<ReturnType<NonNullable<CompletedSessionApi['feelings']>>>) => void;
    const summary = jest.fn<NonNullable<CompletedSessionApi['summary']>>().mockImplementation(() => new Promise(resolve => { resolveSummary = resolve; }));
    const feelings = jest.fn<NonNullable<CompletedSessionApi['feelings']>>().mockImplementation(() => new Promise(resolve => { resolveFeelings = resolve; }));
    const view = wrap(<CompletedSessionScreen api={{ detail: async () => ok(detail), summary, feelings, discard: jest.fn<CompletedSessionApi['discard']>() }} sessionId={detail.session.id} onHome={jest.fn()} />);
    await flush();
    expect(summary).toHaveBeenCalledTimes(1); expect(feelings).toHaveBeenCalledTimes(1);
    expect(view.queryByTestId('completed-session')).toBeNull();
    expect(mockSetOptions).toHaveBeenLastCalledWith(expect.objectContaining({ title: '' }));
    await act(async () => { resolveSummary(ok({ sessionId: detail.session.id, volumeKg: 320, highlights: [], exercises: [] })); });
    expect(view.queryByTestId('completed-session')).toBeNull();
    await act(async () => { resolveFeelings({ status: 'unavailable' }); }); await flush();
    expect(view.getByTestId('completed-session')).toBeTruthy();
    expect(view.getByText('No pudimos leer las sensaciones.')).toBeTruthy();
    expect(view.queryByText('Comprobando sensaciones…')).toBeNull();
    expect(summary).toHaveBeenCalledTimes(1); expect(feelings).toHaveBeenCalledTimes(1);
  });
  it('moves the historical name and muted dd/mm date into the header after the heading scrolls away', async () => {
    const detail = completedDetail(); detail.session.name = 'PULL'; detail.session.logDate = '2026-11-17';
    const view = wrap(<CompletedSessionScreen api={{ detail: async () => ok(detail), discard: jest.fn<CompletedSessionApi['discard']>() }} sessionId={detail.session.id} onHome={jest.fn()} />);
    await flush();
    const title = () => (mockSetOptions.mock.calls.at(-1)?.[0] as { headerTitle: () => ReactElement | null }).headerTitle();
    expect(title()).toBeNull();
    fireEvent(view.getByTestId('completed-session-heading'), 'layout', { nativeEvent: { layout: { x: 0, y: 16, width: 360, height: 90 } } });
    fireEvent.scroll(view.UNSAFE_getByType(ScrollScreen), { nativeEvent: { contentOffset: { y: 150 } } });
    const compactHeader = title();
    expect(compactHeader).not.toBeNull();
    fireEvent.scroll(view.UNSAFE_getByType(ScrollScreen), { nativeEvent: { contentOffset: { y: 0 } } });
    expect(title()).toBeNull();
    const header = wrap(compactHeader!);
    expect(header.getByText('PULL')).toBeTruthy(); expect(header.getByText('17/11')).toBeTruthy(); header.unmount();
  });
  it('retires prior protected data when a refresh is denied', async () => {
    const detail = jest.fn<CompletedSessionApi['detail']>().mockResolvedValueOnce(ok(completedDetail()))
      .mockResolvedValue({ status: 'unauthorized', meta: { ...meta, httpStatus: 403, outcome: 'unauthorized' } });
    const view = wrap(<CompletedSessionScreen api={{ detail, discard: jest.fn<CompletedSessionApi['discard']>() }} sessionId={ID(1)} onHome={jest.fn()} />);
    await flush(); expect(view.getByTestId('completed-session')).toBeTruthy();
    setFocused(false); setFocused(true); await flush();
    expect(view.queryByTestId('completed-session')).toBeNull(); expect(view.getByTestId('history-session-unavailable')).toBeTruthy();
  });
});

describe('#814 (19) · densidad compacta, piloto en Historial', () => {
  const original = Dimensions.get('window');
  afterEach(() => { act(() => { Dimensions.set({ window: original }); }); });
  const styleOf = (view: ReturnType<typeof wrap>, id: string) => StyleSheet.flatten(view.getByTestId(id).props.style);
  const exercise = { id: ID(5), name: 'PRESS', muscleGroup: 'pecho', muscleLabel: 'Pecho', implement: 'Barra', weightMode: 'Peso total', lastDate: '2026-09-29', lastMark: { weightKg: 40, reps: 8 } };
  async function rows(fontScale: number) {
    Dimensions.set({ window: { ...original, width: 390, fontScale } });
    mockHistory.mockResolvedValue(ok({ sessions: [row(ID(1), '2026-09-29')], nextCursor: null })); mockMonth.mockResolvedValue(ok({ month: '2026-09', days: [] }));
    mockExercises.mockResolvedValue(ok([exercise]));
    const sessions = wrap(<HistoryScreen now={() => new Date(2026, 8, 30, 12)} />); await flush();
    const session = styleOf(sessions, `history-session-${ID(1)}`); sessions.unmount();
    mockParams.current = { tab: 'exercises' };
    const exercises = wrap(<HistoryScreen now={() => new Date(2026, 8, 30, 12)} />); await flush();
    return { session, exercise: styleOf(exercises, `history-exercise-${ID(5)}`) };
  }
  it('takes air out of the rows and keeps 44 pt to touch', async () => {
    const compact = await rows(1);
    expect(compact.session).toMatchObject({ minHeight: 44, paddingVertical: 4 });
    expect(compact.exercise).toMatchObject({ minHeight: 44, paddingVertical: 4 });
  });
  it('large text keeps the comfortable spacing', async () => {
    const roomy = await rows(1.6);
    expect(roomy.session).toMatchObject({ minHeight: 44, paddingVertical: 12 });
    expect(roomy.exercise).toMatchObject({ minHeight: 64, paddingVertical: 8 });
  });
  it('«Ver todo» keeps 44 pt with its slop', async () => {
    mockParams.current = { date: '2026-09-29' }; mockMonth.mockResolvedValue(ok({ month: '2026-09', days: [] }));
    mockDay.mockResolvedValue(ok({ sessions: [], summary: { sessionCount: 0, completedSets: 0, volumeKg: 0, durationMilliseconds: 0 } }));
    const view = wrap(<HistoryScreen now={() => new Date(2026, 8, 30, 12)} />); await flush();
    const { top, bottom } = view.getByRole('button', { name: 'Ver todo' }).props.hitSlop;
    expect(top + bottom + 20).toBeGreaterThanOrEqual(44); expect(bottom).toBeLessThanOrEqual(4); // the next block starts 4 pt below
  });
  it('the rows on their way are as tall as the compact ones', async () => {
    Dimensions.set({ window: { ...original, fontScale: 1 } });
    mockHistory.mockReturnValue(new Promise(() => undefined)); mockMonth.mockResolvedValue(ok({ month: '2026-09', days: [] }));
    const view = wrap(<HistoryScreen now={() => new Date(2026, 8, 30, 12)} />); await flush();
    const rows = view.getAllByTestId('history-skeleton-row', { includeHiddenElements: true });
    expect(rows).toHaveLength(5); expect(StyleSheet.flatten(rows[0]!.props.style)).toMatchObject({ minHeight: 44, paddingVertical: 4 });
  });
});
