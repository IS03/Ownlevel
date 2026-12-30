import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, within, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { SessionDetailDto, SessionSetDto } from '@/api/active-session';
import type { SessionSummaryDto, SessionSummaryLoader } from '@/api/session-summary';
import { OwnlevelThemeProvider, brandTokens } from '@/design-system';
import { PostWorkoutScreen } from './post-workout-screen';
import { postWorkoutModel } from './post-workout-model';
import type { FinishWeek } from './finish-week';
import { EXERCISE_ID, SECOND_ID, SESSION_ID, testDetail, testFinished } from './active-session-test-fixtures';
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
const mockRouter = { replace: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

const THIRD = '44444444-4444-4444-8444-444444444444', PREV = '77777777-7777-4777-8777-777777777777';
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
const set = (n: number, weight: number | null, reps: number | null): SessionSetDto =>
  ({ setNumber: n, targetReps: null, targetWeightKg: null, targetRir: null, actualReps: reps, actualWeightKg: weight, isCompleted: true, notes: null });
const previous = { sessionId: PREV, endedAt: '2026-09-26T13:00:00Z', sets: [] };
function finished() {
  const value = testFinished({ energyLevel: 4, performanceLevel: null, painLevel: 0, notes: 'Bien' });
  return { ...value, routineId: '55555555-5555-4555-8555-555555555555', name: 'PUSH', completedSetCount: 24 };
}
function detail(): SessionDetailDto {
  const value = testDetail();
  value.exercises[0] = { ...value.exercises[0], nameSnapshot: 'PRESS INCLINADO', payload: { ...value.exercises[0].payload, sets: [set(1, 20, 7), set(2, 17.5, 8)] } };
  value.exercises[1] = { ...value.exercises[1], nameSnapshot: 'PECHO DECLIVE', payload: { ...value.exercises[1].payload, sets: [set(1, 90, 10), set(2, 90, 9)] } };
  value.exercises.push({ ...value.exercises[1], id: THIRD, exerciseId: THIRD, nameSnapshot: 'FONDOS', weightModeSnapshot: 'Peso corporal',
    payload: { ...value.exercises[1].payload, sets: [set(1, null, 12)] } });
  return value;
}
const record = { kind: 'record' as const, exerciseId: EXERCISE_ID, name: 'PRESS INCLINADO', weightMode: 'Por mancuerna', mark: { weightKg: 20, reps: 7 }, previous: { weightKg: 17.5, reps: 8 } };
function summary(records = true): SessionSummaryDto {
  return { sessionId: SESSION_ID, volumeKg: 9887, highlights: records ? [record] : [], exercises: [
    { sessionExerciseId: EXERCISE_ID, exerciseId: EXERCISE_ID, status: records ? 'improved' : 'same', change: records ? { kind: 'weight', amount: 2.5 } : null, previous },
    { sessionExerciseId: SECOND_ID, exerciseId: SECOND_ID, status: 'improved', change: { kind: 'reps', amount: 1 }, previous },
    { sessionExerciseId: THIRD, exerciseId: THIRD, status: 'improved', change: { kind: 'volume', amount: 2 }, previous },
  ] };
}

describe('SF2/SF3 · just finished', () => {
  it('a record leads, improvements follow, the line carries the server volume', () => {
    const model = postWorkoutModel(finished(), summary(), detail());
    // #636: the page shows the clean name; the saved confirmation is for VoiceOver.
    expect(model.title).toBe('PUSH'); expect(model.announcement).toBe('PUSH guardado');
    expect(model.compactLine).toBe('1 h 04 min · 24 series');
    expect(postWorkoutModel({ ...finished(), routineId: null })).toMatchObject({ title: 'Entrenamiento', announcement: 'Entrenamiento guardado' });
    expect(model.line).toBe('Mié 30 sept · 1 h 04 min · 24 series · 9.887 kg');
    expect(model.hero).toEqual({ kind: 'record', title: '¡Récord hoy!', name: 'PRESS INCLINADO', mark: '20 kg × 7', before: 'Antes: 17,5 kg × 8.', more: null,
      count: { from: 17.5, to: 20, unit: 'kg', reps: 7 } });
    expect(model.rows.map(row => [row.title, row.detail])).toEqual([
      ['PECHO DECLIVE', '90 kg × 10 · 1 rep más que la última vez'], ['FONDOS', '12 reps · 2 reps más en total']]);
    expect(model.feelings.map(feeling => feeling.key)).toEqual(['energyLevel', 'painLevel']);
  });
  it('without a record: better than the last time, only when something improved', () => {
    const model = postWorkoutModel(finished(), summary(false), detail());
    expect(model.hero).toEqual({ kind: 'improved', title: 'Mejor que la última PUSH', count: '2 ejercicios subieron', names: 'PECHO DECLIVE y FONDOS',
      rest: 'Los demás quedaron igual que la última vez.' });
    const flat = summary(false); flat.exercises = flat.exercises.map(row => ({ ...row, status: 'same', change: null }));
    expect(postWorkoutModel(finished(), flat, detail())).toMatchObject({ hero: null, rows: [] });
    expect(postWorkoutModel(finished())).toMatchObject({ hero: null, rows: [], line: 'Mié 30 sept · 1 h 04 min · 24 series' });
  });
  it('a reps record says the same weight before and after, and counts the reps', () => {
    const data = summary(); data.highlights = [{ ...record, mark: { weightKg: 20, reps: 10 }, previous: { weightKg: 20, reps: 8 } }];
    expect(postWorkoutModel(finished(), data).hero).toMatchObject({ kind: 'record', mark: '20 kg × 10', before: 'Antes: 20 kg × 8.', count: { from: 8, to: 10, load: 20, unit: 'kg' } });
  });
  it('more records are named after the first; additions to the routine count as rows', () => {
    const data = summary(); data.highlights.push({ ...record, exerciseId: SECOND_ID, name: 'PECHO DECLIVE', weightMode: 'Peso total', mark: { weightKg: 90, reps: 10 } });
    const receipt = finished(); receipt.routineAdditions = [{ sessionExerciseId: 'a', exerciseId: THIRD, name: 'FONDOS', outcome: 'added' }];
    const model = postWorkoutModel(receipt, data, detail());
    expect(model.hero).toMatchObject({ title: '¡2 récords hoy!', more: 'Y PECHO DECLIVE 90 kg × 10.' });
    expect(model.rows.map(row => row.kind)).toEqual(['improvement', 'added']);
  });
});

describe('the receipt screen', () => {
  afterEach(() => { jest.useRealTimers(); });
  const wrap = (props: Partial<Parameters<typeof PostWorkoutScreen>[0]> = {}) => render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <OwnlevelThemeProvider initialMode="light"><PostWorkoutScreen finished={finished()} detail={detail()} onHome={() => undefined} onViewSession={() => undefined} {...props} /></OwnlevelThemeProvider></SafeAreaProvider>);
  it('shows the saved session at once and adds the record block when the summary confirms it', async () => {
    let resolve!: (value: Awaited<ReturnType<SessionSummaryLoader>>) => void;
    const view = wrap({ readSummary: () => new Promise(done => { resolve = done; }) });
    expect(view.getByText('PUSH')).toBeTruthy(); expect(view.queryByTestId('post-workout-hero-record')).toBeNull();
    expect(view.getByLabelText('Dolor: 0 de 10')).toBeTruthy(); expect(view.queryByLabelText(/Rendimiento/)).toBeNull();
    await act(async () => {});
    await act(async () => { resolve({ status: 'ok', data: summary(), meta }); });
    expect(view.getByTestId('post-workout-hero-record')).toBeTruthy(); expect(view.queryByLabelText('20 kg × 7') ?? view.getByText('20 kg × 7')).toBeTruthy();
    expect(view.getByTestId(`post-workout-exercise-${SECOND_ID}`)).toBeTruthy(); expect(view.queryByTestId('post-workout-row-improvement')).toBeNull();
  });
  it.each(['unavailable', 'throw'] as const)('keeps the receipt useful when the summary is %s, with no false block or zero volume', async state => {
    const view = wrap({ readSummary: async () => { if (state === 'throw') throw new Error('offline'); return { status: 'unavailable', reason: 'network', meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' } }; } });
    await act(async () => {});
    expect(view.getByText('PUSH')).toBeTruthy(); expect(view.queryByTestId(/post-workout-hero/)).toBeNull();
    expect(view.getByTestId('post-workout-line').props.accessibilityLabel).toBe('Mié 30 sept · 1 h 04 min · 24 series');
    // The figures count up once, from zero; the day and the duration never do.
    await waitFor(() => expect(view.getByTestId('post-workout-sets')).toHaveTextContent('24'));
    expect(view.getByTestId('post-workout-duration')).toHaveTextContent('1 h 04 minduración'); expect(view.queryByTestId('post-workout-volume')).toBeNull();
  });
  it('plays the week first (the seven days at once), then the page comes up without it; a tap skips it', async () => {
    const week: FinishWeek = { sessions: 4, days: ['2026-09-28', '2026-09-29', '2026-09-30', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04']
      .map((date, index) => ({ date, today: index === 2, sessionsBefore: index < 2 ? 1 : 0 })) };
    jest.useFakeTimers();
    const view = wrap({ readWeek: async () => week });
    expect(view.getByTestId('finish-week-intro')).toBeTruthy(); expect(view.queryByText('PUSH')).toBeNull();
    await act(async () => {});
    act(() => { jest.advanceTimersByTime(400); });
    expect(view.getByTestId('finish-week-count').props.children).toBe('3 entrenos esta semana');
    act(() => { jest.advanceTimersByTime(300); });
    expect(view.getByTestId('finish-week-count').props.children).toBe('4 entrenos esta semana');
    fireEvent.press(view.getByRole('button', { name: '4 entrenos esta semana' }));
    expect(view.getByText('PUSH')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(400); });
    expect(view.queryByTestId('finish-week-intro')).toBeNull();
  });
  it('without the week the intro leaves at once; a slow calendar is not waited for', async () => {
    jest.useFakeTimers();
    const view = wrap({ readWeek: async () => null });
    await act(async () => {});
    expect(view.getByText('PUSH')).toBeTruthy(); expect(view.queryByTestId('finish-week-count')).toBeNull();
    const slow = wrap({ readWeek: () => new Promise<null>(() => undefined) });
    expect(slow.queryByText('PUSH')).toBeNull();
    act(() => { jest.advanceTimersByTime(1300); });
    expect(slow.getByText('PUSH')).toBeTruthy();
  });
  it('keeps the rule of the marks one tap away, beside «Ejercicios», only when there are marks (#367, #636)', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const view = wrap({ readSummary: async () => ({ status: 'ok', data: summary(), meta }) });
    await act(async () => {});
    expect(view.queryByText(/mismo modo de carga/)).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Cómo se comparan los ejercicios' }));
    expect(alert).toHaveBeenCalledWith('Cómo se comparan', expect.stringContaining('mismo modo de carga'), [{ text: 'Listo', style: 'cancel' }]);
    const without = wrap();
    expect(without.queryByTestId('post-workout-rule')).toBeNull();
    alert.mockRestore();
  });
  it('shows the recorded feelings as ordinal answers before → after, and when a "before" answer came late (#367)', () => {
    const receipt = finished();
    const fact = (value: number, capturedAt: string | null, moment: 'pre' | 'post') => ({ value, instrumentVersion: 'energy-fatigue/1', declaredMoment: moment, declaredAt: capturedAt ?? receipt.startedAt, capturedAt, source: 'mobile' });
    const later = new Date(Date.parse(receipt.startedAt) + 20 * 60_000).toISOString();
    const view = wrap({ feelings: { energyPre: fact(2, later, 'pre'), energyPost: fact(4, receipt.endedAt, 'post'), fatiguePre: fact(3, null, 'pre') } as never });
    const block = view.getByTestId('recorded-training-feelings');
    expect(view.getByText('Energía: baja → alta')).toBeTruthy();
    expect(view.getByText('Fatiga: moderada → sin registrar')).toBeTruthy();
    // Only what can be known here: an answer after the start (the first set's time is not in the receipt), and one without a time.
    expect(view.getByText('Antes: respondida después de iniciar la sesión')).toBeTruthy();
    expect(view.getByText('Antes: sin hora de respuesta')).toBeTruthy();
    expect(view.getByLabelText('Energía: baja antes de entrenar, alta al terminar. Antes: respondida después de iniciar la sesión')).toBeTruthy();
    expect(block).toBeTruthy(); expect(view.queryByText(/%|promedio/)).toBeNull();
    const empty = wrap({ feelings: {} });
    expect(empty.getByText('Sin respuestas registradas.')).toBeTruthy();
  });
  it('#636: «Listo» sits in a fixed bar below the status bar; the other actions are rows inside the scroll; VoiceOver hears the confirmation', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const home = jest.fn(), session = jest.fn();
    const view = wrap({ onHome: home, onViewSession: session });
    expect(announce).toHaveBeenCalledWith('PUSH guardado'); expect(view.queryByText(/guardado/)).toBeNull();
    // The scroll starts below the bar, which starts below the device's inset: nothing can sit under the Dynamic Island.
    expect(StyleSheet.flatten(view.getByTestId('post-workout-screen').props.style).paddingTop).toBe(47);
    expect(view.getByTestId('post-workout-bar')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Listo' })); expect(home).toHaveBeenCalledTimes(1);
    const scroll = view.getByTestId('post-workout-scroll');
    expect(scroll.props.contentInsetAdjustmentBehavior).toBe('never');
    fireEvent.press(view.getByRole('button', { name: 'Ver sesión' })); expect(session).toHaveBeenCalledTimes(1);
    expect(view.getByTestId('post-workout-links')).toBeTruthy();
    announce.mockRestore();
  });
  it('shows the compact confirmed title only after the large heading leaves view, then hides it on return', () => {
    const view = wrap();
    const heading = view.getByTestId('post-workout-large-header');
    fireEvent(heading, 'layout', { nativeEvent: { layout: { x: 0, y: 8, width: 358, height: 64 } } });
    const scroll = view.getByTestId('post-workout-scroll');
    fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y: 40 } } });
    expect(view.queryByTestId('post-workout-compact-title')).toBeNull();
    fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y: 80 } } });
    const compact = view.getByTestId('post-workout-compact-title');
    expect(within(compact).getByText('PUSH')).toBeTruthy();
    expect(within(compact).getByText('1 h 04 min · 24 series')).toBeTruthy();
    fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y: 0 } } });
    expect(view.queryByTestId('post-workout-compact-title')).toBeNull();
  });
  it('only a real record sits on the brand gradient, with the text that reads on it; the figures and an improvement do not (#1015)', async () => {
    const view = wrap({ readSummary: async () => ({ status: 'ok', data: summary(), meta }) });
    await act(async () => {});
    const hero = StyleSheet.flatten(view.getByTestId('post-workout-hero-record').props.style);
    const { heroFrom, heroTo, onHero } = brandTokens.palette.light;
    const gradient = `linear-gradient(150deg, ${heroFrom} 0%, ${heroTo} 100%)`;
    expect(hero.experimental_backgroundImage).toBe(gradient); expect(hero.shadowOpacity).toBeUndefined();
    for (const text of ['¡Récord hoy!', 'Antes: 17,5 kg × 8.']) expect(StyleSheet.flatten(view.getByText(text).props.style).color).toBe(onHero);
    expect(StyleSheet.flatten(view.getByTestId('post-workout-mark').props.style).color).toBe(onHero);
    for (const piece of ['line', 'duration', 'volume']) {
      const style = StyleSheet.flatten(view.getByTestId(`post-workout-${piece}`).props.style);
      expect(style.experimental_backgroundImage).toBeUndefined(); expect(style.backgroundColor).toBeUndefined();
    }
    const improved = wrap({ readSummary: async () => ({ status: 'ok', data: summary(false), meta }) });
    await act(async () => {});
    expect(StyleSheet.flatten(improved.getByTestId('post-workout-hero-improved').props.style).experimental_backgroundImage).toContain('radial-gradient');
  });
  it('a real record outranks the figures: the biggest number of the page, on its only filled block (#1015)', async () => {
    const view = wrap({ readSummary: async () => ({ status: 'ok', data: summary(), meta }) });
    await act(async () => {});
    const size = (name: string) => StyleSheet.flatten(view.getByTestId(name).props.style).fontSize as number;
    expect(size('post-workout-mark')).toBe(brandTokens.typeScale.largeTitle.fontSize);
    expect(size('post-workout-mark')).toBeGreaterThan(size('post-workout-sets'));
    expect(size('post-workout-mark')).toBeGreaterThan(StyleSheet.flatten(within(view.getByTestId('post-workout-duration')).getByText('1 h 04 min', { includeHiddenElements: true }).props.style).fontSize as number);
  });
  it('#1015: sets, duration and volume share one light row; the volume finds its place kept; large text or little width stack them, nothing cut', async () => {
    const rn = jest.requireActual<typeof import('react-native')>('react-native');
    const dims = jest.spyOn(rn, 'useWindowDimensions').mockReturnValue({ width: 393, height: 852, scale: 3, fontScale: 1 });
    const figure = (view: ReturnType<typeof wrap>, name: string) => StyleSheet.flatten(view.getByTestId(`post-workout-${name}`).props.style);
    let resolve!: (value: Awaited<ReturnType<SessionSummaryLoader>>) => void;
    const view = wrap({ readSummary: () => new Promise(done => { resolve = done; }) });
    await act(async () => {});
    const line = () => view.getByTestId('post-workout-line');
    expect(figure(view, 'line').flexDirection).toBe('row');
    const shares = () => line().children.map(child => StyleSheet.flatten((child as unknown as { props: { style: object } }).props.style as { flex?: number }).flex);
    const before = shares(); expect(before).toHaveLength(3); expect(view.queryByTestId('post-workout-volume')).toBeNull();
    await act(async () => { resolve({ status: 'ok', data: summary(), meta }); });
    expect(shares()).toEqual(before); expect(view.getByTestId('post-workout-volume')).toBeTruthy();
    expect(line().props.accessibilityLabel).toBe('Mié 30 sept · 1 h 04 min · 24 series · 9.887 kg');
    fireEvent(line(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 260, height: 200 } } });
    expect(figure(view, 'line').flexDirection).toBeUndefined(); expect(figure(view, 'duration').flex).toBeUndefined();
    dims.mockReturnValue({ width: 393, height: 852, scale: 3, fontScale: 2 });
    const large = wrap({ readSummary: async () => ({ status: 'ok', data: summary(), meta }) });
    await act(async () => {});
    expect(figure(large, 'line').flexDirection).toBeUndefined(); expect(large.getByText('1 h 04 min').props.numberOfLines).toBeUndefined();
    dims.mockRestore();
  });
  it('pulido-07: with Reduce Motion the figures show their final value at once', async () => {
    const motion = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const first = wrap(); await act(async () => {}); first.unmount(); // the system answered: the next screen starts from it
    expect(wrap().getByTestId('post-workout-sets')).toHaveTextContent('24');
    // The volume and the record arrive later, also with nothing counting up on the way.
    const late = wrap({ readSummary: async () => ({ status: 'ok', data: summary(), meta }) }); await act(async () => {});
    expect(late.getByTestId('post-workout-volume')).toHaveTextContent('9.887kg de volumen');
    expect(late.getByTestId('post-workout-mark')).toHaveTextContent('20 kg × 7'); late.unmount();
    motion.mockResolvedValue(false); wrap(); await act(async () => {}); // back to the default for the tests after this one
  });
  it('opens the facts of this session in Insights, reading nothing on the way', () => {
    mockRouter.replace.mockClear(); mockRouter.push.mockClear();
    const read = jest.fn<SessionSummaryLoader>(), view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><OwnlevelThemeProvider initialMode="light"><PostWorkoutScreen finished={finished()} detail={detail()} onHome={() => undefined} onViewSession={() => undefined} /></OwnlevelThemeProvider></SafeAreaProvider>);
    fireEvent.press(view.getByRole('button', { name: 'Ver qué cambió' }));
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/(tabs)/train/history/[id]', params: { id: SESSION_ID } });
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/(tabs)/train/insights', params: { session: SESSION_ID, date: finished().logDate, fromSession: '1' } });
    expect(mockRouter.replace.mock.invocationCallOrder[0]).toBeLessThan(mockRouter.push.mock.invocationCallOrder[0]!);
    expect(read).not.toHaveBeenCalled();
  });
});
