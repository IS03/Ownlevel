import { act, fireEvent, render, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { MobileApiClient } from '@/api/client';
import { clearConfirmedReads } from '@/api/confirmed-read-cache';
import type { TrainingHistoryExercise } from '@/api/training-history';
import { OwnlevelThemeProvider } from '@/design-system';
import { defaultNoticePreferences, type NoticePreferences } from '@/notices/notice-preferences';
import { nutritionToday } from '@/nutrition/day-format';
import { averageText, fetchMuscleWeek, muscleRows, muscleWeek, muscleWeekReading, weekNote, weekSummary, type MuscleWeekReading, type WeekChoice } from './muscle-week';
import { watchedNote } from './muscle-notices';
import { MusclesScreen } from './muscles-screen';
import { ProgressRangeProvider, useProgressRange } from './progress-range-context';
import { progressRange, type ProgressRangeState } from './progress-range';
import { training } from './training-fixture.test-helper';

const TODAY = '2026-12-24', MONDAY = '2026-12-21';
const mockPush = jest.fn();
let mockGoal: { goal: number | null; label: string; choices: []; unsaved: boolean } | null = null;
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: 'owner' } } }) }));
let mockNotices: { preferences: NoticePreferences; ready: boolean };
jest.mock('@/notices/notice-preferences', () => ({ ...jest.requireActual<object>('@/notices/notice-preferences'), useNoticePreferences: () => mockNotices }));
jest.mock('./weekly-goal', () => ({ WEEKLY_GOAL_UNSAVED: 'No guardado', useWeeklyGoal: () => mockGoal }));
jest.mock('./weekly-goal-menu', () => jest.requireActual('./weekly-goal-menu.tsx'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: (callback: () => void | (() => void)) => { jest.requireActual<typeof import('react')>('react').useEffect(callback, [callback]); } }));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), haptics: { selection: jest.fn() }, triggerHaptic: jest.fn() }));
jest.mock('@/navigation/scroll-header-screen', () => ({ ScrollHeaderScreen: ({ children }: { children: unknown }) => children }));
jest.mock('@/training/exercise-segmented', () => jest.requireActual('@/training/exercise-segmented.tsx'));
jest.mock('@/home/home-day', () => ({ ...jest.requireActual<object>('@/home/home-day'), homeDay: () => ({ today: '2026-12-24', weekStart: '2026-12-21' }) }));
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }) }));
const mockRead = jest.fn<(options: { path: string }) => Promise<unknown>>();
const mockClient = { read: (options: { path: string }) => mockRead(options), request: jest.fn() } as unknown as MobileApiClient;
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));

const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
const ok = <T,>(data: T) => ({ status: 'ok' as const, data, meta });
const down = (httpStatus: number | null = 500) => ({ status: 'unavailable' as const, reason: 'server' as const, meta: { ...meta, httpStatus, outcome: 'unavailable' as const } });
const exercise = (id: string, muscleGroup: string | null, lastDate: string | null): TrainingHistoryExercise =>
  ({ id, name: id, muscleGroup, muscleLabel: null, implement: null, weightMode: 'Peso total', lastDate, sessions: 1, lastMark: null, bestMark: null }) as TrainingHistoryExercise;
