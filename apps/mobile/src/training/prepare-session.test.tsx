import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { MobileApiClient } from '@/api/client';
import { clearConfirmedReads, confirmedReads, invalidateConfirmedReads } from '@/api/confirmed-read-cache';
import type { RoutineDetail } from '@/api/routine-editor';
import { detailFixture } from '@/api/routine-editor.fixture';
import { OwnlevelThemeProvider, type ThemeMode } from '@/design-system';
import { estimatedDuration, handRoutine, preparedExercise } from './prepare-session';
import { PrepareSessionScreen } from './prepare-session-screen';
import { recentSessions, rememberingSessions } from './recent-sessions';

const mockFetch = jest.fn<(...args: unknown[]) => Promise<unknown>>(), mockStart = jest.fn(), mockPush = jest.fn();
const mockClient = {};
let mockFontScale = 1, mockParams: Record<string, string> = {};
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 393, height: 852, scale: 3, fontScale: mockFontScale }) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams, useRouter: () => ({ push: mockPush, replace: jest.fn() }) }));
jest.mock('./use-session-starter', () => ({ useSessionStarter: () => ({ element: null, start: mockStart }) }));
jest.mock('@/api', () => ({
  useApiResource: jest.requireActual<typeof import('@/api/resource')>('@/api/resource').useApiResource,
  useMobileApi: () => ({ client: mockClient }), fetchRoutineDetail: (...args: unknown[]) => mockFetch(...args),
}));

const client = mockClient as MobileApiClient, id = detailFixture.routine.id, meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
const session = (day: number, minutes: number | null, routineId: string | null = id) => ({ routineId, endedAt: `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`, durationMilliseconds: minutes === null ? null : minutes * 60_000 });
const remember = (...sessions: ReturnType<typeof session>[]) => rememberingSessions(client, async () => ({ status: 'ok', data: { recent: sessions as never[] }, meta }));
const base = detailFixture.items[0]!;
const detail: RoutineDetail = { routine: detailFixture.routine, items: [
  { ...base, exercise: { ...base.exercise, isActive: true }, targets: { ...base.targets, sets: [
    { setNumber: 1, targetReps: 12, targetWeightKg: 20, targetRir: null, notes: null, setKind: 'warmup' },
    { setNumber: 2, targetReps: 8, targetWeightKg: 60, targetRir: null, notes: null, setKind: 'work' }, { setNumber: 3, targetReps: 8, targetWeightKg: 60, targetRir: null, notes: null, setKind: 'work' }] } },
  { ...base, routineExerciseId: 'second', exercise: { ...base.exercise, name: 'Fondos' }, targets: { ...base.targets, sets: [{ setNumber: 1, targetReps: null, targetWeightKg: null, targetRir: null, notes: null }] } },
] };
const loaded = (value: RoutineDetail = detail) => ({ status: 'ok', data: { kind: 'detail', detail: value }, meta });
async function show(theme: ThemeMode = 'light') {
  const view = render(<SafeAreaProvider initialMetrics={{ frame: { height: 852, width: 393, x: 0, y: 0 }, insets: { bottom: 34, left: 0, right: 0, top: 47 } }}>
    <OwnlevelThemeProvider initialMode={theme}><PrepareSessionScreen /></OwnlevelThemeProvider></SafeAreaProvider>);
  await act(async () => undefined); return view;
}
const start = (view: Awaited<ReturnType<typeof show>>) => fireEvent.press(view.getByRole('button', { name: 'Empezar' }));

beforeEach(() => { jest.clearAllMocks(); mockFontScale = 1; mockParams = { id, name: 'PUSH' }; mockFetch.mockResolvedValue(loaded()); });
afterEach(async () => { clearConfirmedReads(client); await remember(); });