type Muscle = MuscleWeekReading['muscles'][number];
const muscle = (key: string, label: string, sets: number, previousSets: number): Muscle => ({ key, label, sets, previousSets, sessions: sets ? 1 : 0, exerciseIds: [] });
const MUSCLES = [muscle('espalda', 'Espalda', 8, 50), muscle('hombros', 'Hombros', 0, 24)];
const EXERCISES = [exercise('remo', 'espalda', '2026-12-22'), exercise('press', 'hombros', '2026-12-15')];
function answer(choice: WeekChoice, { muscles = MUSCLES, sessions = 3, sets = 48, minutes = 150, average = 50 as number | null, records = 0 } = {}) {
  const week = muscleWeek(choice, TODAY), base = training('custom');
  return { ...base, today: TODAY, period: { ...base.period, start: week.range.start, end: week.range.end, previousStart: week.reference.start, previousEnd: week.reference.end },
    summary: { ...base.summary, sessions, sets, minutes }, personalRecords: Array.from({ length: records }, (_, i) => ({ exerciseId: `r${i}`, name: 'Press', description: 'Nuevo mejor peso' })),
    story: { muscles, routines: sessions ? [{ id: '__free__', name: 'Sesión libre', sessions, previousSessions: 12, sets, minutes, averageMinutes: average, averageExercises: 4, lastDate: week.range.start,
      exerciseIds: [], improved: 0, stable: 0, declined: 0, insufficient: 0 }] : [] } };
}
const day = (date: string) => ({ date, sessions: 1, completedSets: 10, level: 2 as const });
const reading = (over: Parameters<typeof answer>[1] = {}, trained = ['2026-11-24'], choice: WeekChoice = 'current') => { const data = answer(choice, over); return muscleWeekReading(muscleWeek(choice, TODAY), data, data.story, trained); };

describe('the week and its reference', () => {
  it('Monday to today while open, against the four whole weeks before it; the last one is whole', () => {
    expect(muscleWeek('current', TODAY)).toEqual({ choice: 'current', open: true, range: { start: MONDAY, end: TODAY }, reference: { start: '2026-11-23', end: '2026-12-20' } });
    expect(muscleWeek('previous', TODAY)).toEqual({ choice: 'previous', open: false, range: { start: '2026-12-14', end: '2026-12-20' }, reference: { start: '2026-11-16', end: '2026-12-13' } });
  });
  it('Sunday is still this week; on Monday it closes', () => {
    expect(muscleWeek('current', '2026-12-27')).toMatchObject({ open: true, range: { start: MONDAY, end: '2026-12-27' } });
    expect(muscleWeek('current', '2026-12-28').range).toEqual({ start: '2026-12-28', end: '2026-12-28' });
    expect(muscleWeek('previous', '2026-12-28').range).toEqual({ start: MONDAY, end: '2026-12-27' });
  });
  it('the day is Córdoba\'s: Monday 00:30 UTC is still Sunday there', () => {
    expect(muscleWeek('current', nutritionToday(new Date('2026-12-28T00:30:00Z'))).range).toEqual({ start: MONDAY, end: '2026-12-27' });
    expect(muscleWeek('current', nutritionToday(new Date('2026-12-28T03:00:00Z'))).range.start).toBe('2026-12-28');
  });
  it('is a total over four: a week without training inside it counts as zero, with one decimal at most', () => {
    const rows = muscleRows(EXERCISES, reading({ muscles: [muscle('espalda', 'Espalda', 8, 49), muscle('hombros', 'Hombros', 0, 6)] }), TODAY);
    expect(rows.map(row => [row.key, row.average === null ? null : averageText(row.average)])).toEqual([['hombros', 'promedio 1,5 por semana'], ['espalda', 'promedio 12,3 por semana']]);
  });
  it('exists only with a session in the first of the four weeks or before, within what was read', () => {
    expect(reading({}, ['2026-11-29']).hasReference).toBe(true);
    expect(reading({}, ['2026-11-02']).hasReference).toBe(true);
    const late = reading({}, ['2026-11-30', '2026-12-08']);
    expect(late.hasReference).toBe(false);
    expect(muscleRows(EXERCISES, late, TODAY).map(row => row.average)).toEqual([null, null]);
    expect(weekNote(late, TODAY)).toBe('Hasta hoy, jueves · Todavía sin referencia');
  });
});