describe('duración estimada', () => {
  it('is the median of the last five of that routine', () => {
    expect(estimatedDuration([session(1, 200), session(2, 40), session(3, 50), session(4, 60), session(5, 70), session(6, 80), session(7, 5, 'other')], id)).toEqual({ milliseconds: 60 * 60_000, sessions: 5 });
    expect(estimatedDuration([session(1, 40), session(2, 50), session(3, 60), session(4, 90)], id)).toEqual({ milliseconds: 55 * 60_000, sessions: 4 });
  });
  it('says nothing with fewer than three; an unknown duration is not a zero', () => {
    expect(estimatedDuration([session(1, 40), session(2, 50)], id)).toBeNull();
    expect(estimatedDuration([session(1, 40), session(2, 50), session(3, null), session(4, 0), session(5, 60, null)], id)).toBeNull();
  });
  it('forgets the sessions once a training write settles, or when the read is denied', async () => {
    confirmedReads(client); await remember(session(1, 40));
    expect(recentSessions(client)).toHaveLength(1);
    invalidateConfirmedReads(client, '/api/mobile/v1/training/sessions');
    expect(recentSessions(client)).toBeNull();
    await remember(session(1, 40)); expect(recentSessions(client)).toHaveLength(1);
    await rememberingSessions(client, async () => ({ status: 'unauthorized', meta: { ...meta, httpStatus: 401 } }) as never);
    expect(recentSessions(client)).toBeNull();
  });
});

describe('Preparar sesión', () => {
  it.each<[ThemeMode, number]>([['light', 1], ['dark', 1], ['light', 2]])('shows the confirmed targets, the estimate and starts (%s, letra %p)', async (theme, fontScale) => {
    mockFontScale = fontScale;
    await remember(session(1, 50), session(2, 52), session(3, 70));
    const view = await show(theme);
    expect(view.getByLabelText('Duración estimada: 52 min. Mediana de tus últimas 3 sesiones de esta rutina')).toBeTruthy();
    expect(view.getByText('2 series + 1 de calentamiento')).toBeTruthy();
    expect(view.getByText('Objetivo: 60 kg × 8')).toBeTruthy();
    expect(view.getByText('Sin objetivo')).toBeTruthy();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    start(view); expect(mockStart).toHaveBeenCalledWith({ routineId: id });
    fireEvent.press(view.getByRole('button', { name: 'Ver la rutina' })); expect(mockPush).toHaveBeenCalledWith(`/(tabs)/train/routines/${id}`);
  });
  it('from the routine it uses the reading on screen and asks for nothing', async () => {
    mockParams = { id, name: 'PUSH', from: 'routine' }; handRoutine(client, detail);
    const view = await show();
    expect(view.getByText('Fondos')).toBeTruthy(); expect(mockFetch).not.toHaveBeenCalled();
    expect(view.queryByTestId('prepare-duration')).toBeNull();
    expect(view.queryByRole('button', { name: 'Ver la rutina' })).toBeNull();
  });
  it('can start while the exercises load and when they fail', async () => {
    mockFetch.mockReturnValueOnce(new Promise(() => undefined));
    const loading = await show(); start(loading); expect(mockStart).toHaveBeenCalledTimes(1); loading.unmount();
    mockFetch.mockResolvedValue({ status: 'unavailable', reason: 'network', meta: { ...meta, httpStatus: null, outcome: 'unavailable' } });
    const view = await show(); await waitFor(() => expect(view.getByTestId('prepare-unavailable')).toBeTruthy());
    start(view); expect(mockStart).toHaveBeenCalledTimes(2);
  });
  it('an archived or missing routine cannot be started', async () => {
    mockFetch.mockResolvedValue(loaded({ ...detail, routine: { ...detail.routine, isActive: false } }));
    const archived = await show(); expect(archived.queryByRole('button', { name: 'Empezar' })).toBeNull(); archived.unmount();
    mockFetch.mockResolvedValue({ status: 'ok', data: { kind: 'not_found' }, meta });
    const gone = await show(); expect(gone.getByText('Esta rutina ya no está disponible.')).toBeTruthy(); expect(gone.queryByRole('button', { name: 'Empezar' })).toBeNull();
  });
  it('reads the plan aloud', () => expect(preparedExercise(detail.items[0]!).spoken).toBe('Press. Pecho, Barra, Peso total. 2 series y 1 de calentamiento. Objetivo: 60 kg por 8 reps'));
});