describe('the summary line', () => {
  it('sessions, sets and duration; records only if there were any', () => {
    expect(weekSummary(reading())).toBe('3 sesiones · 48 series · 2 h 30 min');
    expect(weekSummary(reading({ sessions: 1, sets: 1, minutes: 45, records: 1 }))).toBe('1 sesión · 1 serie · 45 min · 1 récord');
    expect(weekSummary(reading({ sessions: 0, sets: 0, minutes: 0 }))).toBe('0 sesiones · 0 series');
  });
  it('a missing duration is said, never a partial total', () => {
    expect(weekSummary(reading({ minutes: 100, average: null }))).toBe('3 sesiones · 48 series · Duración incompleta');
  });
  it('the goal goes beside the sessions, reached, passed or not; never on a closed week', () => {
    expect(weekSummary(reading(), 4)).toBe('3 sesiones · objetivo 4 · 48 series · 2 h 30 min');
    expect(weekSummary(reading({ sessions: 5 }), 4)).toBe('5 sesiones · objetivo 4 · 48 series · 2 h 30 min');
    expect(weekSummary(reading({ sessions: 0, sets: 0, minutes: 0 }), 4)).toBe('0 sesiones · objetivo 4 · 0 series');
    expect(weekSummary(reading({}, undefined, 'previous'), 4)).toBe('3 sesiones · 48 series · 2 h 30 min');
  });
  it('a closed week says its dates', () => { expect(weekNote(reading({}, ['2026-11-17'], 'previous'), TODAY)).toBe('14–20 dic'); });
});

describe('the rows', () => {
  it('the longest ago first, «Sin grupo» last and cardio out, with a mark for the total', () => {
    const read = reading({ muscles: [muscle('unassigned', 'Sin grupo', 2, 0), muscle('cardio', 'Cardio', 1, 4), ...MUSCLES] });
    const rows = muscleRows([...EXERCISES, exercise('cinta', 'cardio', '2026-12-21'), exercise('otro', null, '2026-12-01')], read, TODAY);
    expect(rows.map(row => [row.label, row.sets, row.last])).toEqual([['Hombros', 0, 'Hace 9 días'], ['Espalda', 8, 'Hace 2 días'], ['Sin grupo', 2, 'Esta semana']]);
    expect([read.cardio, reading().cardio]).toEqual([true, false]);
  });
  it('the last time is never older than the sets on screen', () => {
    const stale = [exercise('remo', 'espalda', '2026-12-10'), exercise('press', 'hombros', null)];
    const last = (over: Muscle[], choice: WeekChoice = 'current') => muscleRows(stale, reading({ muscles: over }, undefined, choice), TODAY).map(row => [row.key, row.last]);
    expect(last([muscle('espalda', 'Espalda', 4, 0)])).toEqual([['espalda', 'Esta semana'], ['hombros', 'Sin series todavía']]);
    expect(last([muscle('espalda', 'Espalda', 4, 0)], 'previous')[0]).toEqual(['espalda', 'La semana pasada']);
    expect(last([muscle('hombros', 'Hombros', 0, 3)])).toContainEqual(['hombros', null]);
  });
  it('without the week, the rows say when and no count', () => {
    expect(muscleRows(EXERCISES, null, TODAY).map(row => [row.sets, row.average, row.last])).toEqual([[null, null, 'Hace 9 días'], [null, null, 'Hace 2 días']]);
  });
});

describe('the reading', () => {
  beforeEach(() => { mockRead.mockReset(); });
  it('one existing read of the week against its four weeks, and the calendar of when they began', async () => {
    mockRead.mockImplementation(async ({ path }) => path.includes('/history/days') ? ok({ month: '2026-11', days: [day('2026-11-24')] }) : ok(answer('current')));
    const result = await fetchMuscleWeek(mockClient, muscleWeek('current', TODAY));
    expect(result).toMatchObject({ status: 'ok', data: { sessions: 3, sets: 48, minutes: 150, hasReference: true } });
    expect(mockRead.mock.calls.map(([options]) => options.path)).toEqual([
      '/api/mobile/v1/progress/training?period=custom&from=2026-12-21&to=2026-12-24&compareFrom=2026-11-23&compareTo=2026-12-20&inPeriod=2&story=2&times=1',
      '/api/mobile/v1/training/history/days?month=2026-11']);
  });
  it('fails whole if either part does', async () => {
    mockRead.mockImplementation(async ({ path }) => path.includes('/history/days') ? down() : ok(answer('current')));
    expect((await fetchMuscleWeek(mockClient, muscleWeek('current', TODAY))).status).toBe('unavailable');
    mockRead.mockImplementation(async ({ path }) => path.includes('/history/days') ? ok({ month: '2026-11', days: [] }) : ok({ ...answer('current'), story: undefined }));
    expect((await fetchMuscleWeek(mockClient, muscleWeek('current', TODAY))).status).toBe('unavailable');
  });
});

const mockRange = jest.fn<(state: ProgressRangeState) => void>();
function Probe() { mockRange(useProgressRange().state); return null; }
const flush = () => act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
async function open() {
  const view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <OwnlevelThemeProvider initialMode="light"><ProgressRangeProvider initialToday={TODAY}><Probe /><MusclesScreen /></ProgressRangeProvider></OwnlevelThemeProvider></SafeAreaProvider>);
  await flush(); return view;
}
let week: (path: string) => unknown;
const notices = (setting: object = {}, extra: Partial<NoticePreferences> = {}): NoticePreferences => ({ ...defaultNoticePreferences, ...extra,
  reminders: { muscles: { enabled: true, hour: 18, minute: 0, afterDays: 10, groups: ['hombros'], ...setting } } });
describe('#785 · what the bell says', () => {
  const NOW = Date.parse('2026-12-24T12:00:00Z'), shown = ['espalda', 'hombros'];
  it('names the days of the setting and the chosen groups that are not in the list', () => {
    expect(watchedNote(notices(), shown, NOW)).toEqual({ marked: true, text: 'En tus avisos a los 10 días sin series.' });
    expect(watchedNote(notices({ groups: ['cardio', 'hombros', 'pecho'] }), shown, NOW)?.text).toBe('En tus avisos a los 10 días sin series. También incluyen Pecho y Cardio.');
    expect(watchedNote(notices({ groups: ['cardio'] }), shown, NOW)).toEqual({ marked: false, text: 'Tus avisos incluyen Cardio.' });
  });
  it('off, without groups or never configured there is nothing to say; paused is said while it lasts', () => {
    for (const none of [notices({ enabled: false }), notices({ groups: [] }), notices({ groups: undefined }), defaultNoticePreferences]) expect(watchedNote(none, shown, NOW)).toBeNull();
    expect(watchedNote(notices({}, { pausedUntil: 'manual' }), shown, NOW)?.text).toBe('En tus avisos a los 10 días sin series. Están pausados.');
    expect(watchedNote(notices({}, { pausedUntil: NOW - 1 }), shown, NOW)?.text).toBe('En tus avisos a los 10 días sin series.');
  });
});
describe('Progreso › Músculos', () => {
  beforeEach(() => {
    mockFontScale = 1; mockGoal = null; mockNotices = { preferences: defaultNoticePreferences, ready: true }; jest.clearAllMocks(); clearConfirmedReads(mockClient);
    week = path => ok(path.includes('from=2026-12-21') ? answer('current') : answer('previous', { sessions: 4, sets: 60, minutes: 60 }));
    mockRead.mockReset().mockImplementation(async ({ path }) => path.includes('/history/exercises') ? ok(EXERCISES)
      : path.includes('/history/days') ? ok({ month: path.slice(-7), days: [day(`${path.slice(-7)}-17`), day(`${path.slice(-7)}-24`)] }) : week(path));
  });
  it('opens on this week: the two numbers of each group, without a difference, an arrow or what is missing', async () => {
    const view = await open();
    expect(view.getByText('3 sesiones · 48 series · 2 h 30 min')).toBeTruthy();
    expect(view.getByText('Hasta hoy, jueves')).toBeTruthy();
    expect(view.getByLabelText('Espalda: 8 series, promedio 12,5 por semana, Hace 2 días')).toBeTruthy();
    expect(view.getByLabelText('Hombros: 0 series, promedio 6 por semana, Hace 9 días')).toBeTruthy();
    expect(view.queryByText(/[↗↘%+−]|falta|racha|ideal|mínimo|cardio|récord/iu)).toBeNull();
  });
  it('«Semana pasada» reads that week; «Ver detalle» opens Entrenamiento on the week looked at', async () => {
    const view = await open();
    fireEvent.press(view.getByText('Semana pasada')); await flush();
    expect(view.getByText('4 sesiones · 60 series · 1 h')).toBeTruthy(); expect(view.getByText('14–20 dic')).toBeTruthy();
    fireEvent.press(view.getByTestId('muscles-detail'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/progress/trends/training');
    const range = mockRange.mock.lastCall![0];
    expect([range.unit, progressRange(range, TODAY)]).toEqual(['week', { start: '2026-12-14', end: '2026-12-20' }]);
  });
  it('«Objetivo semanal» belongs to the open week: row and number leave with it', async () => {
    mockGoal = { goal: 4, label: '4', choices: [], unsaved: false };
    const view = await open();
    expect(view.getByText('3 sesiones · objetivo 4 · 48 series · 2 h 30 min')).toBeTruthy(); expect(view.getByLabelText('Objetivo semanal: 4 sesiones')).toBeTruthy();
    fireEvent.press(view.getByText('Semana pasada')); await flush();
    expect(view.getByText('4 sesiones · 60 series · 1 h')).toBeTruthy(); expect(view.queryByText(/objetivo/iu)).toBeNull();
  });
  it('a failed week says so and can be asked again; the last time stays and nothing reads zero', async () => {
    week = () => down();
    const view = await open();
    expect(view.getByText('No pudimos leer las series de la semana.')).toBeTruthy();
    expect(view.getByLabelText('Espalda: Hace 2 días')).toBeTruthy();
    expect(view.queryByText(/series?$|sesiones/u)).toBeNull();
    week = () => ok(answer('current'));
    fireEvent.press(within(view.getByTestId('muscles-week-error')).getByRole('button', { name: 'Reintentar' })); await flush();
    expect(view.queryByTestId('muscles-week-error')).toBeNull(); expect(view.getByText('8 series')).toBeTruthy();
  });
  it('a denied read leaves nothing on screen', async () => {
    week = () => down(403);
    const view = await open();
    expect(view.getByText('No pudimos cargar tus músculos')).toBeTruthy(); expect(view.queryByTestId('muscles-list')).toBeNull();
  });
  it('with large text the row stacks and nothing is cut', async () => {
    mockFontScale = 2;
    const view = await open();
    expect(view.getByTestId('muscle-espalda')).toHaveStyle({ flexDirection: 'column' });
    expect(view.getByTestId('muscles-list').findAll(node => typeof node.props.numberOfLines === 'number' || node.props.allowFontScaling === false)).toHaveLength(0);
  });
  it('#785: marks only the groups in the reminder, in both weeks, seen and heard', async () => {
    mockNotices = { preferences: notices(), ready: true };
    const view = await open();
    expect(view.getByTestId('muscle-hombros-notices')).toBeTruthy(); expect(view.queryByTestId('muscle-espalda-notices')).toBeNull();
    expect(view.getByLabelText('Hombros: 0 series, promedio 6 por semana, Hace 9 días, en tus avisos')).toBeTruthy();
    expect(view.getByLabelText('Espalda: 8 series, promedio 12,5 por semana, Hace 2 días')).toBeTruthy();
    expect(view.getByText('En tus avisos a los 10 días sin series.')).toBeTruthy();
    fireEvent.press(view.getByText('Semana pasada')); await flush();
    expect(view.getByTestId('muscle-hombros-notices')).toBeTruthy();
  });
  it('#785: with the reminder off, or not read yet, nothing is marked', async () => {
    for (const none of [{ preferences: notices({ enabled: false }), ready: true }, { preferences: notices(), ready: false }]) {
      mockNotices = none;
      const view = await open();
      expect(view.queryByTestId('muscle-hombros-notices')).toBeNull(); expect(view.queryByTestId('muscles-notices')).toBeNull(); view.unmount();
    }
  });
});
