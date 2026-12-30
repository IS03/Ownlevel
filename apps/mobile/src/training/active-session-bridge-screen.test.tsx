import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { type ReactElement, useSyncExternalStore } from 'react';
import { AccessibilityInfo, ActionSheetIOS, Alert, AppState, DeviceEventEmitter, Keyboard, KeyboardAvoidingView, Modal, RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { State, GestureHandlerRootView } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { Stack } from 'expo-router';
import Animated, { withSpring, withTiming } from 'react-native-reanimated';
import TrainLayout from '../../app/(tabs)/train/_layout';
import type { MobileApiClient } from '@/api/client';
import type { SessionDetailDto } from '@/api/active-session';
import type { ExerciseConfigurationJournal } from '@/api/training-exercise-configuration';
import { AppIcon, GlassSurface, OwnlevelThemeProvider, lightColors, spacing } from '@/design-system';
import { ActiveSessionController, type ActiveSessionApi } from './active-session-controller';
import { SessionDraftRepository } from './active-session-storage';
import { PostWorkoutScreen } from './post-workout-screen';
import { SessionRestClock } from './session-rest-clock';
import { ActiveSessionView } from './active-session-screen';
import { EXERCISE_ID, NEXT_VERSION, SECOND_ID, SESSION_ID, testDetail, testExercise, testFinished } from './active-session-test-fixtures';
import { DRAG_DELAY, LIFT_SCALE, PRESS_SCALE } from './session-native-interactions';
import { exercisePayload } from './active-session-model';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadSteps, loadStepsKey } from './load-step-storage';
import { setNumberScale } from './active-session-exercise-card';
import { TrainingFeelingsJournal } from '@/api/training-feelings';
import type { FeelingsInput, FeelingsPort } from '../../../../src/lib/mobile-api/training-feelings-journal';
import type { FeelingsResponse } from '../../../../src/lib/mobile-api/training-feelings-contract';

const mockReplace = jest.fn();
const mockNavigate = jest.fn();
let mockHeaderOptions: { headerRight?: () => ReactElement; headerLeft?: () => ReactElement; headerShown?: boolean } = {};
const mockHeaderListeners = new Set<() => void>();
const mockSubscribeHeader = (listener: () => void) => { mockHeaderListeners.add(listener); return () => { mockHeaderListeners.delete(listener); }; };
const mockGetHeader = () => mockHeaderOptions;
const mockSetOptions = jest.fn((options: typeof mockHeaderOptions) => { mockHeaderOptions = options; mockHeaderListeners.forEach(listener => listener()); });
const mockRouter = { replace: mockReplace, navigate: mockNavigate };
const mockNavigation = { dispatch: jest.fn(), setOptions: mockSetOptions };
const mockCatalog = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockSelection = jest.fn();
const mockSuccess = jest.fn();
const mockWarning = jest.fn();
const mockTrigger = jest.fn();
// Native/UI-thread animation is exercised in Simulator; this bridge advances only after a confirmed receipt.
jest.mock('./finish-save-animation', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return { FinishSaveAnimation: ({ confirmed, onReady }: { confirmed: boolean; onReady: () => void }) => {
    React.useEffect(() => { if (confirmed) { mockTrigger('workoutComplete'); onReady(); } }, [confirmed, onReady]);
    return null;
  } };
});
jest.mock('@/platform/haptics', () => ({ haptics: { selection: () => mockSelection(), success: () => mockSuccess(), warning: () => mockWarning() },
  triggerHaptic: (event: string) => mockTrigger(event) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: 'owner' } } }) }));
jest.mock('expo-router', () => {
  const Container = ({ children }: { children?: React.ReactNode }) => children ?? null;
  return { useLocalSearchParams: () => ({}), useRouter: () => mockRouter, useNavigation: () => mockNavigation, useFocusEffect: () => undefined,
    Stack: Object.assign(Container, { Screen: () => null, Toolbar: Object.assign(Container, { Menu: Container, MenuAction: () => null }) }) };
});
jest.mock('expo-router/build/react-navigation/core/usePreventRemove', () => ({ usePreventRemove: () => undefined }));
jest.mock('./load-step-menu', () => jest.requireActual('./load-step-menu.tsx'));
jest.mock('./routine-exercise-picker-body', () => jest.requireActual('./routine-exercise-picker-body.tsx'));
jest.mock('./session-next-options', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Platform } = jest.requireActual<typeof import('react-native')>('react-native');
  const { SessionNextOptions: Controls } = jest.requireActual<typeof import('./session-next-options')>('./session-next-options.tsx');
  // The iOS trigger sends a request; UIKit reports presentation back through onOpen/onClose.
  // Keep inspectable fallback controls, but model that native acknowledgement instead of ignoring toggleRequest.
  return { SessionNextOptions: (props: import('./session-next-options.types').SessionNextOptionsProps) => {
    const request = props.toggleRequest ?? 0, previous = React.useRef(request);
    const { open, onOpen, onClose } = props;
    React.useEffect(() => {
      if (previous.current === request) return;
      previous.current = request;
      if (Platform.OS === 'ios') { if (open) onClose(); else onOpen?.(); }
    }, [request, open, onOpen, onClose]);
    return <Controls {...props} />;
  } };
});
jest.mock('./active-session-native-storage', () => ({ activeSessionStorage: {} }));
jest.mock('@/api', () => ({ fetchMobileTrainingExercises: (...args: unknown[]) => mockCatalog(...args),
  useApiResource: jest.requireActual<typeof import('@/api/resource')>('@/api/resource').useApiResource }));
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
// fireGestureHandler emits BEGAN and ACTIVE in the same tick, which the handle
// treats as an early (movement) activation, i.e. a scroll. Model the real hold.
function afterHold<T>(run: () => T): T {
  const pressed = Date.now(), spy = jest.spyOn(Date, 'now').mockReturnValueOnce(pressed).mockReturnValue(pressed + DRAG_DELAY);
  try { return run(); } finally { spy.mockRestore(); }
}
function fixture(detail: SessionDetailDto = testDetail(), feelingsPort?: FeelingsPort, configurations?: ExerciseConfigurationJournal) {
  const store = new Map<string, string>();
  const api: ActiveSessionApi = {
    detail: jest.fn<ActiveSessionApi['detail']>().mockImplementation(async () => ({ status: 'ok', data: detail, meta })),
    sync: jest.fn<ActiveSessionApi['sync']>().mockResolvedValue({ status: 'ok', data: { status: 'active', updatedAt: NEXT_VERSION, payload: detail.exercises[0].payload }, meta }),
    save: jest.fn<ActiveSessionApi['save']>().mockResolvedValue({ status: 'ok', data: { sessionExerciseId: EXERCISE_ID, updatedAt: NEXT_VERSION }, meta }),
    add: jest.fn<ActiveSessionApi['add']>(),
    remove: jest.fn<ActiveSessionApi['remove']>().mockImplementation(async id => {
      detail = { ...detail, exercises: detail.exercises.filter(row => row.id !== id) };
      return { status: 'ok', data: { status: 'removed', sessionId: SESSION_ID, sessionExerciseId: id }, meta };
    }),
    cancel: jest.fn<ActiveSessionApi['cancel']>().mockResolvedValue({ status: 'ok', data: { status: 'cancelled', sessionId: SESSION_ID }, meta }),
    reorder: jest.fn<ActiveSessionApi['reorder']>().mockImplementation(async input => ({ status: 'ok', data: {
      status: 'reordered', sessionId: SESSION_ID, sessionUpdatedAt: NEXT_VERSION, orderedSessionExerciseIds: input.orderedSessionExerciseIds }, meta })),
    finish: jest.fn<ActiveSessionApi['finish']>().mockImplementation(async input => ({ status: 'ok', data: testFinished(input.metadata), meta })),
  };
  const repository = new SessionDraftRepository({ getItem: async key => store.get(key) ?? null, setItem: async (key, value) => { store.set(key, value); },
    removeItem: async key => { store.delete(key); }, getAllKeys: async () => [...store.keys()] }, 'owner', SESSION_ID);
  let keys = 0;
  const journal = feelingsPort ? new TrainingFeelingsJournal({ getItem: async key => store.get(key) ?? null, setItem: async (key, value) => { store.set(key, value); } },
    feelingsPort, 'owner', SESSION_ID, 'mobile', () => `feelings:${++keys}`) : null;
  const controller = journal ? new ActiveSessionController(api, repository, () => `session:${++keys}`, Date.now, journal) : new ActiveSessionController(api, repository);
  const client = {} as MobileApiClient;
  function Screen() {
    const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
    const header = useSyncExternalStore(mockSubscribeHeader, mockGetHeader, mockGetHeader);
    return <GestureHandlerRootView><SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 83 } }}>
      <OwnlevelThemeProvider initialMode="light"><View>{header.headerLeft?.()}{header.headerRight?.()}</View><ActiveSessionView controller={controller} state={state} client={client} configurations={configurations} /></OwnlevelThemeProvider>
    </SafeAreaProvider></GestureHandlerRootView>;
  }
  return { controller, api, repository, Screen };
}
// The session opens with every exercise collapsed; most cases work on PRESS's
// rows, so open it like the user does and start haptic counts after that tap.
function renderWithPressOpen(screen: ReactElement) {
  const view = render(screen);
  fireEvent(view.getByLabelText('Expandir PRESS'), 'accessibilityTap'); mockSelection.mockClear();
  return view;
}
describe('native active session screen', () => {
  beforeEach(() => {
    mockHeaderOptions = {}; mockSetOptions.mockClear();
    mockReplace.mockReset(); mockSelection.mockReset(); mockSuccess.mockReset(); mockWarning.mockReset(); mockTrigger.mockReset();
    jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => undefined);
  }); afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
  it('keeps visible series editable and back navigation available while revalidating after background', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />); await act(async () => {});
    let resolve!: (value: Awaited<ReturnType<ActiveSessionApi['detail']>>) => void;
    jest.mocked(api.detail).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    let resumed!: Promise<void>;
    act(() => { controller.suspend(); resumed = controller.resume(); });
    expect(view.getByTestId('session-background-sync')).toBeTruthy();
    expect(view.getByLabelText('Peso serie 1 de PRESS').props.editable).toBe(true);
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '52,5');
    expect(view.getByLabelText('Peso serie 1 de PRESS').props.value).toBe('52,5');
    expect(view.getByRole('button', { name: 'Volver a Entrenar' })).toBeEnabled();
    expect(view.getByRole('button', { name: 'Finalizar entrenamiento' })).toBeDisabled();
    expect(view.getByRole('button', { name: '+ Agregar' })).toBeDisabled();
    expect(controller.beginExerciseDrag()).toBe(false); expect(controller.beginSetDrag(EXERCISE_ID)).toBe(false);
    fireEvent(view.getByLabelText('Contraer PRESS'), 'accessibilityAction', { nativeEvent: { actionName: 'remove' } });
    expect(api.remove).not.toHaveBeenCalled();
    await act(async () => { resolve({ status: 'ok', data: testDetail(), meta }); await resumed; });
    expect(view.getByLabelText('Peso serie 1 de PRESS').props.value).toBe('52,5'); controller.dispose();
  });
  it('puts «Listo» over the numeric keyboard of a set, one for kg and one for reps: iOS ties it to a single input (#814)', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    const { controller, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />); await act(async () => {});
    const kg = view.getByLabelText('Peso serie 1 de PRESS'), reps = view.getByLabelText('Reps serie 1 de PRESS');
    expect(kg.props.inputAccessoryViewID).toBeTruthy();
    expect(reps.props.inputAccessoryViewID).toBeTruthy(); expect(reps.props.inputAccessoryViewID).not.toBe(kg.props.inputAccessoryViewID);
    fireEvent.changeText(kg, '52,5');
    const before = dismiss.mock.calls.length;
    fireEvent.press(view.getAllByRole('button', { name: 'Cerrar teclado' })[0]);
    expect(dismiss.mock.calls.length).toBe(before + 1);
    expect(view.getByLabelText('Peso serie 1 de PRESS').props.value).toBe('52,5'); controller.dispose();
  });
  it('−/+ over the keyboard step their field by its unit, keep typing and never complete the set (#814, 13)', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />); await act(async () => {});
    const kg = () => view.getByLabelText('Peso serie 1 de PRESS'), reps = () => view.getByLabelText('Reps serie 1 de PRESS');
    const plus = view.getByRole('button', { name: 'Sumar 2,5 kg a peso de serie 1' });
    expect(StyleSheet.flatten(plus.props.style)).toMatchObject({ minHeight: 44, minWidth: 44 });
    fireEvent.press(plus); expect(kg().props.value).toBe('42,5');
    fireEvent.changeText(kg(), '51'); fireEvent.press(view.getByRole('button', { name: 'Restar 2,5 kg a peso de serie 1' })); expect(kg().props.value).toBe('48,5');
    expect(reps().props.value).toBe('8');
    fireEvent.press(view.getByRole('button', { name: 'Sumar 1 rep a reps de serie 1' })); expect(reps().props.value).toBe('9');
    fireEvent.changeText(reps(), '');
    expect(view.getByRole('button', { name: 'Restar 1 rep a reps de serie 1' })).toBeDisabled();
    fireEvent.press(view.getByRole('button', { name: 'Sumar 1 rep a reps de serie 1' })); expect(reps().props.value).toBe('1');
    expect(mockTrigger.mock.calls).toEqual(Array.from({ length: 4 }, () => ['stepperChange']));
    expect(controller.getExercise(EXERCISE_ID)!.draft.sets[0].isCompleted).toBe(false); expect(api.save).not.toHaveBeenCalled();
    await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(jest.mocked(api.save).mock.calls.at(-1)?.[2].sets[0]).toMatchObject({ actualWeightKg: 48.5, actualReps: 1, isCompleted: false });
    controller.dispose();
  });
  it('−/+ move the load by the step of that exercise, chosen in the session and kept off the routine and the server', async () => {
    loadSteps.forget();
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />); await act(async () => {});
    const before = JSON.stringify(controller.getExercise(EXERCISE_ID)!.draft), kg = () => view.getByLabelText('Peso serie 1 de PRESS').props.value;
    fireEvent.press(view.getByRole('button', { name: 'Paso de carga de PRESS: 2,5 kg' })); fireEvent.press(view.getByText('1,25 kg'));
    await act(async () => { await controller.flush(EXERCISE_ID); });
    // Choosing it moves nothing: no value, no draft, no request.
    expect(kg()).toBe('40'); expect(JSON.stringify(controller.getExercise(EXERCISE_ID)!.draft)).toBe(before);
    expect(controller.getExercise(EXERCISE_ID)!.dirty).toBe(false); expect(api.save).not.toHaveBeenCalled(); expect(api.sync).not.toHaveBeenCalled();
    fireEvent.press(view.getByRole('button', { name: 'Sumar 1,25 kg a peso de serie 1' })); expect(kg()).toBe('41,25');
    fireEvent.press(view.getByRole('button', { name: 'Restar 1,25 kg a peso de serie 1' })); expect(kg()).toBe('40');
    expect(view.getByRole('button', { name: 'Sumar 1 rep a reps de serie 1' })).toBeTruthy();
    // The other exercise keeps the factory step.
    fireEvent(view.getByLabelText('Expandir ROW'), 'accessibilityTap');
    expect(view.getByRole('button', { name: 'Sumar 2,5 kg a peso de serie 1' })).toBeTruthy();
    controller.dispose(); loadSteps.forget(); await AsyncStorage.clear();
  });
  it.each([['Tiempo (segundos)', 'Sumar 5 s a segundos de serie 1'], ['Peso corporal', 'Sumar 2,5 kg a peso de serie 1'], ['Lingotes (no kg)', 'Sumar 2,5 placas a placas de serie 1']])('with «%s» a step chosen in kilos no longer applies', async (weightModeSnapshot, plus) => {
    loadSteps.forget(); await AsyncStorage.setItem(loadStepsKey('owner'), JSON.stringify({ [EXERCISE_ID]: { step: 1, unit: 'kg' } }));
    const detail = testDetail(); detail.exercises[0] = { ...detail.exercises[0], weightModeSnapshot };
    const { controller, Screen } = fixture(detail); await controller.refresh(); const view = renderWithPressOpen(<Screen />); await act(async () => {});
    expect(view.getByRole('button', { name: plus })).toBeTruthy();
    expect(Boolean(view.queryByTestId('load-step-menu'))).toBe(weightModeSnapshot === 'Lingotes (no kg)');
    controller.dispose(); loadSteps.forget(); await AsyncStorage.clear();
  });
  describe('#931 · the record of the session', () => {
    /** The variant journal as the card reads it: `undefined` is «not read yet», null «sin registrar». */
    function variants(initial: { kind: string; label: string | null } | null | undefined) {
      let value = initial, snapshot = { ready: true, busy: false, error: null, server: null, pending: null };
      const listeners = new Set<() => void>();
      const journal = { subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, getSnapshot: () => snapshot,
        view: () => ({ item: value === undefined ? null : { previous: null }, value: value ?? null, state: 'saved' }), mixed: () => false, refresh: async () => undefined };
      return { journal: journal as unknown as ExerciseConfigurationJournal, set: (next: typeof initial) => { value = next; snapshot = { ...snapshot }; listeners.forEach(listener => listener()); } };
    }
    const marks = (sets: { load: number; reps: number }[]) => ({ status: 'ok' as const, data: { [EXERCISE_ID]: [{ weightMode: 'Peso total', implement: 'Barra', configuration: null, sets }], [SECOND_ID]: [] } });
    function withMarks() {
      const detail = testDetail(); detail.exercises[0].payload.sets.push({ ...detail.exercises[0].payload.sets[0], setNumber: 2, actualWeightKg: 42.5 });
      detail.recordReference = marks([{ load: 37.5, reps: 8 }]);
      return detail;
    }
    const trophies = (view: ReturnType<typeof render>) => view.queryAllByTestId(/^set-record-set-/, { includeHiddenElements: true });
    const tap = async (view: ReturnType<typeof render>, name: string | RegExp) => { fireEvent(view.getByRole('checkbox', { name }), 'accessibilityTap'); await act(async () => {}); };

    it('appears with the set that leads, moves, says «Antes» only when tapped and leaves without a word', async () => {
      const variant = variants(null), { controller, Screen } = fixture(withMarks(), undefined, variant.journal); await controller.refresh();
      const view = renderWithPressOpen(<Screen />); await act(async () => {});
      const [first, second] = controller.getExercise(EXERCISE_ID)!.draft.sets.map(set => `set-record-${set.localId}`);
      expect(trophies(view)).toHaveLength(0);
      await tap(view, 'Serie 1 completada');
      expect(trophies(view).map(item => item.props.testID)).toEqual([first]);
      expect(view.getByRole('checkbox', { name: 'Serie 1, completada, récord por ahora. Antes, 37,5 kilos por 8.' })).toBeTruthy();
      expect(view.queryByText('Antes: 37,5 kg × 8', { includeHiddenElements: true })).toBeNull();
      expect(StyleSheet.flatten(trophies(view)[0].props.style)).toMatchObject({ minHeight: 44, width: 44 });
      fireEvent.press(trophies(view)[0]);
      expect(view.getByText('Antes: 37,5 kg × 8', { includeHiddenElements: true })).toBeTruthy();
      await tap(view, 'Serie 2 completada'); // Heavier: one trophy, on that set, and nothing opens by itself.
      expect(trophies(view).map(item => item.props.testID)).toEqual([second]);
      expect(view.queryByText('Antes: 37,5 kg × 8', { includeHiddenElements: true })).toBeNull();
      fireEvent.changeText(view.getByLabelText('Peso serie 2 de PRESS'), '37,5'); // Corrected: the first one leads again.
      expect(trophies(view).map(item => item.props.testID)).toEqual([first]);
      await tap(view, /^Serie 1, completada/); // Undone.
      expect(trophies(view)).toHaveLength(0);
      // Only the haptic of completing, once per confirmed set; no record one and no message.
      expect(mockTrigger.mock.calls.every(([event]) => event === 'setComplete')).toBe(true); expect(mockSuccess).not.toHaveBeenCalled();
      controller.dispose();
    });
    it('follows the kind of set, the variant, a removed set and what the server brings', async () => {
      const variant = variants(undefined), detail = withMarks(), { controller, api, Screen } = fixture(detail, undefined, variant.journal); await controller.refresh();
      const view = renderWithPressOpen(<Screen />); await act(async () => {});
      await tap(view, 'Serie 1 completada');
      expect(trophies(view)).toHaveLength(0); // The variant was not read yet: that is not «sin registrar».
      act(() => variant.set(null)); expect(trophies(view)).toHaveLength(1);
      act(() => variant.set({ kind: 'recorded', label: 'Agarre cerrado' })); expect(trophies(view)).toHaveLength(0);
      act(() => variant.set(null)); expect(trophies(view)).toHaveLength(1);
      const change = (operation: (sets: ReturnType<typeof current>) => ReturnType<typeof current>) => act(() => { controller.change(EXERCISE_ID, draft => ({ ...draft, sets: operation(draft.sets) }), true); });
      const current = () => controller.getExercise(EXERCISE_ID)!.draft.sets;
      change(sets => sets.map((set, index) => index ? set : { ...set, setKind: 'warmup' as const })); expect(trophies(view)).toHaveLength(0);
      change(sets => sets.map((set, index) => index ? set : { ...set, setKind: 'work' as const })); expect(trophies(view)).toHaveLength(1);
      change(sets => sets.slice(1)); expect(trophies(view)).toHaveLength(0);
      await act(async () => { await controller.flush(EXERCISE_ID); });
      // A refresh brings the saved session: with a done set over the marks, the trophy is back.
      const saved = structuredClone(detail); saved.exercises[0].payload.isCompleted = true; saved.exercises[0].payload.sets[1].isCompleted = true; saved.exercises[0].updatedAt = '2026-09-30T12:09:00.000000+00:00';
      jest.mocked(api.detail).mockResolvedValue({ status: 'ok', data: saved, meta });
      await act(async () => { await controller.refresh(); }); expect(trophies(view)).toHaveLength(1);
      controller.dispose();
    });
    it('works without network once open, and a refresh that could not read the marks keeps them', async () => {
      const detail = withMarks(), { controller, api, Screen } = fixture(detail, undefined, variants(null).journal); await controller.refresh();
      const view = renderWithPressOpen(<Screen />); await act(async () => {});
      const offline = { status: 'network_unavailable', message: 'Sin conexión', meta } as unknown as Awaited<ReturnType<ActiveSessionApi['detail']>>;
      jest.mocked(api.detail).mockResolvedValueOnce(offline); jest.mocked(api.save).mockResolvedValue(offline as never);
      await act(async () => { await controller.refresh(); });
      await tap(view, 'Serie 1 completada'); expect(trophies(view)).toHaveLength(1);
      jest.mocked(api.detail).mockResolvedValueOnce({ status: 'ok', data: { ...detail, recordReference: { status: 'unavailable' } }, meta });
      await act(async () => { await controller.refresh(); });
      expect(controller.getSnapshot().detail!.recordReference).toEqual(detail.recordReference);
      controller.dispose();
    });
    it.each(['missing', 'unavailable', 'no history', 'folded'])('shows nothing with the reference %s', async state => {
      const detail = withMarks();
      if (state === 'missing') delete detail.recordReference; else if (state === 'unavailable') detail.recordReference = { status: 'unavailable' };
      else if (state === 'no history') detail.recordReference = { status: 'ok', data: { [EXERCISE_ID]: [] } };
      const { controller, Screen } = fixture(detail, undefined, variants(null).journal); await controller.refresh();
      const view = renderWithPressOpen(<Screen />); await act(async () => {});
      await tap(view, 'Serie 1 completada');
      if (state === 'folded') { expect(trophies(view)).toHaveLength(1); fireEvent(view.getByLabelText('Contraer PRESS'), 'accessibilityTap'); }
      expect(trophies(view)).toHaveLength(0);
      controller.dispose();
    });
  });
  it.each([false, true])('a tapped set responds immediately, once, while its save is pending (reduced motion: %s) (#990)', async reduced => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
    const detail = testDetail(); detail.exercises[0].payload.sets.push({ ...detail.exercises[0].payload.sets[0], setNumber: 2 });
    const { controller, api, Screen } = fixture(detail); await controller.refresh(); controller.setAutomaticRest(true);
    const view = renderWithPressOpen(<Screen />); await act(async () => {});
    let confirm!: () => void;
    jest.mocked(api.save).mockReturnValueOnce(new Promise(resolve => { confirm = () => resolve({ status: 'ok', data: { sessionExerciseId: EXERCISE_ID, updatedAt: NEXT_VERSION }, meta }); }));
    fireEvent(view.getByRole('checkbox', { name: 'Serie 1 completada' }), 'accessibilityTap'); await act(async () => {});
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(view.getByTestId('set-check-done')).toBeTruthy(); expect(controller.getTimer()?.exerciseId).toBe(EXERCISE_ID);
    expect(mockTrigger.mock.calls).toEqual([['setComplete']]);
    expect(view.getByTestId('set-check-done').props.entering).toBeDefined();
    await act(async () => { confirm(); await controller.flush(EXERCISE_ID); });
    expect(mockTrigger.mock.calls).toEqual([['setComplete']]);
    // Later saves and undoing it stay silent.
    fireEvent.changeText(view.getByLabelText('Reps serie 2 de PRESS'), '7'); await act(async () => { await controller.flush(EXERCISE_ID); });
    fireEvent(view.getByRole('checkbox', { name: 'Serie 1 completada' }), 'accessibilityTap'); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(mockTrigger).toHaveBeenCalledTimes(1);
    expect(view.getAllByTestId('set-check-open').some(node => node.props.entering)).toBe(true);
    controller.dispose();
  });
  it('a set whose save is not confirmed still responds to the local tap (#990)', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />); await act(async () => {});
    const failure = { status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } } as const;
    jest.mocked(api.save).mockResolvedValue(failure); jest.mocked(api.sync).mockResolvedValue(failure);
    fireEvent(view.getByRole('checkbox', { name: 'Serie 1 completada' }), 'accessibilityTap'); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(controller.getExercise(EXERCISE_ID)?.phase).toBe('unconfirmed');
    expect(view.getByTestId('set-check-done')).toBeTruthy(); expect(mockTrigger.mock.calls).toEqual([['setComplete']]);
    controller.dispose();
  });
  it('does not animate or vibrate a completed set restored from the session', async () => {
    const detail = testDetail(); detail.exercises[0].payload.sets[0].isCompleted = true;
    const { controller, Screen } = fixture(detail); await controller.refresh();
    const view = renderWithPressOpen(<Screen />); await act(async () => {});
    expect(view.getByTestId('set-check-done').props.entering).toBeUndefined();
    expect(mockTrigger).not.toHaveBeenCalled(); controller.dispose();
  });
  it('saves a note entered during revalidation after reconciliation, without a false save error', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />); await act(async () => {});
    let resolve!: (value: Awaited<ReturnType<ActiveSessionApi['detail']>>) => void;
    jest.mocked(api.detail).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    let resumed!: Promise<void>;
    act(() => { controller.suspend(); resumed = controller.resume(); });
    act(() => fireGestureHandler(getByGestureTestId(`swipe-exercise-header-${EXERCISE_ID}`), [
      { state: State.BEGAN }, { state: State.ACTIVE, translationX: 0 }, { state: State.ACTIVE, translationX: -180 }, { state: State.END, translationX: -180 },
    ]));
    fireEvent.press(view.getByLabelText('Agregar nota · PRESS')); fireEvent(view.UNSAFE_getAllByType(Modal).find(node => node.props.visible)!, 'show');
    fireEvent.changeText(view.getByLabelText('Nota de PRESS'), 'durante la comprobación');
    await act(async () => { fireEvent.press(view.getByLabelText('Guardar nota')); for (let i = 0; i < 30; i++) await Promise.resolve(); });
    expect(api.save).not.toHaveBeenCalled(); expect(view.getByLabelText('Nota de PRESS')).toBeTruthy();
    await act(async () => { resolve({ status: 'ok', data: testDetail(), meta }); await resumed; await controller.flush(EXERCISE_ID); for (let i = 0; i < 30; i++) await Promise.resolve(); });
    expect(api.save).toHaveBeenCalledTimes(1); expect(view.queryByText(/No pudimos confirmar el guardado/)).toBeNull();
    expect(view.queryByLabelText('Nota de PRESS')).toBeNull(); expect(controller.getExercise(EXERCISE_ID)).toMatchObject({ phase: 'saved', dirty: false });
    controller.dispose();
  });
  it('shows loading and real unavailable/not-found states rather than a false inactive session', async () => {
    const { controller, api, Screen } = fixture(); const view = render(<Screen />);
    expect(view.getByTestId('active-session-loading')).toBeTruthy(); expect(view.getByLabelText('Volver a Entrenar')).toBeTruthy();
    (api.detail as jest.MockedFunction<ActiveSessionApi['detail']>).mockResolvedValue({ status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } });
    await act(async () => { await controller.refresh(); }); expect(view.getByText('No pudimos cargar la sesión')).toBeTruthy();
    (api.detail as jest.MockedFunction<ActiveSessionApi['detail']>).mockResolvedValue({ status: 'not_found', message: 'absent', meta: { ...meta, outcome: 'not_found' } });
    await act(async () => { await controller.refresh(); }); expect(view.getByText('Sesión no disponible')).toBeTruthy();
    controller.dispose();
  });
  it('opens with every exercise collapsed, including partially completed ones', async () => {
    const detail = testDetail(); detail.exercises[0].payload.sets[0].isCompleted = true;
    detail.exercises[0].payload.sets.push({ ...detail.exercises[0].payload.sets[0], setNumber: 2, isCompleted: false });
    const { controller, Screen } = fixture(detail); await controller.refresh(); const view = render(<Screen />);
    expect(view.getByLabelText('Expandir PRESS')).toBeTruthy(); expect(view.getByLabelText('Expandir ROW')).toBeTruthy();
    expect(view.queryByLabelText('Peso serie 1 de PRESS')).toBeNull(); expect(mockSelection).not.toHaveBeenCalled();
    controller.dispose();
  });
  it('keeps other exercise rows mounted while repeatedly expanding a neighbor (#991)', async () => {
    const { controller, Screen } = fixture(); await controller.refresh();
    const view = render(<Screen />); await act(async () => {});
    const other = view.getByTestId(`session-exercise-${SECOND_ID}`);
    for (let n = 0; n < 3; n++) {
      fireEvent(view.getByLabelText('Expandir PRESS'), 'accessibilityTap');
      expect(view.getByTestId(`session-exercise-${SECOND_ID}`)).toBe(other);
      fireEvent(view.getByLabelText('Contraer PRESS'), 'accessibilityTap');
      expect(view.getByTestId(`session-exercise-${SECOND_ID}`)).toBe(other);
    }
    controller.dispose();
  });
  it('tells a finished exercise from a pending one, draws a pending set as a field and a done one as numbers, without a RIR control', async () => {
    const { controller, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    await waitFor(() => expect(view.getByLabelText('Peso serie 1 de PRESS')).toBeTruthy());
    expect(view.getByTestId(`exercise-progress-${EXERCISE_ID}`)).toBeTruthy();
    expect(view.queryByTestId(`exercise-progress-done-${EXERCISE_ID}`)).toBeNull();
    expect(StyleSheet.flatten(view.getByTestId(`exercise-progress-${EXERCISE_ID}`).props.style).backgroundColor).toBeUndefined();
    const input = StyleSheet.flatten(view.getByLabelText('Peso serie 1 de PRESS').props.style);
    // A pending set is a field to fill in; a finished one is only its numbers.
    expect(input.backgroundColor).toBe(lightColors.field); expect(input.borderWidth).toBe(1);
    expect(view.queryByLabelText(/RIR objetivo/)).toBeNull();
    expect(view.getByTestId('set-check-open')).toBeTruthy();
    fireEvent(view.getByRole('checkbox', { name: 'Serie 1 completada' }), 'accessibilityTap');
    await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(view.getByTestId('set-check-done')).toBeTruthy();
    expect(StyleSheet.flatten(view.getByLabelText('Peso serie 1 de PRESS').props.style).backgroundColor).toBe('transparent');
    expect(view.getByTestId(`exercise-progress-done-${EXERCISE_ID}`)).toBeTruthy();
    controller.dispose();
  });
  it('keeps the hidden target when editing actuals and completing a set; the finish CTA only opens the summary', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    await waitFor(() => expect(view.getByLabelText('Peso serie 1 de PRESS')).toBeTruthy());
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '45,5');
    fireEvent(view.getByRole('checkbox', { name: 'Serie 1 completada' }), 'accessibilityTap');
    await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(api.save).toHaveBeenCalledWith(EXERCISE_ID, expect.any(String), expect.objectContaining({ isCompleted: true, sets: [expect.objectContaining({ actualWeightKg: 45.5, targetRir: 2 })] }));
    expect(view.queryByLabelText(/RIR objetivo/)).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' }));
    expect(view.getByTestId('finish-session-sheet')).toBeTruthy(); expect(api.finish).not.toHaveBeenCalled();
    expect(view.queryByText('Descanso · PRESS')).toBeNull();
    controller.dispose();
  });
  it('keeps time visible and pins scroll controls for VoiceOver, Reduce Motion, keyboard, sheets and dialogs', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const listeners = new Map<string, Set<(value: boolean) => void>>();
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((event, handler) => {
      const group = listeners.get(event) ?? new Set(); const listener = handler as unknown as (value: boolean) => void;
      group.add(listener); listeners.set(event, group);
      const subscription = DeviceEventEmitter.addListener(`session-test-${event}`, listener), remove = subscription.remove.bind(subscription);
      subscription.remove = () => { group.delete(listener); remove(); }; return subscription;
    });
    const { controller, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    await act(async () => {});
    const scroll = (y: number) => fireEvent.scroll(view.UNSAFE_getByType(Animated.ScrollView), { nativeEvent: { contentOffset: { y }, contentSize: { height: 2400 }, layoutMeasurement: { height: 844 } } });
    const hidden = () => view.getByTestId('session-header-actions', { includeHiddenElements: true }).props.accessibilityElementsHidden;
    scroll(300); expect(hidden()).toBe(true);
    expect(within(view.getByTestId('session-scroll-header')).getByText(/min.*series/)).toBeVisible();
    for (const [event, value] of [['screenReaderChanged', true], ['screenReaderChanged', false], ['reduceMotionChanged', true], ['reduceMotionChanged', false]] as const) {
      act(() => { listeners.get(event)?.forEach(listener => listener(value)); }); expect(hidden()).toBe(!value);
    }
    act(() => { DeviceEventEmitter.emit('keyboardWillShow', { endCoordinates: { height: 300, screenY: 544 } }); });
    scroll(330); expect(hidden()).toBe(false);
    act(() => { DeviceEventEmitter.emit('keyboardWillHide', { endCoordinates: { height: 0, screenY: 844 } }); }); expect(hidden()).toBe(true);
    fireEvent.press(view.getByRole('button', { name: 'Historial de PRESS' })); expect(hidden()).toBe(false);
    scroll(350); expect(hidden()).toBe(false);
    fireEvent.press(view.getByLabelText('Cerrar Historial'));
    // The native sheet goes down first; the screen drops it on the dismissal.
    const lowered = view.UNSAFE_root.findAll(node => typeof node.props.onDismiss === 'function' && node.props.isPresented === false
      && node.findAll(child => child.props.accessibilityLabel === 'Cerrar Historial').length > 0)[0];
    act(() => { lowered.props.onDismiss(); }); expect(hidden()).toBe(true);
    scroll(342); expect(hidden()).toBe(false);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    fireEvent.press(view.getByLabelText('Cancelar entrenamiento')); scroll(360); expect(hidden()).toBe(false);
    act(() => { alert.mock.calls.at(-1)?.[2]?.find(button => button.text === 'Seguir entrenando')?.onPress?.(); }); expect(hidden()).toBe(true);
    expect(within(view.getByTestId('session-scroll-header')).getByText(/min.*series/)).toBeVisible();
    controller.dispose();
  });
  it('adds with one tap, closes the picker and opens the appended exercise with its refreshed history', async () => {
    jest.useFakeTimers();
    const detail = testDetail(), added = testExercise('44444444-4444-4444-8444-444444444444', 3);
    added.nameSnapshot = 'PULLOVER';
    const { controller, api, Screen } = fixture(detail); await controller.refresh(); const view = render(<Screen />);
    mockCatalog.mockResolvedValue({ status: 'ok', data: { catalog: { status: 'ok', data: { exercises: [{ id: added.exerciseId, name: 'PULLOVER', muscleGroup: 'espalda', implement: 'Polea', weightMode: 'Peso total', isActive: true }], routines: [] } } }, meta });
    jest.mocked(api.add).mockImplementation(async () => {
      const updated = { ...detail, exercises: [...detail.exercises, added], quickHistory: { status: 'ok' as const, data: { [added.exerciseId]: [{ sessionId: SECOND_ID, logDate: '2026-10-05', completedAt: null, routineId: EXERCISE_ID, routineName: 'PULL', decision: 'maintain' as const, sets: added.payload.sets.map(set => ({ ...set, isCompleted: true })) }] } } };
      jest.mocked(api.detail).mockResolvedValue({ status: 'ok', data: updated, meta });
      return { status: 'ok', data: { status: 'added', sessionId: SESSION_ID, sessionExerciseId: added.id, exerciseId: added.exerciseId }, meta };
    });
    fireEvent.press(view.getByRole('button', { name: '+ Agregar' }));
    await waitFor(() => expect(view.getByRole('button', { name: 'PULLOVER' })).toBeTruthy());
    fireEvent.press(view.getByRole('button', { name: 'PULLOVER' }));
    await waitFor(() => expect(view.getByLabelText('Contraer PULLOVER')).toBeTruthy());
    expect(view.getByLabelText('Peso serie 1 de PULLOVER').props.value).toBe('40');
    // Advance the picker’s native confirmation delay deterministically.
    await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
    expect(view.queryByLabelText('Buscar ejercicio')).toBeNull(); expect(view.getByText('PULLOVER agregado')).toBeTruthy();
    expect(view.getByRole('button', { name: 'Deshacer' })).toBeTruthy();
    expect(api.add).toHaveBeenCalledTimes(1); expect(api.save).not.toHaveBeenCalled();
    controller.dispose();
  });
  it('confirms removal of completed sets and only hides the exercise after persistence confirms', async () => {
    const detail = testDetail(); detail.exercises[0].payload.sets[0].isCompleted = true;
    const { controller, api, Screen } = fixture(detail); await controller.refresh(); const view = render(<Screen />); await act(async () => {});
    let proceed!: () => void; const gate = new Promise<void>(resolve => { proceed = resolve; }), remove = jest.mocked(api.remove).getMockImplementation()!;
    jest.mocked(api.remove).mockImplementation(async (...args) => { await gate; return remove(...args); });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    fireEvent(view.getByLabelText('Expandir PRESS'), 'accessibilityAction', { nativeEvent: { actionName: 'remove' } });
    expect(alert).toHaveBeenCalledWith('¿Quitar PRESS?', expect.any(String), expect.any(Array));
    expect(view.getByTestId(`session-exercise-${EXERCISE_ID}`)).toBeTruthy();
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.find(button => button.text === 'Quitar')?.onPress?.(); });
    expect(view.getByTestId(`session-exercise-${EXERCISE_ID}`)).toBeTruthy();
    expect(view.getByText('Quitando PRESS…')).toBeTruthy(); expect(view.queryByText('PRESS quitado')).toBeNull();
    expect(view.queryByRole('button', { name: 'Deshacer' })).toBeNull(); expect(api.remove).toHaveBeenCalledTimes(1);
    await act(async () => { proceed(); });
    expect(view.queryByTestId(`session-exercise-${EXERCISE_ID}`)).toBeNull();
    expect(view.getByText('PRESS quitado')).toBeTruthy();
    await act(async () => { await controller.refresh(); });
    expect(view.queryByTestId(`session-exercise-${EXERCISE_ID}`)).toBeNull();
    expect(api.add).not.toHaveBeenCalled(); controller.dispose();
  });
  it('keeps the exercise and shows explicit recovery when removal persistence fails', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = render(<Screen />); await act(async () => {});
    jest.mocked(api.remove).mockResolvedValue({ status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } });
    await act(async () => { fireEvent(view.getByLabelText('Expandir PRESS'), 'accessibilityAction', { nativeEvent: { actionName: 'remove' } }); });
    expect(view.getByTestId(`session-exercise-${EXERCISE_ID}`)).toBeTruthy(); expect(view.queryByText('PRESS quitado')).toBeNull();
    expect(view.getByText('Operación pendiente de confirmación')).toBeTruthy();
    expect(view.getByRole('button', { name: 'Comprobar operación' })).toBeTruthy();
    expect(view.getByText('No pudimos confirmar la eliminación. Comprobá la sesión.')).toBeTruthy();
    expect(api.remove).toHaveBeenCalledTimes(1); controller.dispose();
  });
  it('lets the user hide "quitado" with the VoiceOver action (#472), but never a pending or unconfirmed removal notice', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = render(<Screen />); await act(async () => {});
    let proceed!: () => void; const gate = new Promise<void>(resolve => { proceed = resolve; }), remove = jest.mocked(api.remove).getMockImplementation()!;
    jest.mocked(api.remove).mockImplementation(async (...args) => { await gate; return remove(...args); });
    await act(async () => { fireEvent(view.getByLabelText('Expandir PRESS'), 'accessibilityAction', { nativeEvent: { actionName: 'remove' } }); });
    expect(view.getByLabelText('Quitando PRESS…').props.accessibilityActions).toBeUndefined(); expect(view.queryByRole('button', { name: 'Deshacer' })).toBeNull();
    await act(async () => { proceed(); });
    const done = view.getByLabelText('PRESS quitado'); expect(done.props.accessibilityActions).toEqual([{ name: 'dismiss', label: 'Descartar aviso' }]);
    fireEvent(done, 'accessibilityAction', { nativeEvent: { actionName: 'dismiss' } });
    expect(view.queryByLabelText('PRESS quitado')).toBeNull(); expect(api.remove).toHaveBeenCalledTimes(1); expect(api.add).not.toHaveBeenCalled(); controller.dispose();
  });
  it('gives the unconfirmed removal message no dismissal, so the recovery stays in view', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = render(<Screen />); await act(async () => {});
    jest.mocked(api.remove).mockResolvedValue({ status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } });
    await act(async () => { fireEvent(view.getByLabelText('Expandir PRESS'), 'accessibilityAction', { nativeEvent: { actionName: 'remove' } }); });
    const message = view.getByLabelText('No pudimos confirmar la eliminación. Comprobá la sesión.');
    expect(message.props.accessibilityActions).toBeUndefined(); expect(message.props.onAccessibilityEscape).toBeUndefined();
    expect(view.queryByRole('button', { name: 'Deshacer' })).toBeNull(); expect(view.getByRole('button', { name: 'Comprobar operación' })).toBeTruthy(); controller.dispose();
  });
  it('hides "agregado" without undoing it: the exercise stays, nothing is removed and Deshacer is gone (#472)', async () => {
    jest.useFakeTimers();
    const detail = testDetail(), added = testExercise('44444444-4444-4444-8444-444444444444', 3);
    added.nameSnapshot = 'PULLOVER';
    const { controller, api, Screen } = fixture(detail); await controller.refresh(); const view = render(<Screen />);
    mockCatalog.mockResolvedValue({ status: 'ok', data: { catalog: { status: 'ok', data: { exercises: [{ id: added.exerciseId, name: 'PULLOVER', muscleGroup: 'espalda', implement: 'Polea', weightMode: 'Peso total', isActive: true }], routines: [] } } }, meta });
    jest.mocked(api.add).mockImplementation(async () => {
      jest.mocked(api.detail).mockResolvedValue({ status: 'ok', data: { ...detail, exercises: [...detail.exercises, added] }, meta });
      return { status: 'ok', data: { status: 'added', sessionId: SESSION_ID, sessionExerciseId: added.id, exerciseId: added.exerciseId }, meta };
    });
    fireEvent.press(view.getByRole('button', { name: '+ Agregar' }));
    await waitFor(() => expect(view.getByRole('button', { name: 'PULLOVER' })).toBeTruthy());
    fireEvent.press(view.getByRole('button', { name: 'PULLOVER' }));
    await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
    const notice = view.getByLabelText('PULLOVER agregado'); expect(view.getByRole('button', { name: 'Deshacer' })).toBeTruthy();
    fireEvent(notice, 'accessibilityAction', { nativeEvent: { actionName: 'dismiss' } });
    expect(view.queryByLabelText('PULLOVER agregado')).toBeNull(); expect(view.queryByRole('button', { name: 'Deshacer' })).toBeNull();
    await act(async () => { await jest.advanceTimersByTimeAsync(7000); });
    expect(api.remove).not.toHaveBeenCalled(); expect(api.add).toHaveBeenCalledTimes(1); expect(view.getByLabelText('Contraer PULLOVER')).toBeTruthy();
    controller.dispose();
  });
  /** #883: the session starts with what the routine loads; the last time lives in Historial and nothing is suggested by itself. */
  it('shows no «Para hoy» nor any automatic suggestion, and the last time stays in Historial', async () => {
    const detail = testDetail(), done = detail.exercises[0].payload.sets.map(set => ({ ...set, isCompleted: true }));
    detail.exercises[0]!.nextAdjustmentSnapshot = 'maintain';
    detail.quickHistory = { status: 'ok', data: { [EXERCISE_ID]: [{ sessionId: SECOND_ID, logDate: '2026-10-05', completedAt: null, routineId: EXERCISE_ID, routineName: 'PULL', decision: 'maintain', sets: done }] } };
    const { controller, api, Screen } = fixture(detail); await controller.refresh(); const view = renderWithPressOpen(<Screen />); await act(async () => {});
    for (const text of [/Para hoy/, /^Objetivo/, /^Última vez/, /Sugerencia/, /Repetiste este esquema/]) { expect(view.queryByText(text)).toBeNull(); expect(view.queryByLabelText(text)).toBeNull(); }
    expect(view.getByLabelText('Peso serie 1 de PRESS').props.value).toBe('40');
    fireEvent.press(view.getByRole('button', { name: 'Historial de PRESS' }));
    expect(view.getByTestId(`quick-history-session-${SECOND_ID}`)).toBeTruthy();
    expect(api.save).not.toHaveBeenCalled(); controller.dispose();
  });
  it('keeps the reminder the user chose with «Próxima vez» in the header, folded and open', async () => {
    const { controller, Screen } = fixture(); await controller.refresh(); const view = render(<Screen />);
    expect(view.getAllByText('Próxima sesión · Subir repeticiones')).toHaveLength(2);
    fireEvent(view.getByLabelText('Expandir PRESS'), 'accessibilityTap');
    expect(view.getAllByText('Próxima sesión · Subir repeticiones')).toHaveLength(2); controller.dispose();
  });
  it('shows independent quick-history empty/unavailable states in a native modal', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    await waitFor(() => expect(view.getByRole('button', { name: 'Historial de PRESS' })).toBeTruthy());
    fireEvent.press(view.getByRole('button', { name: 'Historial de PRESS' })); expect(view.getByText('Todavía sin registros')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Cerrar Historial'));
    const detail = testDetail(); detail.quickHistory = { status: 'unavailable' };
    (api.detail as jest.MockedFunction<ActiveSessionApi['detail']>).mockResolvedValue({ status: 'ok', data: detail, meta });
    await act(async () => { await controller.refresh(); });
    fireEvent.press(view.getByRole('button', { name: 'Historial de PRESS' }));
    expect(view.getByText(/Podés seguir entrenando/)).toBeTruthy();
    controller.dispose();
  });
  it('starts rest manually and preserves the snapshot duration', async () => {
    const { controller, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    await waitFor(() => expect(view.getByRole('button', { name: 'Iniciar descanso' })).toBeTruthy());
    const inlineRest = view.getByTestId(`exercise-rest-${EXERCISE_ID}`);
    fireEvent.press(view.getByRole('button', { name: 'Iniciar descanso' }));
    await view.findByLabelText('Sumar 15 segundos');
    const floating = () => view.getByRole('button', { name: /Abrir reloj de descanso/ });
    expect(floating()).toBeTruthy();
    const end = controller.getTimer()!.endAt;
    fireEvent.press(view.getByLabelText('Sumar 15 segundos'));
    expect(controller.getTimer()!.endAt).toBe(end + 15000);
    fireEvent.press(floating());
    fireEvent.press(view.getByLabelText('Minimizar reloj'));
    expect(controller.getTimer()!.endAt).toBe(end + 15000);
    fireEvent.press(floating());
    fireEvent.press(view.getByRole('button', { name: 'Saltar este descanso' }));
    expect(controller.getTimer()).toBeNull();
    expect(view.getByTestId(`exercise-rest-${EXERCISE_ID}`)).toBe(inlineRest);
    fireEvent.press(view.getByRole('button', { name: 'Iniciar descanso' }));
    fireEvent.press(within(inlineRest).getByRole('button', { name: 'Saltar descanso' })); expect(controller.getTimer()).toBeNull();
    controller.dispose();
  });
  it('signals the rest deadline once and keeps the timer mounted when adjusting seconds', async () => {
    jest.useFakeTimers();
    const previousAppState = AppState.currentState; AppState.currentState = 'active';
    const { controller, Screen } = fixture();
    try {
      await controller.refresh(); const view = renderWithPressOpen(<Screen />);
      fireEvent.press(view.getByRole('button', { name: 'Iniciar descanso' }));
      act(() => { jest.advanceTimersByTime(0); });
      fireEvent.press(view.getByRole('button', { name: /Abrir reloj de descanso/ }));
      fireEvent.press(view.getByLabelText('Restar 15 segundos'));
      expect(mockSelection).toHaveBeenCalledTimes(3);
      expect(mockTrigger).not.toHaveBeenCalled();
      act(() => { jest.advanceTimersByTime(105_000); });
      expect(view.getByText('Descanso terminado')).toBeTruthy();
      expect(mockTrigger.mock.calls).toEqual([['restEnd']]);
      act(() => { jest.advanceTimersByTime(5000); });
      expect(mockTrigger.mock.calls).toEqual([['restEnd']]);
    } finally {
      controller.dispose(); AppState.currentState = previousAppState; jest.useRealTimers();
    }
  });
  it('requires destructive confirmation and returns only after cancellation is confirmed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    fireEvent.press(view.getByRole('button', { name: 'Cancelar entrenamiento' })); expect(api.cancel).not.toHaveBeenCalled();
    const options = alert.mock.calls.at(-1)?.[2];
    await act(async () => { options?.find(option => option.text === 'Cancelar entrenamiento')?.onPress?.(); for (let i = 0; i < 30; i++) await Promise.resolve(); });
    expect(api.cancel).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/train'));
    controller.dispose();
  });
  it('gives one subtle haptic for each expand/collapse, decision and routine toggle; completing a set is the brand setComplete event', async () => {
    const detail = testDetail(); detail.exercises[0].routineExerciseId = detail.exercises[1].id;
    const { controller, Screen } = fixture(detail); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    fireEvent(view.getByRole('button', { name: 'Contraer PRESS' }), 'accessibilityTap'); expect(mockSelection).toHaveBeenCalledTimes(1);
    expect(view.queryByLabelText('Peso serie 1 de PRESS')).toBeNull();
    fireEvent(view.getByRole('button', { name: 'Expandir PRESS' }), 'accessibilityTap'); expect(mockSelection).toHaveBeenCalledTimes(2);
    mockSelection.mockClear();
    for (const label of ['Más peso', 'Más peso', 'Más repeticiones', 'Más repeticiones']) {
      fireEvent.press(view.getByRole('button', { name: 'Próxima vez' }));
      const before = mockSelection.mock.calls.length;
      fireEvent.press(view.getByRole('checkbox', { name: label })); await act(async () => { await controller.flush(EXERCISE_ID); });
      expect(mockSelection.mock.calls.length - before).toBe(1);
      expect(view.queryByLabelText('Cerrar opciones de próxima vez')).toBeNull();
    }
    expect(controller.getExercise(EXERCISE_ID)?.draft.decision).toBe('maintain');
    fireEvent.press(view.getByRole('button', { name: 'Próxima vez' })); mockSelection.mockClear();
    fireEvent(view.getByLabelText('Tomar resultado de hoy'), 'valueChange', true); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(mockSelection).toHaveBeenCalledTimes(1);
    fireEvent.press(view.getByRole('button', { name: 'Próxima vez' })); mockSelection.mockClear();
    fireEvent(view.getByLabelText('Tomar resultado de hoy'), 'valueChange', false); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(mockSelection).toHaveBeenCalledTimes(1); mockSelection.mockClear();
    fireEvent(view.getByRole('checkbox', { name: 'Serie 1 completada' }), 'accessibilityTap'); await act(async () => { await controller.flush(EXERCISE_ID); });
    fireEvent(view.getByRole('checkbox', { name: 'Serie 1 completada' }), 'accessibilityTap'); await act(async () => { await controller.flush(EXERCISE_ID); });
    // Complete → setComplete (impact medium); un-complete is silent. No success/warning.
    expect(mockSelection).not.toHaveBeenCalled(); expect(mockTrigger.mock.calls).toEqual([['setComplete']]);
    expect(mockSuccess).not.toHaveBeenCalled(); expect(mockWarning).not.toHaveBeenCalled();
    controller.dispose();
  });
  it('aligns the four repetition columns and preserves touch targets and input gestures', async () => {
    const { controller, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    const header = view.getByTestId('series-column-header', { includeHiddenElements: true });
    const row = view.getByTestId('series-column-row');
    const widths = (node: typeof header) => node.children.filter(child => typeof child !== 'string').map(child => StyleSheet.flatten(child.props.style));
    expect(header.children).toHaveLength(4); expect(widths(row)).toEqual(widths(header));
    expect(view.getByLabelText('Peso serie 1 de PRESS').props.onLongPress).toBeUndefined();
    expect(view.getByLabelText('Reps serie 1 de PRESS').props.onLongPress).toBeUndefined();
    expect(StyleSheet.flatten(view.getByLabelText('Peso serie 1 de PRESS').props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(StyleSheet.flatten(view.getByLabelText('Mover serie 1').props.style).minHeight).toBeGreaterThanOrEqual(44);
    controller.dispose();
  });
  it.each([['Total con barra', 'KG'], ['Lingotes (no kg)', 'PLACAS'], ['Tiempo (segundos)', 'SEG']])('with «%s» the load column says %s', async (weightModeSnapshot, column) => {
    const detail = testDetail(); detail.exercises[0] = { ...detail.exercises[0], weightModeSnapshot };
    const { controller, Screen } = fixture(detail); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    expect(within(view.getByTestId('series-column-header', { includeHiddenElements: true })).getByText(column, { includeHiddenElements: true })).toBeTruthy();
    controller.dispose();
  });
  it('marks only the first pending set as the one to do now', async () => {
    const detail = testDetail(); const first = detail.exercises[0].payload.sets[0];
    detail.exercises[0].payload.sets = [{ ...first, isCompleted: true }, { ...first, setNumber: 2 }, { ...first, setNumber: 3 }];
    const { controller, Screen } = fixture(detail); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    const fills = controller.getExercise(EXERCISE_ID)!.draft.sets.map(set => StyleSheet.flatten(view.getByTestId(`session-set-${set.localId}`).props.style).backgroundColor);
    expect(fills).toEqual([undefined, lightColors.brandSubtle, undefined]);
    controller.dispose();
  });
  it('reopens the last next-time adjustment without coupling it to today’s result', async () => {
    const detail = testDetail(); detail.exercises[0].routineExerciseId = SECOND_ID;
    const { controller, api, Screen } = fixture(detail); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    fireEvent.press(view.getByRole('button', { name: 'Próxima vez' }));
    fireEvent(view.getByLabelText('Tomar resultado de hoy'), 'valueChange', true);
    fireEvent.press(view.getByRole('button', { name: 'Próxima vez' }));
    fireEvent.press(view.getByRole('checkbox', { name: 'Más peso' }));
    await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(controller.getExercise(EXERCISE_ID)?.draft.decision).toBe('increase_weight');
    fireEvent.press(view.getByRole('button', { name: 'Próxima vez' }));
    fireEvent.press(view.getByRole('checkbox', { name: 'Más repeticiones' }));
    await act(async () => { await controller.flush(EXERCISE_ID); });
    fireEvent.press(view.getByRole('button', { name: 'Próxima vez' }));
    expect(view.getByRole('checkbox', { name: 'Más peso' })).not.toBeChecked();
    expect(view.getByRole('checkbox', { name: 'Más repeticiones' })).toBeChecked();
    expect(controller.getExercise(EXERCISE_ID)?.draft.applyToRoutine).toBe(true);
    fireEvent.press(view.getByRole('checkbox', { name: 'Más repeticiones' }));
    await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(api.save).toHaveBeenLastCalledWith(EXERCISE_ID, expect.any(String), expect.objectContaining({ decision: 'maintain', applyToRoutine: true }));
    expect(view.queryByText('Quitar ajuste')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Próxima vez' }));
    fireEvent.press(view.getByLabelText('Cerrar opciones de próxima vez'));
    expect(view.queryByRole('checkbox', { name: 'Más peso' })).toBeNull();
    controller.dispose();
  });
  it('changes the neutral surface, keeps its chevron fixed and restores the closed surface on every dismissal (#360)', async () => {
    const { controller, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    const trigger = () => view.getByTestId(`exercise-next-${EXERCISE_ID}`);
    const indicator = () => within(trigger()).UNSAFE_getByType(AppIcon).props;
    const glass = () => StyleSheet.flatten(within(trigger()).UNSAFE_getByType(GlassSurface).props.style);
    const closed = { glass: glass(), indicator: indicator() };
    expect(trigger().props.accessibilityState).toMatchObject({ expanded: false });
    const options = () => view.UNSAFE_getAllByType(Modal).find(node => node.props.visible)!;
    // Explicit close, outside/system dismissal and selection must all clear the surface immediately.
    for (const close of [() => fireEvent.press(view.getByLabelText('Cerrar opciones de próxima vez')),
      () => fireEvent(options(), 'requestClose'),
      () => fireEvent.press(view.getByRole('checkbox', { name: 'Más peso' }))]) {
      fireEvent.press(view.getByRole('button', { name: 'Próxima vez' }));
      expect(trigger().props.accessibilityState).toMatchObject({ expanded: true });
      expect(indicator()).toEqual(closed.indicator);
      expect(glass().borderColor).not.toBe(closed.glass.borderColor);
      expect({ ...glass(), borderColor: closed.glass.borderColor }).toEqual(closed.glass);
      expect(within(trigger()).UNSAFE_getByType(GlassSurface).props.interactive).not.toBe(true);
      close();
      expect(view.queryByRole('checkbox', { name: 'Más peso' })).toBeNull();
      expect(trigger().props.accessibilityState).toMatchObject({ expanded: false });
      expect(indicator()).toEqual(closed.indicator); expect(glass()).toEqual(closed.glass);
    }
    await act(async () => { await controller.flush(EXERCISE_ID); });
    controller.dispose();
  });
  it('saves the extra exercise opt-in through the existing draft and autosave path', async () => {
    const detail = testDetail(); detail.session.routineId = SECOND_ID; detail.session.routineNameSnapshot = 'PUSH'; detail.session.name = 'Mi sesión';
    const { controller, api, Screen } = fixture(detail); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    fireEvent.press(view.getByRole('button', { name: 'Próxima vez' }));
    expect(view.getByLabelText('Sumar a PUSH').props.value).toBe(false);
    expect(view.queryByText('Tomar resultado de hoy')).toBeNull();
    fireEvent(view.getByLabelText('Sumar a PUSH'), 'valueChange', true);
    await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(api.save).toHaveBeenLastCalledWith(EXERCISE_ID, expect.any(String), expect.objectContaining({ applyToRoutine: true, decision: 'maintain' }));
    expect(api.finish).not.toHaveBeenCalled(); expect(api.add).not.toHaveBeenCalled();
    controller.dispose();
  });
  it('never lets the text of a load outgrow its field, where iOS would cut its last digits', async () => {
    const { controller, Screen } = fixture(testDetail()); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    // The test screen is 750 pt wide: the cap is there, far from the size in use.
    expect(view.getByLabelText('Peso serie 1 de PRESS').props.maxFontSizeMultiplier).toBeCloseTo(setNumberScale(750, false));
    expect(view.getByLabelText('Reps serie 1 de PRESS').props.maxFontSizeMultiplier).toBeCloseTo(setNumberScale(750, false));
    // «102,25» is 57 pt wide at the base size; a field on a 320 pt phone has 74 pt inside.
    expect(57 * setNumberScale(320, false)).toBeLessThanOrEqual(74); expect(setNumberScale(320, false)).toBeGreaterThan(1.25);
    expect(setNumberScale(393, false)).toBeGreaterThan(1.9); expect(setNumberScale(320, true)).toBe(1);
    controller.dispose();
  });
  it('drags complete series directly, renumbers once, then swipes reset/delete with a minimum of one', async () => {
    const detail = testDetail(); const first = detail.exercises[0].payload.sets[0];
    detail.exercises[0].payload.sets = [first, { ...first, setNumber: 2, actualWeightKg: 17.5, actualReps: 10, targetRir: 1, notes: 'second' }];
    const { controller, api, Screen } = fixture(detail); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    const ids = controller.getExercise(EXERCISE_ID)!.draft.sets.map(set => set.localId);
    for (const id of ids) fireEvent(view.getByTestId(`drag-item-${id}`), 'layout', { nativeEvent: { layout: { height: 80 } } });
    act(() => afterHold(() => fireGestureHandler(getByGestureTestId(`drag-set-handle-${ids[1]}`), [
      { state: State.BEGAN }, { state: State.ACTIVE, translationY: 0, absoluteY: 100 },
      { state: State.ACTIVE, translationY: -90, absoluteY: 10 }, { state: State.END, translationY: -90, absoluteY: 10 },
    ])));
    await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(controller.getExercise(EXERCISE_ID)?.draft.sets[0]).toMatchObject({ setNumber: 1, actualWeightKg: '17,5', notes: 'second', targetRir: 1 });
    expect(api.save).toHaveBeenCalledTimes(1); expect(mockSelection).toHaveBeenCalledTimes(2);
    expect(ActionSheetIOS.showActionSheetWithOptions).not.toHaveBeenCalled(); expect(view.queryByText('Organizar series')).toBeNull();
    const swipe = (row: string) => act(() => fireGestureHandler(getByGestureTestId(`swipe-set-handle-${row}`), [
      { state: State.BEGAN }, { state: State.ACTIVE, translationX: 0 }, { state: State.ACTIVE, translationX: -120 }, { state: State.END, translationX: -120 },
    ]));
    // Closed, no action can be touched; open, removing is a compact bin that still says its name.
    expect(view.getByTestId('swipe-Serie 1-Eliminar', { includeHiddenElements: true })).toBeDisabled();
    swipe(ids[1]); const bin = view.getByTestId('swipe-Serie 1-Eliminar');
    expect(bin.props.accessibilityLabel).toBe('Eliminar · Serie 1'); expect(within(bin).UNSAFE_getByType(AppIcon).props.name).toBe('trash');
    expect(within(bin).queryByText('Eliminar')).toBeNull(); expect(StyleSheet.flatten(bin.props.style)).toMatchObject({ minHeight: 44, backgroundColor: lightColors.dangerSoft });
    expect(view.getByTestId(`drag-surface-${ids[0]}`, { includeHiddenElements: true })).toBeTruthy();
    fireEvent.press(view.getByLabelText('Resetear · Serie 1')); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(controller.getExercise(EXERCISE_ID)?.draft.sets[0]).toMatchObject({ actualWeightKg: '', actualReps: '', isCompleted: false, targetRir: 1, notes: null });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    swipe(ids[1]); fireEvent.press(view.getByLabelText('Eliminar · Serie 1'));
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.find(button => button.text === 'Eliminar')?.onPress?.(); await controller.flush(EXERCISE_ID); });
    expect(controller.getExercise(EXERCISE_ID)?.draft.sets).toHaveLength(1); expect(controller.getExercise(EXERCISE_ID)?.draft.sets[0].setNumber).toBe(1);
    swipe(ids[0]); expect(view.getByLabelText('Eliminar · Serie 1')).toBeDisabled();
    expect(view.queryByText('Más opciones del ejercicio')).toBeNull(); expect(api.detail).toHaveBeenCalledTimes(1);
    expect(api.save).toHaveBeenCalledTimes(3); controller.dispose();
  });
  it('swipes the exercise header for notes/reset/removal, keeping destructive confirmations', async () => {
    const { controller, api, repository, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    expect(view.queryByText('Nota de esta sesión')).toBeNull(); expect(view.queryByRole('button', { name: 'Agregar nota' })).toBeNull();
    const swipe = () => act(() => fireGestureHandler(getByGestureTestId(`swipe-exercise-header-${EXERCISE_ID}`), [
      { state: State.BEGAN }, { state: State.ACTIVE, translationX: 0 }, { state: State.ACTIVE, translationX: -180 }, { state: State.END, translationX: -180 },
    ]));
    swipe(); fireEvent.press(view.getByLabelText('Agregar nota · PRESS'));
    fireEvent(view.UNSAFE_getAllByType(Modal).find(node => node.props.visible)!, 'show');
    fireEvent.changeText(view.getByLabelText('Nota de PRESS'), 'nota compacta');
    fireEvent.press(view.getByLabelText('Guardar nota')); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(view.getByText('Nota')).toBeTruthy(); expect(view.queryByText('nota compacta')).toBeNull();
    swipe(); fireEvent.press(view.getByLabelText('Editar nota · PRESS')); fireEvent(view.UNSAFE_getAllByType(Modal).find(node => node.props.visible)!, 'show'); expect(view.getByLabelText('Nota de PRESS').props.value).toBe('nota compacta');
    fireEvent.press(view.getByLabelText('Cerrar Nota del ejercicio'));
    expect(view.queryByTestId('swipe-PRESS-Descartar cambios')).toBeNull();
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '.');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    swipe(); fireEvent.press(view.getByLabelText('Descartar cambios · PRESS')); expect(api.sync).not.toHaveBeenCalled();
    expect(alert).toHaveBeenLastCalledWith('¿Descartar cambios?', 'Se descartarán los cambios de este ejercicio que todavía no están guardados.', expect.any(Array));
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.find(button => button.text === 'Descartar cambios')?.onPress?.(); for (let i = 0; i < 30; i++) await Promise.resolve(); });
    expect(controller.getExercise(EXERCISE_ID)?.draft.notes).toBe(''); expect(await repository.readDraft(EXERCISE_ID)).toBeNull();
    swipe(); fireEvent.press(view.getByLabelText('Quitar · PRESS'));
    await act(async () => { await Promise.resolve(); });
    expect(view.getByText('PRESS quitado')).toBeTruthy(); expect(view.queryByRole('button', { name: 'Deshacer' })).toBeNull();
    expect(alert).toHaveBeenCalledTimes(1); expect(api.remove).toHaveBeenCalledTimes(1);
    expect(view.queryByTestId(`session-exercise-${EXERCISE_ID}`)).toBeNull();
    controller.dispose();
  });
  it('reacts immediately to tap, springs back, and never starts drag from a tap or numeric input', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    jest.mocked(withTiming).mockClear(); jest.mocked(withSpring).mockClear();
    act(() => fireGestureHandler(getByGestureTestId(`tap-exercise-header-${EXERCISE_ID}`), [
      { state: State.BEGAN }, { state: State.ACTIVE }, { state: State.END },
    ]));
    expect(withTiming).toHaveBeenCalledWith(PRESS_SCALE, { duration: 65 }); expect(withSpring).toHaveBeenCalledWith(1, expect.any(Object));
    expect(view.getByLabelText('Expandir PRESS')).toBeTruthy(); expect(controller.getSnapshot().interaction).toBeNull();
    expect(api.reorder).not.toHaveBeenCalled(); expect(mockSelection).toHaveBeenCalledTimes(1);
    fireEvent(view.getByLabelText('Expandir PRESS'), 'accessibilityTap'); mockSelection.mockClear();
    for (const label of ['Peso serie 1 de PRESS', 'Reps serie 1 de PRESS']) {
      const input = view.getByLabelText(label); fireEvent.press(input); fireEvent(input, 'longPress');
      expect(input.props.onLongPress).toBeUndefined();
    }
    expect(controller.getSnapshot().interaction).toBeNull(); expect(mockSelection).not.toHaveBeenCalled(); expect(api.reorder).not.toHaveBeenCalled();
    const row = controller.getExercise(EXERCISE_ID)!.draft.sets[0].localId;
    expect(getByGestureTestId(`drag-set-handle-${row}`).config).toMatchObject({ activateAfterLongPress: DRAG_DELAY });
    act(() => fireGestureHandler(getByGestureTestId(`drag-set-handle-${row}`), [{ state: State.BEGAN }, { state: State.FAILED }]));
    expect(mockSelection).not.toHaveBeenCalled(); expect(api.save).not.toHaveBeenCalled(); controller.dispose();
  });
  it('lifts once, reorders exercises only at drop and preserves expanded state until server confirmation', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    let resolve!: (result: Awaited<ReturnType<ActiveSessionApi['reorder']>>) => void;
    jest.mocked(api.reorder).mockReturnValue(new Promise(done => { resolve = done; }));
    for (const id of [EXERCISE_ID, SECOND_ID]) fireEvent(view.getByTestId(`drag-item-${id}`), 'layout', { nativeEvent: { layout: { height: 160 } } });
    act(() => afterHold(() => fireGestureHandler(getByGestureTestId(`drag-exercise-header-${EXERCISE_ID}`), [
      { state: State.BEGAN }, { state: State.ACTIVE, translationY: 0, absoluteY: 100 },
      { state: State.ACTIVE, translationY: 90, absoluteY: 190 }, { state: State.ACTIVE, translationY: 120, absoluteY: 220 },
      { state: State.END, translationY: 120, absoluteY: 220 },
    ])));
    await act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); });
    expect(withSpring).toHaveBeenCalledWith(LIFT_SCALE, expect.any(Object)); expect(mockSelection).toHaveBeenCalledTimes(1);
    expect(api.reorder).toHaveBeenCalledTimes(1); expect(api.reorder).toHaveBeenCalledWith(expect.objectContaining({ orderedSessionExerciseIds: [SECOND_ID, EXERCISE_ID] }));
    expect(controller.getSnapshot().detail!.exercises.map(row => row.id)).toEqual([EXERCISE_ID, SECOND_ID]);
    expect(view.getByLabelText('Contraer PRESS')).toBeTruthy(); expect(view.getByLabelText('Expandir ROW')).toBeTruthy();
    await act(async () => { resolve({ status: 'ok', data: { status: 'reordered', sessionId: SESSION_ID, sessionUpdatedAt: NEXT_VERSION,
      orderedSessionExerciseIds: [SECOND_ID, EXERCISE_ID] }, meta }); for (let i = 0; i < 30; i++) await Promise.resolve(); });
    expect(controller.getSnapshot().detail!.exercises.map(row => row.id)).toEqual([SECOND_ID, EXERCISE_ID]);
    expect(view.getByLabelText('Contraer PRESS')).toBeTruthy(); expect(view.getByLabelText('Peso serie 1 de PRESS')).toBeTruthy();
    expect(mockSelection).toHaveBeenCalledTimes(2); expect(api.detail).toHaveBeenCalledTimes(1); controller.dispose();
  });
  it('rolls visual exercise order back on conflict without a success haptic or losing the expanded draft', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '.');
    jest.mocked(api.reorder).mockResolvedValue({ status: 'conflict', code: 'SESSION_CHANGED', message: 'changed', meta: { ...meta, outcome: 'conflict' } });
    for (const id of [EXERCISE_ID, SECOND_ID]) fireEvent(view.getByTestId(`drag-item-${id}`), 'layout', { nativeEvent: { layout: { height: 160 } } });
    act(() => afterHold(() => fireGestureHandler(getByGestureTestId(`drag-exercise-header-${EXERCISE_ID}`), [
      { state: State.BEGAN }, { state: State.ACTIVE, translationY: 0 }, { state: State.ACTIVE, translationY: 120 }, { state: State.END, translationY: 120 },
    ])));
    await act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); });
    expect(controller.getSnapshot().detail!.exercises.map(row => row.id)).toEqual([EXERCISE_ID, SECOND_ID]);
    expect(view.getByText(/Se conservó el orden confirmado/)).toBeTruthy();
    expect(view.getByLabelText('Peso serie 1 de PRESS').props.value).toBe('.'); expect(view.getByLabelText('Contraer PRESS')).toBeTruthy();
    expect(mockSelection).toHaveBeenCalledTimes(1); expect(api.reorder).toHaveBeenCalledTimes(1); controller.dispose();
  });
  it('hides idle/saved status, shows saving only in the session header, and keeps conflicts actionable even collapsed', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    expect(view.queryByText('Sin cambios pendientes')).toBeNull(); expect(view.queryByText('Guardado')).toBeNull();
    let resolve!: (result: Awaited<ReturnType<ActiveSessionApi['save']>>) => void;
    jest.mocked(api.save).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '45');
    await act(async () => { void controller.flush(EXERCISE_ID); for (let i = 0; i < 30; i++) await Promise.resolve(); });
    // No per-card spinner: the header's «Sincronizando» carries it, so the counter and chevron keep their place.
    expect(view.queryByTestId(`exercise-saving-${EXERCISE_ID}`)).toBeNull(); expect(view.queryByText('Guardando…')).toBeNull();
    expect(view.getByText('Sincronizando')).toBeTruthy();
    await act(async () => { resolve({ status: 'ok', data: { sessionExerciseId: EXERCISE_ID, updatedAt: NEXT_VERSION }, meta }); await controller.flush(EXERCISE_ID); });
    expect(view.queryByTestId(`exercise-saving-${EXERCISE_ID}`)).toBeNull(); expect(view.queryByText('Guardado')).toBeNull();
    jest.mocked(api.save).mockResolvedValue({ status: 'conflict', code: 'SESSION_EXERCISE_CHANGED', message: 'changed', meta: { ...meta, outcome: 'conflict' } });
    jest.mocked(api.sync).mockResolvedValue({ status: 'ok', data: { status: 'active', updatedAt: NEXT_VERSION,
      payload: { ...testDetail().exercises[0].payload, notes: 'remote' } }, meta });
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '46'); await act(async () => { await controller.flush(EXERCISE_ID); });
    fireEvent(view.getByLabelText('Contraer PRESS'), 'accessibilityTap');
    expect(view.getByText('Cambio en otro dispositivo')).toBeTruthy(); expect(view.getByRole('button', { name: 'Comprobar cambios' })).toBeTruthy(); controller.dispose();
  });
  it('keeps unconfirmed/offline writes explicit and provides accessible movement without visual arrow controls', async () => {
    const detail = testDetail(); detail.exercises[0].payload.sets.push({ ...detail.exercises[0].payload.sets[0], setNumber: 2, notes: 'second' });
    const { controller, api, Screen } = fixture(detail); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    fireEvent(view.getByLabelText('Mover serie 2'), 'accessibilityAction', { nativeEvent: { actionName: 'moveUp' } });
    await act(async () => { await controller.flush(EXERCISE_ID); }); expect(controller.getExercise(EXERCISE_ID)!.draft.sets[0].notes).toBe('second');
    fireEvent(view.getByLabelText('Mover serie 1'), 'accessibilityAction', { nativeEvent: { actionName: 'moveDown' } });
    await act(async () => { await controller.flush(EXERCISE_ID); }); expect(controller.getExercise(EXERCISE_ID)!.draft.sets[1].notes).toBe('second');
    fireEvent(view.getByLabelText('Expandir ROW'), 'accessibilityAction', { nativeEvent: { actionName: 'moveUp' } });
    await act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); }); expect(api.reorder).toHaveBeenCalledTimes(1);
    expect(view.queryByLabelText('Mover arriba')).toBeNull(); expect(view.queryByLabelText('Mover abajo')).toBeNull();
    const offline = { status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } } as const;
    jest.mocked(api.save).mockResolvedValue(offline); jest.mocked(api.sync).mockResolvedValue(offline);
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '49'); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(view.getByText('Pendiente de conexión · Guardado sin confirmar')).toBeTruthy(); expect(view.getByRole('button', { name: 'Comprobar cambios' })).toBeTruthy(); controller.dispose();
  });
  it('shows one actionable notice, not three, while a failed session read waits for the connection (#356)', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    const offline = { status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } } as const;
    jest.mocked(api.detail).mockResolvedValueOnce(offline);
    await act(async () => { await controller.refresh(); });
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '49'); await act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); });
    expect(view.queryByText('No pudimos comprobar la sesión. Los borradores se conservan.')).toBeNull();
    expect(view.queryByRole('button', { name: 'Comprobar sesión' })).toBeNull();
    const alert = jest.spyOn(Alert, 'alert');
    fireEvent.press(view.getByRole('button', { name: 'Copia local de la sesión. Revisar estado' }));
    expect(alert.mock.calls.at(-1)?.[1]).toContain('No pudimos comprobar la sesión');
    expect(alert.mock.calls.at(-1)?.[1]).toContain('requieren confirmación');
    expect(view.queryByRole('button', { name: 'Reintentar lectura' })).toBeNull();
    expect(view.queryByText(/sin sincronizar/)).toBeNull();
    expect(view.queryByText(/Pendiente de conexión/)).toBeNull();
    expect(view.getByText('Cambios sin confirmar')).toBeTruthy();
    // Recovery clears every trace and saves the draft through the normal CAS write.
    jest.mocked(api.detail).mockResolvedValueOnce({ status: 'ok', data: testDetail(), meta });
    await act(async () => { alert.mock.calls.at(-1)![2]!.find(b => b.text === 'Reintentar lectura')!.onPress!(); });
    await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(view.queryByText('No pudimos comprobar la sesión. Los borradores se conservan.')).toBeNull();
    expect(view.queryByText('Cambios sin confirmar')).toBeNull(); controller.dispose();
  });
  it('keeps slow verification in the header, preserves failed copies, and ignores a result after unmount', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    let resolve!: (r: Awaited<ReturnType<ActiveSessionApi['detail']>>) => void;
    jest.mocked(api.detail).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    let flight!: Promise<void>; act(() => { flight = controller.refresh(); });
    expect(view.getByRole('button', { name: 'Comprobando sesión' }).props.accessibilityState.busy).toBe(true);
    expect(view.queryByRole('button', { name: 'Comprobar sesión' })).toBeNull();
    expect(view.getByLabelText('Peso serie 1 de PRESS')).toBeTruthy();
    await act(async () => { resolve({ status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } }); await flight; });
    expect(view.getByRole('button', { name: 'Copia local de la sesión. Revisar estado' })).toBeTruthy();
    jest.mocked(api.detail).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    act(() => { flight = controller.refresh(); });
    expect(view.getByRole('button', { name: 'Comprobando sesión' })).toBeTruthy();
    expect(view.queryByRole('button', { name: 'Comprobar sesión' })).toBeNull();
    view.unmount(); controller.dispose();
    await act(async () => { resolve({ status: 'ok', data: testDetail(), meta }); await flight; });
    expect(api.save).not.toHaveBeenCalled();
  });
  it('keeps auth and local-storage failures visible rather than classifying them as a quiet copy', async () => {
    const { controller, api, repository, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    jest.mocked(api.detail).mockResolvedValueOnce({ status: 'auth_required', meta: { ...meta, outcome: 'auth_required' } });
    await act(async () => { await controller.refresh(); });
    expect(view.getAllByText('Necesitamos validar tu acceso antes de continuar.')).toHaveLength(1);
    expect(view.getByRole('button', { name: 'Comprobar sesión' })).toBeTruthy();
    jest.spyOn(repository, 'writeDraft').mockRejectedValue(new Error('disk'));
    await act(async () => { await controller.refresh(); });
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '77');
    await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(view.getAllByText(/No pudimos guardar o leer el borrador/)).toHaveLength(1);
    expect(view.queryByRole('button', { name: 'Comprobar sesión' })).toBeNull();
    controller.dispose();
  });
  it('has one principal recovery for unreadable local storage, without repeating it under each exercise', async () => {
    const { controller, repository, Screen } = fixture();
    jest.spyOn(repository, 'readDraft').mockRejectedValue(new Error('disk'));
    await controller.refresh(); const view = render(<Screen />);
    expect(view.getAllByText(/No pudimos guardar o leer el borrador/)).toHaveLength(1);
    expect(view.queryByText('No pudimos leer el borrador local. Reintentá antes de editar.')).toBeNull();
    expect(view.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    controller.dispose();
  });
  it('keeps expanded rows visible across incomplete measurements, expand, drag, swipe, save and foreground reconciliation', async () => {
    const detail = testDetail(); detail.exercises[0].payload.sets.push({ ...detail.exercises[0].payload.sets[0], setNumber: 2, notes: 'second' });
    const { controller, api, Screen } = fixture(detail); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    const visibleRows = () => {
      expect(view.getByTestId('series-column-header', { includeHiddenElements: true })).toHaveStyle({ flexDirection: 'row' });
      for (const number of [1, 2]) {
        expect(view.getByLabelText(`Peso serie ${number} de PRESS`)).toBeVisible();
        expect(view.getByLabelText(`Reps serie ${number} de PRESS`)).toBeVisible();
      }
      expect(view.getByRole('button', { name: '+ Agregar serie' })).toBeVisible();
    };
    visibleRows();
    let ids = controller.getExercise(EXERCISE_ID)!.draft.sets.map(row => row.localId);
    fireEvent(view.getByTestId(`drag-item-${ids[0]}`), 'layout', { nativeEvent: { layout: { height: 80 } } });
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '41'); visibleRows();
    await act(async () => { await controller.flush(EXERCISE_ID); }); visibleRows();
    fireEvent(view.getByLabelText('Contraer PRESS'), 'accessibilityTap'); fireEvent(view.getByLabelText('Expandir PRESS'), 'accessibilityTap'); visibleRows();
    ids = controller.getExercise(EXERCISE_ID)!.draft.sets.map(row => row.localId);
    for (const id of ids) fireEvent(view.getByTestId(`drag-item-${id}`), 'layout', { nativeEvent: { layout: { height: 80 } } });
    act(() => afterHold(() => fireGestureHandler(getByGestureTestId(`drag-set-handle-${ids[1]}`), [
      { state: State.BEGAN }, { state: State.ACTIVE, translationY: 0 }, { state: State.ACTIVE, translationY: -90 }, { state: State.END, translationY: -90 },
    ]))); await act(async () => { await controller.flush(EXERCISE_ID); }); visibleRows();
    act(() => fireGestureHandler(getByGestureTestId(`swipe-set-handle-${ids[1]}`), [
      { state: State.BEGAN }, { state: State.ACTIVE, translationX: 0 }, { state: State.ACTIVE, translationX: -120 }, { state: State.END, translationX: -120 },
    ])); fireEvent.press(view.getByLabelText('Resetear · Serie 1')); await act(async () => { await controller.flush(EXERCISE_ID); }); visibleRows();
    for (const id of [EXERCISE_ID, SECOND_ID]) fireEvent(view.getByTestId(`drag-item-${id}`), 'layout', { nativeEvent: { layout: { height: 200 } } });
    act(() => afterHold(() => fireGestureHandler(getByGestureTestId(`drag-exercise-header-${EXERCISE_ID}`), [
      { state: State.BEGAN }, { state: State.ACTIVE, translationY: 0 }, { state: State.ACTIVE, translationY: 120 }, { state: State.END, translationY: 120 },
    ]))); await act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); }); visibleRows();
    const fresh = { ...detail, session: { ...detail.session, updatedAt: NEXT_VERSION }, exercises: detail.exercises.map(row => row.id === EXERCISE_ID
      ? { ...row, updatedAt: NEXT_VERSION, payload: exercisePayload(controller.getExercise(EXERCISE_ID)!.draft) } : row).reverse() };
    jest.mocked(api.detail).mockResolvedValue({ status: 'ok', data: fresh, meta });
    await act(async () => { controller.suspend(); await controller.resume(); }); visibleRows();
    await act(async () => { await controller.refresh(); }); visibleRows();
    expect(api.reorder).toHaveBeenCalledTimes(1); controller.dispose();
  });
  it('reconciles normal operations silently and does not reserve a recovery banner during background reads', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    let resolve!: (result: Awaited<ReturnType<ActiveSessionApi['detail']>>) => void;
    jest.mocked(api.detail).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    let refreshing!: Promise<void>;
    act(() => { refreshing = controller.refresh(); });
    expect(view.queryByRole('button', { name: 'Comprobar sesión' })).toBeNull();
    expect(view.getByRole('button', { name: '+ Agregar serie' })).toBeVisible();
    expect(view.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(false);
    await act(async () => { resolve({ status: 'ok', data: testDetail(), meta }); await refreshing; });
    jest.mocked(api.remove).mockResolvedValue({ status: 'ok', data: { status: 'removed', sessionId: SESSION_ID, sessionExerciseId: SECOND_ID }, meta });
    const detail = testDetail(); detail.exercises = [detail.exercises[0]]; jest.mocked(api.detail).mockResolvedValue({ status: 'ok', data: detail, meta });
    await act(async () => { await controller.remove(SECOND_ID); });
    expect(view.queryByText('Ejercicio quitado.')).toBeNull(); expect(view.queryByText('Comprobando operación…')).toBeNull();
    expect(view.queryByRole('button', { name: 'Comprobar sesión' })).toBeNull();
    expect(view.getByLabelText('Peso serie 1 de PRESS')).toBeVisible(); controller.dispose();
  });
  it('has only note/remove in the normal swipe and exposes discard only for meaningful pending changes', async () => {
    const { controller, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    expect(view.queryByTestId('swipe-PRESS-Resetear')).toBeNull(); expect(view.queryByTestId('swipe-PRESS-Descartar cambios')).toBeNull();
    expect(view.getByLabelText('Contraer PRESS').props.accessibilityActions.map((action: { name: string }) => action.name)).not.toContain('discard');
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '.');
    expect(view.getByTestId('swipe-PRESS-Descartar cambios', { includeHiddenElements: true })).toBeTruthy();
    expect(view.getByLabelText('Contraer PRESS').props.accessibilityActions.map((action: { name: string }) => action.name)).toContain('discard');
    controller.dispose();
  });
  it('keeps the held exercise attached to the finger across renders, suspends scrolling only while dragging and submits one drop', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    fireEvent.changeText(view.getByLabelText('Peso serie 1 de PRESS'), '.');
    act(() => controller.startRest(EXERCISE_ID)); const timer = controller.getTimer();
    for (const id of [EXERCISE_ID, SECOND_ID]) fireEvent(view.getByTestId(`drag-item-${id}`), 'layout', { nativeEvent: { layout: { height: 160 } } });
    // Unlike fireGestureHandler's complete event batch, emit separated native
    // phases so lift's React/controller updates finish BEFORE finger movement.
    const send = (state: number, oldState: number | undefined, translationY: number) => {
      const handlerTag = getByGestureTestId(`drag-exercise-header-${EXERCISE_ID}`).handlerTag;
      DeviceEventEmitter.emit(oldState === undefined ? 'onGestureHandlerEvent' : 'onGestureHandlerStateChange', {
        handlerTag, state, ...(oldState === undefined ? {} : { oldState }), translationY, translationX: 0, absoluteY: 100 + translationY,
        absoluteX: 100, x: 20, y: 20, velocityX: 0, velocityY: 0, numberOfPointers: 1,
      });
    };
    const gesture = getByGestureTestId(`drag-exercise-header-${EXERCISE_ID}`);
    afterHold(() => { act(() => send(State.BEGAN, State.UNDETERMINED, 0)); act(() => send(State.ACTIVE, State.BEGAN, 0)); });
    // Lift re-renders the screen; the header's recognizer must not be rebuilt.
    expect(getByGestureTestId(`drag-exercise-header-${EXERCISE_ID}`)).toBe(gesture);
    expect(mockSelection).toHaveBeenCalledTimes(1); expect(controller.getSnapshot().interaction).toBe('exercises');
    expect(view.UNSAFE_getByType(Animated.ScrollView).props.animatedProps.scrollEnabled).toBe(false);
    expect(api.reorder).not.toHaveBeenCalled(); expect(api.save).not.toHaveBeenCalled();
    act(() => send(State.ACTIVE, undefined, 90)); view.rerender(<Screen />);
    expect(StyleSheet.flatten(view.getByTestId(`drag-item-${EXERCISE_ID}`).props.style).transform[0]).toEqual({ translateY: 90 });
    act(() => send(State.ACTIVE, undefined, 120)); view.rerender(<Screen />);
    expect(StyleSheet.flatten(view.getByTestId(`drag-item-${EXERCISE_ID}`).props.style).transform[0]).toEqual({ translateY: 120 });
    expect(api.reorder).not.toHaveBeenCalled(); expect(api.detail).toHaveBeenCalledTimes(1); expect(mockSelection).toHaveBeenCalledTimes(1);
    act(() => send(State.END, State.ACTIVE, 120));
    await act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); });
    expect(api.reorder).toHaveBeenCalledTimes(1); expect(api.reorder).toHaveBeenCalledWith(expect.objectContaining({ orderedSessionExerciseIds: [SECOND_ID, EXERCISE_ID] }));
    expect(mockSelection).toHaveBeenCalledTimes(2); expect(controller.getSnapshot().interaction).toBeNull();
    expect(view.UNSAFE_getByType(Animated.ScrollView).props.animatedProps.scrollEnabled).toBe(true);
    expect(view.getByLabelText('Contraer PRESS')).toBeTruthy(); expect(view.getByLabelText('Peso serie 1 de PRESS').props.value).toBe('.');
    expect(controller.getTimer()).toBe(timer); expect(api.save).not.toHaveBeenCalled();
    controller.dispose();
  });
  it('leaves ordinary vertical scrolling enabled without lifting or sending a reorder', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    // Native recognition rejects movement before the 400ms hold. The parent
    // remains a normal scroll view; it is never globally disabled on press-in.
    act(() => fireGestureHandler(getByGestureTestId(`drag-exercise-header-${EXERCISE_ID}`), [
      { state: State.BEGAN, translationY: 0 }, { state: State.FAILED, translationY: 40 },
    ]));
    act(() => fireGestureHandler(getByGestureTestId('session-native-scroll'), [
      { state: State.BEGAN }, { state: State.ACTIVE }, { state: State.END },
    ]));
    expect(view.UNSAFE_getByType(Animated.ScrollView).props.animatedProps.scrollEnabled).toBe(true);
    expect(controller.getSnapshot().interaction).toBeNull(); expect(mockSelection).not.toHaveBeenCalled(); expect(api.reorder).not.toHaveBeenCalled(); controller.dispose();
  });
  it('keeps an early movement activation of the header pan as a scroll: no lift, no claim, no reorder', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    for (const id of [EXERCISE_ID, SECOND_ID]) fireEvent(view.getByTestId(`drag-item-${id}`), 'layout', { nativeEvent: { layout: { height: 160 } } });
    // iOS can activate the long-press pan from fast movement ~40ms after touch
    // down (observed on the Simulator). BEGAN and ACTIVE arrive in the same tick.
    act(() => fireGestureHandler(getByGestureTestId(`drag-exercise-header-${EXERCISE_ID}`), [
      { state: State.BEGAN }, { state: State.ACTIVE, translationY: -20 }, { state: State.ACTIVE, translationY: -200 }, { state: State.END, translationY: -200 },
    ]));
    await act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); });
    expect(mockSelection).not.toHaveBeenCalled(); expect(withSpring).not.toHaveBeenCalledWith(LIFT_SCALE, expect.any(Object));
    expect(controller.getSnapshot().interaction).toBeNull();
    expect(view.UNSAFE_getByType(Animated.ScrollView).props.animatedProps.scrollEnabled).toBe(true);
    expect(StyleSheet.flatten(view.getByTestId(`drag-item-${EXERCISE_ID}`).props.style).transform[0]).toEqual({ translateY: 0 });
    expect(api.reorder).not.toHaveBeenCalled(); controller.dispose();
  });
  it('offers cancellation in the header and keeps the list clear of the native tab bar', async () => {
    const { controller, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    expect(view.queryByRole('button', { name: 'Más opciones' })).toBeNull();
    const scroll = view.UNSAFE_getByType(Animated.ScrollView);
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom).toBe(spacing.xl + 83);
    expect(scroll.props.contentInsetAdjustmentBehavior).toBe('never');
    expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(view.queryByTestId('scroll-bottom-backdrop', { includeHiddenElements: true })).toBeNull();
    expect(StyleSheet.flatten(scroll.props.style)?.marginBottom).toBeUndefined();
    // The native tab bar owns the edge effect; measured rest height only keeps the last row reachable.
    act(() => view.UNSAFE_getByType(SessionRestClock).props.onHeightChange(140));
    const above = view.UNSAFE_getByType(Animated.ScrollView);
    expect(StyleSheet.flatten(above.props.style)?.marginBottom).toBeUndefined();
    expect(StyleSheet.flatten(above.props.contentContainerStyle).paddingBottom).toBe(spacing.xl + 140);
    act(() => { DeviceEventEmitter.emit('keyboardWillShow', { endCoordinates: { height: 300, screenY: 544 } }); });
    expect(StyleSheet.flatten(view.UNSAFE_getByType(Animated.ScrollView).props.contentContainerStyle).paddingBottom).toBe(spacing.xl + 83);
    expect(view.getByRole('button', { name: 'Cancelar entrenamiento' })).toBeEnabled(); controller.dispose();
  });
});

describe('native finish screen (M3.4-2)', () => {
  beforeEach(() => { mockReplace.mockReset(); mockNavigate.mockReset(); mockSetOptions.mockClear(); mockSelection.mockReset(); mockSuccess.mockReset(); mockTrigger.mockReset(); });
  afterEach(() => { jest.restoreAllMocks(); });
  const completedDetail = () => { const detail = testDetail(); detail.exercises[0].payload.sets[0].isCompleted = true; detail.exercises[0].payload.isCompleted = true;
    detail.session = { ...detail.session, status: 'completed', endedAt: '2026-09-30T13:05:00.000000+00:00',
      metadata: { ...detail.session.metadata, energyLevel: 4, painLevel: 0 } }; return detail; };
  async function completeSet(view: ReturnType<typeof render>, controller: ActiveSessionController) {
    fireEvent(view.getByRole('checkbox', { name: 'Serie 1 completada' }), 'accessibilityTap');
    await act(async () => { await controller.flush(EXERCISE_ID); });
  }
  it('finishes with the summary, then shows the post-workout base and the read-only completed session', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    await completeSet(view, controller);
    jest.mocked(api.detail).mockResolvedValue({ status: 'ok', data: completedDetail(), meta });
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' }));
    expect(view.queryByText('Quitar')).toBeNull(); // Re-tapping a value clears it; no extra control shifts the layout.
    expect(view.getByLabelText('320')).toBeTruthy(); expect(view.getByText('kg de volumen')).toBeTruthy();
    fireEvent.press(view.getByTestId('summary-energyLevel-4'));
    expect(view.queryByTestId('finish-details-toggle')).toBeNull(); // #473: every optional answer is already on the sheet.
    fireEvent(view.getByTestId('summary-painLevel-slider'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    fireEvent.press(view.getByTestId('summary-performanceLevel-3')); fireEvent.press(view.getByTestId('summary-performanceLevel-3'));
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Guardar entrenamiento' })); for (let i = 0; i < 40; i++) await Promise.resolve(); });
    expect(api.finish).toHaveBeenCalledTimes(1);
    expect(api.finish).toHaveBeenCalledWith({ metadata: { energyLevel: 4, performanceLevel: null, painLevel: 0, notes: null }, idempotencyKey: expect.any(String) });
    expect(mockTrigger.mock.calls.filter(([event]) => event === 'workoutComplete')).toHaveLength(1);
    expect(view.getByTestId('post-workout-screen')).toBeTruthy(); expect(view.getByText('Entrenamiento')).toBeTruthy(); expect(view.queryByText('Entrenamiento guardado')).toBeNull();
    const sheet = within(view.getByTestId('post-workout-screen'));
    expect(sheet.getByTestId('post-workout-line').props.accessibilityLabel).toMatch(/1 serie\b/);
    expect(sheet.getByLabelText('Energía: 4 de 5')).toBeTruthy(); expect(sheet.getByLabelText('Dolor: 0 de 10')).toBeTruthy();
    expect(sheet.queryByLabelText(/Rendimiento/)).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Ver sesión' }));
    expect(view.queryByTestId('post-workout-screen')).toBeNull(); expect(view.getByTestId('completed-session')).toBeTruthy();
    expect(view.queryByRole('button', { name: 'Finalizar entrenamiento' })).toBeNull(); expect(view.queryByLabelText('Peso serie 1 de PRESS')).toBeNull();
    expect(view.getByText(/40×8 kg/)).toBeTruthy();
    controller.dispose();
  });
  it('keeps null distinct from zero, clears selected scales and stages note edits locally', async () => {
    const detail = testDetail(); detail.exercises[0].payload.sets[0].isCompleted = true;
    const { controller, Screen } = fixture(detail); await controller.refresh(); const view = render(<Screen />);
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' }));
    expect(controller.getSnapshot().summary.energyLevel).toBeNull();
    fireEvent.press(view.getByTestId('summary-energyLevel-4')); expect(controller.getSnapshot().summary.energyLevel).toBe(4);
    fireEvent.press(view.getByTestId('summary-energyLevel-4')); expect(controller.getSnapshot().summary.energyLevel).toBeNull();
    // #473: no accordion. Performance, pain and the note's row are reachable without unfolding anything.
    expect(view.queryByText('Más detalles')).toBeNull();
    for (const field of ['summary-performanceLevel-3', 'summary-painLevel-slider', 'finish-open-note']) expect(view.getByTestId(field)).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Sin dolor' })); expect(controller.getSnapshot().summary.painLevel).toBe(0);
    fireEvent.press(view.getByRole('button', { name: 'Sin dolor' })); expect(controller.getSnapshot().summary.painLevel).toBeNull();
    fireEvent.press(view.getByTestId('finish-open-note')); fireEvent.changeText(view.getByTestId('finish-note-input'), 'Borrador');
    fireEvent.press(view.getByLabelText('Descartar edición de la nota')); expect(controller.getSnapshot().summary.notes).toBe('');
    fireEvent.press(view.getByTestId('finish-open-note')); fireEvent.changeText(view.getByTestId('finish-note-input'), 'Rodilla bien');
    fireEvent.press(view.getByLabelText('Guardar nota')); expect(controller.getSnapshot().summary.notes).toBe('Rodilla bien');
    expect(view.getByText('Rodilla bien')).toBeTruthy(); controller.dispose();
  });
  it('returns to the session without finishing when no set is checked and uses the existing discard confirmation', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = render(<Screen />);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' }));
    expect(view.getByTestId('finish-no-sets')).toBeTruthy(); expect(view.queryByRole('button', { name: 'Guardar entrenamiento' })).toBeNull();
    // No disabled questionnaire behind the explanation: only the way back and the discard (#449).
    expect(view.queryByTestId('summary-energyLevel-4', { includeHiddenElements: true })).toBeNull();
    expect(view.queryByTestId('finish-details-toggle', { includeHiddenElements: true })).toBeNull();
    fireEvent.press(view.getByRole('button', { name: '← Volver a la sesión' })); expect(view.queryByTestId('finish-session-sheet')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' }));
    fireEvent.press(view.getByRole('button', { name: 'Descartar entrenamiento' })); expect(alert).toHaveBeenCalled(); expect(api.finish).not.toHaveBeenCalled();
    controller.dispose();
  });
  it('routes Listo once after recovering a finish outside the sheet, with the receipt still on screen', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    await completeSet(view, controller);
    jest.mocked(api.finish).mockResolvedValueOnce({ status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } });
    await act(async () => { await controller.finish(); for (let i = 0; i < 40; i++) await Promise.resolve(); });
    expect(view.queryByTestId('post-workout-screen')).toBeNull();
    jest.mocked(api.detail).mockResolvedValue({ status: 'ok', data: completedDetail(), meta });
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Comprobar operación' })); for (let i = 0; i < 40; i++) await Promise.resolve(); });
    expect(jest.mocked(api.finish).mock.calls[1][0]).toEqual(jest.mocked(api.finish).mock.calls[0][0]);
    try {
      fireEvent.press(view.getByRole('button', { name: 'Listo' }));
      fireEvent.press(view.getByRole('button', { name: 'Listo' }));
      expect(view.getByTestId('post-workout-screen')).toBeTruthy();
      const cover = view.getByTestId('post-workout-exit-cover', { includeHiddenElements: true });
      expect(cover.children).toHaveLength(0);
      expect(StyleSheet.flatten(cover.props.style).backgroundColor).toBeTruthy();
      expect(mockHeaderOptions.headerShown).toBe(false);
      expect(mockReplace).not.toHaveBeenCalled();
      const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } };
      fireEvent(cover, 'layout', layout);
      fireEvent(cover, 'layout', layout);
      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith({ pathname: '/(tabs)/train', params: { fromWorkoutReceipt: '1' } });
      expect(mockNavigate).not.toHaveBeenCalled();
      expect(view.getByTestId('post-workout-screen')).toBeTruthy();
      expect(api.finish).toHaveBeenCalledTimes(2);
    } finally { controller.dispose(); }
  });
  it('keeps the finish-sheet receipt above the outgoing session until Training replaces it', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    await completeSet(view, controller);
    jest.mocked(api.detail).mockResolvedValue({ status: 'ok', data: completedDetail(), meta });
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' }));
    await act(async () => { await controller.finish(); for (let i = 0; i < 40; i++) await Promise.resolve(); });
    expect(view.getByTestId('post-workout-screen')).toBeTruthy();
    const modal = () => view.UNSAFE_getAllByType(Modal).find(node => node.props.presentationStyle === 'overFullScreen')!;
    expect(modal().props.animationType).toMatch(/^(slide|fade)$/);
    try {
      fireEvent.press(view.getByTestId('post-workout-done'));
      fireEvent.press(view.getByTestId('post-workout-done'));
      expect(view.getByTestId('post-workout-screen')).toBeTruthy();
      expect(modal().props).toMatchObject({ visible: true, animationType: 'none' });
      const cover = view.getByTestId('post-workout-exit-cover', { includeHiddenElements: true });
      expect(cover.children).toHaveLength(0);
      expect(mockHeaderOptions.headerShown).toBe(false);
      expect(mockReplace).not.toHaveBeenCalled();
      const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } };
      fireEvent(cover, 'layout', layout);
      fireEvent(cover, 'layout', layout);
      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith({ pathname: '/(tabs)/train', params: { fromWorkoutReceipt: '1' } });
      expect(view.getByTestId('post-workout-screen')).toBeTruthy();
      expect(api.finish).toHaveBeenCalledTimes(1);
    } finally { controller.dispose(); }
  });
  it('skips the Training index transition only for a receipt exit', () => {
    const view = render(<OwnlevelThemeProvider initialMode="light"><TrainLayout /></OwnlevelThemeProvider>);
    const index = view.UNSAFE_getAllByType(Stack.Screen).find(screen => screen.props.name === 'index')!;
    expect(index.props.options({ route: { params: { fromWorkoutReceipt: '1' } } })).toMatchObject({ animation: 'none' });
    expect(index.props.options({ route: {} }).animation).toBeUndefined();
  });
  it('records pain on an iOS-style slider: no default, values including 0, Sin dolor twice returns to unanswered', async () => {
    const { controller, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    await completeSet(view, controller);
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' }));
    const slider = view.getByTestId('summary-painLevel-slider');
    fireEvent(slider, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 328, height: 44 } } });
    await act(async () => { await Promise.resolve(); }); // RNGH applies handler updates in a microtask
    expect(controller.getSnapshot().summary.painLevel).toBeNull();
    // Track travel = 328 - 28 = 300pt → 30pt per step; the thumb center starts at 14pt.
    act(() => fireGestureHandler(getByGestureTestId('summary-painLevel-tap'), [{ state: State.BEGAN, x: 14 }, { state: State.ACTIVE, x: 14 }, { state: State.END, x: 14 }]));
    await act(async () => { await Promise.resolve(); });
    expect(controller.getSnapshot().summary.painLevel).toBe(0); expect(view.queryByText('0/10')).toBeNull();
    mockSelection.mockClear(); mockTrigger.mockClear();
    act(() => fireGestureHandler(getByGestureTestId('summary-painLevel-pan'), [{ state: State.BEGAN, x: 14 }, { state: State.ACTIVE, x: 104 }, { state: State.ACTIVE, x: 200 }, { state: State.END, x: 200 }]));
    expect(controller.getSnapshot().summary.painLevel).toBe(6); expect(mockTrigger.mock.calls).toEqual([['stepperChange']]);
    fireEvent.press(view.getByRole('button', { name: 'Sin dolor' })); expect(controller.getSnapshot().summary.painLevel).toBe(0);
    fireEvent.press(view.getByRole('button', { name: 'Sin dolor' })); expect(controller.getSnapshot().summary.painLevel).toBeNull();
    controller.dispose();
  });
  it('keeps an unknown finish outcome explicit and recovers it from the sheet with the same key', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />);
    await completeSet(view, controller);
    jest.mocked(api.finish).mockResolvedValueOnce({ status: 'unavailable', reason: 'network', meta: { ...meta, outcome: 'unavailable' } });
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' }));
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Guardar entrenamiento' })); for (let i = 0; i < 40; i++) await Promise.resolve(); });
    expect(view.getByText(/No pudimos confirmar si el entrenamiento se guardó/)).toBeTruthy();
    expect(view.queryByTestId('post-workout-screen')).toBeNull(); expect(mockTrigger).not.toHaveBeenCalledWith('workoutComplete');
    jest.mocked(api.detail).mockResolvedValue({ status: 'ok', data: completedDetail(), meta });
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Comprobar entrenamiento' })); for (let i = 0; i < 40; i++) await Promise.resolve(); });
    expect(jest.mocked(api.finish).mock.calls[1][0]).toEqual(jest.mocked(api.finish).mock.calls[0][0]);
    expect(view.getByTestId('post-workout-screen')).toBeTruthy(); controller.dispose();
  });
  it('opens an already completed session read-only without the active editor or a post-workout sheet', async () => {
    const { controller, Screen } = fixture(completedDetail()); await controller.refresh(); const view = render(<Screen />);
    expect(view.getByTestId('completed-session')).toBeTruthy(); expect(view.queryByText('SESIÓN FINALIZADA')).toBeNull();
    expect(mockSetOptions).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Sesión finalizada', headerRight: undefined }));
    expect(view.queryByTestId('post-workout-screen')).toBeNull(); expect(view.queryByRole('button', { name: 'Finalizar entrenamiento' })).toBeNull();
    expect(view.getByLabelText('Energía: 4 de 5')).toBeTruthy(); expect(view.getByLabelText('Dolor: 0 de 10')).toBeTruthy(); expect(view.queryByText('Rendimiento')).toBeNull();
    controller.dispose();
  });
  it('shows a discarded session as such, never as a fresh completion', async () => {
    const detail = completedDetail(); detail.session.status = 'discarded';
    const { controller, Screen } = fixture(detail); await controller.refresh(); const view = render(<Screen />);
    expect(view.getByTestId('discarded-session')).toBeTruthy(); expect(view.getByText('Esta sesión fue eliminada del historial. Se muestra sólo como referencia.')).toBeTruthy(); controller.dispose();
  });
});


describe('server-confirmed routine additions receipt', () => {
  it.each(['light', 'dark'] as const)('shows only confirmed additions in %s mode', mode => {
    const finished = { ...testFinished(), routineAdditions: [
      { sessionExerciseId: EXERCISE_ID, exerciseId: EXERCISE_ID, name: 'PRESS', outcome: 'added' as const },
      { sessionExerciseId: SECOND_ID, exerciseId: SECOND_ID, name: 'ROW', outcome: 'routine_unavailable' as const },
    ] };
    const view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}><OwnlevelThemeProvider initialMode={mode}><PostWorkoutScreen finished={finished} onHome={() => {}} onViewSession={() => {}} /></OwnlevelThemeProvider></SafeAreaProvider>);
    expect(view.getByText('PRESS se sumó a Sesión libre')).toBeTruthy();
    expect(view.queryByText(/ROW: no se sumó/)).toBeNull();
  });
});

// #462/#473: a feelings server in memory. Counts every read and write, and the bytes each write sends.
function feelingsServer() {
  let server: FeelingsResponse = { contractVersion: 'training-feelings/1', sessionId: SESSION_ID, sessionStatus: 'in_progress', sessionUpdatedAt: '2026-09-30T12:00:00.000000+00:00', endedAt: null, revision: 0, values: {} };
  const reads: number[] = [], writes: FeelingsInput[] = [];
  let next: 'ok' | 'unavailable' | 'conflict' = 'ok';
  const port: FeelingsPort = {
    read: async () => { reads.push(1); return { status: 'ok', data: structuredClone(server) }; },
    write: async input => {
      writes.push(structuredClone(input));
      if (next === 'unavailable') return { status: 'unavailable' };
      if (next === 'conflict' || input.expectedRevision !== server.revision) return { status: 'conflict' };
      const values: FeelingsResponse['values'] = { ...server.values };
      for (const [key, change] of Object.entries(input.patch)) {
        if (!change || change.op === 'clear') delete values[key as keyof typeof values];
        else values[key as keyof typeof values] = { value: change.value, instrumentVersion: change.instrumentVersion, declaredMoment: change.declaredMoment, declaredAt: change.declaredAt,
          capturedAt: change.capturedAt, source: change.source, receivedAt: change.capturedAt, temporalQuality: 'unverified_client_clock' } as never;
      }
      const finishing = input.operation === 'finish';
      server = { ...server, revision: server.revision + 1, values, ...(finishing ? { sessionStatus: 'completed', endedAt: '2026-09-30T13:05:00.000000+00:00' } : {}) };
      return finishing ? { status: 'ok', data: structuredClone(server), finished: { ...testFinished({ energyLevel: null, performanceLevel: input.metadata.performanceLevel ?? null,
        painLevel: input.metadata.painLevel ?? null, notes: input.metadata.notes ?? null }), endedAt: server.endedAt!, sessionUpdatedAt: server.sessionUpdatedAt, routineAdditions: [] } } : { status: 'ok', data: structuredClone(server) };
    },
  };
  return { port, reads, writes, bytes: () => writes.reduce((sum, input) => sum + JSON.stringify(input).length, 0), fail: () => { next = 'unavailable'; }, conflict: () => { next = 'conflict'; }, recover: () => { next = 'ok'; } };
}
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };

describe('feelings capture at start and finish (#462, #473)', () => {
  beforeEach(() => { mockHeaderOptions = {}; mockReplace.mockReset(); mockSelection.mockReset(); mockTrigger.mockReset(); });
  afterEach(() => { jest.restoreAllMocks(); });
  it('measures reads, writes and bytes of a full pre + finish capture', async () => {
    const remote = feelingsServer();
    const { controller, api, Screen } = fixture(testDetail(), remote.port); await controller.refresh(); await act(settle);
    const view = renderWithPressOpen(<Screen />); await act(settle);
    fireEvent.press(view.getByRole('button', { name: 'Sensaciones al empezar' }));
    await act(async () => { fireEvent.press(view.getByLabelText('Energía: Alta, 4 de 5')); await settle(); });
    await act(async () => { fireEvent.press(view.getByLabelText('Fatiga: Poca, 2 de 5')); await settle(); });
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Guardar sensaciones' })); await settle(); });
    fireEvent(view.getByRole('checkbox', { name: 'Serie 1 completada' }), 'accessibilityTap');
    await act(async () => { await controller.flush(EXERCISE_ID); });
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' })); await act(settle);
    await act(async () => { fireEvent.press(view.getByLabelText('Energía: Media, 3 de 5')); await settle(); });
    const toggle = view.queryByTestId('finish-details-toggle'); if (toggle) fireEvent.press(toggle); // Only before #473, to measure both versions alike.
    fireEvent.press(view.getByTestId('summary-performanceLevel-3'));
    fireEvent.press(view.getByRole('button', { name: 'Sin dolor' }));
    fireEvent.press(view.getByTestId('finish-open-note')); fireEvent.changeText(view.getByTestId('finish-note-input'), 'Bien');
    fireEvent.press(view.getByLabelText('Guardar nota'));
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Guardar entrenamiento' })); await settle(); });
    const usage = { detailGets: jest.mocked(api.detail).mock.calls.length, feelingsReads: remote.reads.length, feelingsWrites: remote.writes.length,
      finishCalls: jest.mocked(api.finish).mock.calls.length, saves: jest.mocked(api.save).mock.calls.length + jest.mocked(api.sync).mock.calls.length, bytes: remote.bytes() };
    console.log('USAGE', JSON.stringify(usage));
    await waitFor(() => expect(view.getByTestId('post-workout-screen')).toBeTruthy());
    expect(remote.writes.map(input => input.operation)).toEqual(['save', 'finish']);
    controller.dispose();
  });
  const stepTicks = () => mockTrigger.mock.calls.filter(([event]) => event === 'stepperChange').length;
  const doneTicks = () => mockTrigger.mock.calls.filter(([event]) => event === 'workoutComplete').length;
  async function openFinish(remote = feelingsServer(), complete = true) {
    const made = fixture(testDetail(), remote.port); await made.controller.refresh(); await act(settle);
    const view = renderWithPressOpen(<made.Screen />); await act(settle);
    if (complete) { fireEvent(view.getByRole('checkbox', { name: 'Serie 1 completada' }), 'accessibilityTap'); await act(async () => { await made.controller.flush(EXERCISE_ID); }); }
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' })); await act(settle);
    mockTrigger.mockClear();
    return { ...made, view, remote, sheet: within(view.getByTestId('finish-session-sheet')) };
  }
  it('shows the five optional answers at once and finishes with a partial answer, one tick for it and one success', async () => {
    const { controller, view, remote, sheet } = await openFinish();
    expect(sheet.queryByText('Más detalles')).toBeNull(); expect(sheet.queryByTestId('finish-details-toggle')).toBeNull();
    expect(sheet.getByText('Al terminar')).toBeTruthy();
    for (const id of ['summary-energyPost-1', 'summary-fatiguePost-1', 'summary-performanceLevel-1', 'summary-painLevel-slider', 'finish-open-note']) expect(sheet.getByTestId(id)).toBeTruthy();
    expect(sheet.getByLabelText('Energía, al terminar, opcional')).toBeTruthy(); expect(sheet.getByLabelText('Agregar una nota, opcional')).toBeTruthy();
    expect(view.getByRole('button', { name: 'Guardar entrenamiento' })).toBeEnabled();
    // Saving is the only action below; the ✕ is the way back (#1015).
    expect(within(view.getByTestId('finish-floating-controls')).getAllByRole('button')).toHaveLength(1); expect(view.queryByText('Seguir entrenando')).toBeNull();
    await act(async () => { fireEvent.press(sheet.getByLabelText('Energía: Alta, 4 de 5')); await settle(); });
    expect(stepTicks()).toBe(1);
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Guardar entrenamiento' })); await settle(); });
    const finish = remote.writes.filter(input => input.operation === 'finish');
    expect(finish).toHaveLength(1); expect(Object.keys(finish[0].patch)).toEqual(['energyPost']); // Never the start answer, never a default.
    expect(finish[0]).toMatchObject({ metadata: {} });
    await waitFor(() => expect(view.getByTestId('post-workout-screen')).toBeTruthy());
    expect(stepTicks()).toBe(1); expect(doneTicks()).toBe(1); controller.dispose(); // Saving adds no selection tick; the success stays FinishSaveAnimation's, once.
  });
  it('records every field, keeps pain unanswered apart from 0, stages the note and never doubles a tick', async () => {
    const { controller, view, remote, sheet } = await openFinish();
    const pain = () => view.getByTestId('summary-painLevel-slider');
    expect(pain().props.accessibilityValue).toEqual({ text: 'Sin responder' }); expect(controller.getSnapshot().summary.painLevel).toBeNull();
    await act(async () => { fireEvent.press(sheet.getByLabelText('Energía: Media, 3 de 5')); await settle(); });
    await act(async () => { fireEvent.press(sheet.getByLabelText('Fatiga: Poca, 2 de 5')); await settle(); });
    fireEvent.press(view.getByTestId('summary-performanceLevel-4'));
    fireEvent.press(view.getByRole('button', { name: 'Sin dolor' }));
    expect(controller.getSnapshot().summary.painLevel).toBe(0); expect(pain().props.accessibilityValue).toEqual({ min: 0, max: 10, now: 0 });
    fireEvent(pain(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } }); // Already 0: not a change, no tick.
    expect(stepTicks()).toBe(4);
    fireEvent.press(view.getByTestId('finish-open-note')); fireEvent.changeText(view.getByTestId('finish-note-input'), 'Borrador');
    fireEvent.press(view.getByLabelText('Descartar edición de la nota'));
    expect(controller.getSnapshot().summary.notes).toBe(''); expect(stepTicks()).toBe(4);
    fireEvent.press(view.getByTestId('finish-open-note')); expect(view.getByTestId('finish-note-input').props.value).toBe('');
    fireEvent.changeText(view.getByTestId('finish-note-input'), 'Rodilla bien'); fireEvent.press(view.getByLabelText('Guardar nota'));
    expect(controller.getSnapshot().summary.notes).toBe('Rodilla bien'); expect(stepTicks()).toBe(5);
    fireEvent.press(view.getByLabelText('Editar nota: Rodilla bien')); fireEvent.press(view.getByLabelText('Guardar nota')); expect(stepTicks()).toBe(5);
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Guardar entrenamiento' })); await settle(); });
    const finish = remote.writes.filter(input => input.operation === 'finish');
    expect(finish).toHaveLength(1);
    expect(finish[0]).toMatchObject({ metadata: { performanceLevel: 4, painLevel: 0, notes: 'Rodilla bien' },
      patch: { energyPost: expect.objectContaining({ op: 'set', value: 3 }), fatiguePost: expect.objectContaining({ op: 'set', value: 2 }) } });
    await waitFor(() => expect(view.getByTestId('post-workout-screen')).toBeTruthy());
    expect(stepTicks()).toBe(5); expect(doneTicks()).toBe(1); controller.dispose();
  });
  it('keeps an uncertain finish recoverable and confirms it exactly once with the same operation', async () => {
    const { controller, view, remote, sheet } = await openFinish();
    await act(async () => { fireEvent.press(sheet.getByLabelText('Fatiga: Mucha, 4 de 5')); await settle(); });
    remote.fail();
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Guardar entrenamiento' })); await settle(); });
    expect(view.getByText(/No pudimos confirmar si el entrenamiento se guardó/)).toBeTruthy();
    expect(view.queryByTestId('post-workout-screen')).toBeNull(); expect(doneTicks()).toBe(0);
    remote.recover();
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Comprobar entrenamiento' })); await settle(); });
    const finish = remote.writes.filter(input => input.operation === 'finish');
    expect(finish).toHaveLength(2); expect(finish[1]).toEqual(finish[0]); // The same key and body: the server applies it once.
    await waitFor(() => expect(view.getByTestId('post-workout-screen')).toBeTruthy()); expect(doneTicks()).toBe(1); controller.dispose();
  });
  it('sends an unsent start answer with the finish without showing it as the finishing one', async () => {
    const remote = feelingsServer();
    const made = fixture(testDetail(), remote.port); await made.controller.refresh(); await act(settle);
    const view = renderWithPressOpen(<made.Screen />); await act(settle);
    fireEvent.press(view.getByRole('button', { name: 'Sensaciones al empezar' }));
    await act(async () => { fireEvent.press(view.getByLabelText('Energía: Baja, 2 de 5')); await settle(); });
    fireEvent(view.getByRole('checkbox', { name: 'Serie 1 completada' }), 'accessibilityTap'); await act(async () => { await made.controller.flush(EXERCISE_ID); });
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' })); await act(settle);
    const sheet = within(view.getByTestId('finish-session-sheet'));
    expect(sheet.getAllByRole('radio').every(radio => radio.props.accessibilityState.selected === false)).toBe(true);
    expect(sheet.getByText('Tus respuestas de al empezar sin guardar también se guardan con el entrenamiento.')).toBeTruthy();
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Guardar entrenamiento' })); await settle(); });
    expect(remote.writes).toHaveLength(1); expect(Object.keys(remote.writes[0].patch)).toEqual(['energyPre']); made.controller.dispose();
  });
  it('the ✕ goes back to the session and keeps every answer and the note, with nothing finished (#1015)', async () => {
    const { controller, view, remote } = await openFinish();
    await act(async () => { fireEvent.press(view.getByLabelText('Energía: Alta, 4 de 5')); await settle(); });
    fireEvent.press(view.getByRole('button', { name: 'Sin dolor' }));
    fireEvent.press(view.getByTestId('finish-open-note')); fireEvent.changeText(view.getByTestId('finish-note-input'), 'Rodilla bien'); fireEvent.press(view.getByLabelText('Guardar nota'));
    fireEvent.press(view.getByRole('button', { name: 'Cerrar y volver a la sesión' })); expect(view.queryByTestId('finish-session-sheet')).toBeNull();
    expect(remote.writes.filter(input => input.operation === 'finish')).toHaveLength(0); expect(controller.getSnapshot().finished).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' })); await act(settle);
    expect(view.getByText('Rodilla bien')).toBeTruthy(); expect(controller.getSnapshot().summary.painLevel).toBe(0);
    expect(view.getByText(/· Alta/)).toBeTruthy(); controller.dispose();
  });
  it('the header floats over the scroll, which starts below its measured height, and blurs only once content passes under it (#1015)', async () => {
    const rn = jest.requireActual<typeof import('react-native')>('react-native');
    const dims = jest.spyOn(rn, 'useWindowDimensions').mockReturnValue({ width: 393, height: 852, scale: 3, fontScale: 1 });
    const { controller, view, Screen } = await openFinish();
    const header = view.getByTestId('finish-header');
    expect(within(header).getByRole('header')).toHaveTextContent('Finalizar entrenamiento');
    fireEvent(header, 'layout', { nativeEvent: { layout: { height: 140 } } });
    expect(StyleSheet.flatten(view.getByTestId('finish-scroll').props.contentContainerStyle).paddingTop).toBe(140);
    const edge = () => StyleSheet.flatten(view.getByTestId('finish-edge').props.style).opacity;
    expect(edge()).toBe(0);
    fireEvent.scroll(view.getByTestId('finish-scroll'), { nativeEvent: { contentOffset: { y: 40 } } }); view.rerender(<Screen />);
    expect(edge()).toBe(1);
    // Large text: only the ✕ stays on top; the title takes the whole width and scrolls with the rest.
    dims.mockReturnValue({ width: 393, height: 852, scale: 3, fontScale: 2 }); view.rerender(<Screen />);
    expect(within(view.getByTestId('finish-header')).queryByRole('header')).toBeNull();
    expect(within(view.getByTestId('finish-scroll')).getByRole('header', { name: 'Finalizar entrenamiento' })).toBeTruthy();
    dims.mockRestore(); controller.dispose();
  });
  it('without a completed set shows no questionnaire, only the explanation, the way back and the discard', async () => {
    const { controller, view, remote } = await openFinish(feelingsServer(), false);
    const sheet = within(view.getByTestId('finish-session-sheet'));
    expect(sheet.getByTestId('finish-no-sets')).toBeTruthy();
    for (const id of ['summary-energyPost-1', 'summary-performanceLevel-1', 'summary-painLevel-slider', 'finish-open-note']) expect(sheet.queryByTestId(id, { includeHiddenElements: true })).toBeNull();
    expect(sheet.queryByText('Al terminar', { includeHiddenElements: true })).toBeNull();
    expect(view.queryByRole('button', { name: 'Guardar entrenamiento' })).toBeNull();
    expect(view.getByRole('button', { name: '← Volver a la sesión' })).toBeTruthy(); expect(view.getByRole('button', { name: 'Descartar entrenamiento' })).toBeTruthy();
    expect(remote.writes).toHaveLength(0); controller.dispose();
  });
  it('edits the note in its own sheet: autofocus, keyboard avoidance and the finish sheet kept above the home indicator', async () => {
    const { controller, view } = await openFinish();
    // The actions float over the scroll (#801): they carry the home-indicator inset and the content reserves their measured height.
    const controls = view.getByTestId('finish-floating-controls');
    expect(StyleSheet.flatten(controls.props.style)).toMatchObject({ position: 'absolute', bottom: 0, paddingBottom: 83 });
    fireEvent(controls, 'layout', { nativeEvent: { layout: { height: 207 } } });
    expect(StyleSheet.flatten(view.getByTestId('finish-scroll').props.contentContainerStyle).paddingBottom).toBe(207);
    fireEvent.press(view.getByTestId('finish-open-note'));
    expect(view.getByTestId('finish-note-input').props.autoFocus).toBe(true);
    expect(view.UNSAFE_getAllByType(KeyboardAvoidingView).find(node => node.props.testID === 'finish-note-keyboard')?.props.behavior).toBe('padding');
    controller.dispose();
  });
  it('keeps older servers on their single energy answer, with the other fields also visible without unfolding', async () => {
    const detail = testDetail(); detail.exercises[0].payload.sets[0].isCompleted = true;
    const { controller, Screen } = fixture(detail); await controller.refresh(); const view = render(<Screen />);
    fireEvent.press(view.getByRole('button', { name: 'Finalizar entrenamiento' }));
    expect(view.queryByText('Al terminar')).toBeNull(); expect(view.queryByText('Más detalles')).toBeNull();
    for (const id of ['summary-energyLevel-1', 'summary-performanceLevel-1', 'summary-painLevel-slider', 'finish-open-note']) expect(view.getByTestId(id)).toBeTruthy();
    fireEvent.press(view.getByTestId('summary-energyLevel-4')); fireEvent.press(view.getByTestId('summary-energyLevel-4'));
    expect(controller.getSnapshot().summary.energyLevel).toBeNull(); expect(stepTicks()).toBe(2); controller.dispose();
  });
});

/** #537 · Synthetic sets only: one warm-up before two working sets. */
function kindDetail(kinds = true) {
  const detail = testDetail();
  const sets = [20, 60, 60].map((kg, index) => ({ setNumber: index + 1, targetReps: 10, targetWeightKg: kg, targetRir: null, actualReps: null, actualWeightKg: null,
    isCompleted: false, notes: null, ...(kinds ? { setKind: index === 0 ? 'warmup' as const : 'work' as const } : {}) }));
  detail.exercises[0] = { ...detail.exercises[0]!, payload: { ...detail.exercises[0]!.payload, sets } };
  return detail;
}
const ordinals = (view: ReturnType<typeof render>) => view.getAllByTestId(/^set-ordinal-/).map(node => String(node.props.children));
describe('#537 · calentamiento en la sesión activa', () => {
  beforeEach(() => { mockHeaderOptions = {}; mockSelection.mockReset(); mockTrigger.mockReset(); });
  afterEach(() => { jest.restoreAllMocks(); });
  it('#994: the range reads next to the pending working set, never on a warm-up, and changes no value', async () => {
    const detail = kindDetail(); detail.exercises[0] = { ...detail.exercises[0]!, repsRangeSnapshot: { min: 8, max: 12 } };
    const { controller, Screen } = fixture(detail); await controller.refresh();
    const view = renderWithPressOpen(<Screen />); await act(async () => {});
    expect(view.getByText('Calentamiento')).toBeTruthy(); expect(view.queryByText(/8–12/)).toBeNull();
    fireEvent(view.getByRole('checkbox', { name: 'Calentamiento completada' }), 'accessibilityTap'); await act(async () => {});
    expect(view.getByText('Serie 1 de 2 · 8–12 reps')).toBeTruthy(); expect(view.getByLabelText('Serie 1 de 2 · 8 a 12 reps')).toBeTruthy();
    expect(controller.getExercise(detail.exercises[0]!.id)!.draft.sets.map(set => set.actualReps)).toEqual(['10', '', '']);
  });
  it('a warm-up shows «C» and «Serie x de y» counts working sets only', async () => {
    const { controller, Screen } = fixture(kindDetail()); await controller.refresh();
    const view = renderWithPressOpen(<Screen />); await act(async () => {});
    expect(ordinals(view).slice(0, 3)).toEqual(['C', '1', '2']);
    expect(view.getByText('Calentamiento')).toBeTruthy();
    expect(view.getByRole('checkbox', { name: 'Calentamiento completada' })).toBeTruthy();
    fireEvent(view.getByRole('checkbox', { name: 'Calentamiento completada' }), 'accessibilityTap'); await act(async () => {});
    expect(view.getByText('Serie 1 de 2')).toBeTruthy();
  });
  it('marking from the row changes only that set\'s kind; values and order stay', async () => {
    const { controller, Screen } = fixture(kindDetail()); await controller.refresh();
    const view = renderWithPressOpen(<Screen />); await act(async () => {});
    const before = controller.getExercise(EXERCISE_ID)!.draft.sets.map(({ setKind: _kind, ...set }) => set);
    fireEvent(view.getByRole('button', { name: 'Mover calentamiento' }), 'accessibilityAction', { nativeEvent: { actionName: 'kind' } }); await act(async () => {});
    const sets = controller.getExercise(EXERCISE_ID)!.draft.sets;
    expect(sets.map(set => set.setKind)).toEqual(['work', 'work', 'work']);
    expect(sets.map(({ setKind: _kind, ...set }) => set)).toEqual(before);
    expect(ordinals(view).slice(0, 3)).toEqual(['1', '2', '3']);
  });
  it('an older server without kinds shows numbers and offers no kind action', async () => {
    const { controller, Screen } = fixture(kindDetail(false)); await controller.refresh();
    const view = renderWithPressOpen(<Screen />); await act(async () => {});
    expect(ordinals(view).slice(0, 3)).toEqual(['1', '2', '3']);
    const actions = view.getByRole('button', { name: 'Mover serie 1' }).props.accessibilityActions as { name: string }[];
    expect(actions.map(action => action.name)).not.toContain('kind');
  });
});

function timedDetail() {
  const detail = testDetail();
  const sets = [1, 2].map(setNumber => ({ setNumber, targetReps: 1, targetWeightKg: 60, targetRir: null, actualReps: null, actualWeightKg: null, isCompleted: false, notes: null }));
  detail.exercises[0] = { ...detail.exercises[0]!, weightModeSnapshot: 'Tiempo (segundos)', payload: { ...detail.exercises[0]!.payload, sets } };
  return detail;
}
/** One pending set of PRESS with nothing typed; `target` is its plan. */
function emptyDetail(target: { targetReps: number | null; targetWeightKg: number | null }, mode = 'Peso total') {
  const detail = testDetail();
  detail.exercises[0] = { ...detail.exercises[0]!, weightModeSnapshot: mode, payload: { ...detail.exercises[0]!.payload,
    sets: [{ setNumber: 1, ...target, targetRir: null, actualReps: null, actualWeightKg: null, isCompleted: false, notes: null }] } };
  return detail;
}
describe('Entrenamiento 2.0 D2 · completar con un toque', () => {
  beforeEach(() => { mockHeaderOptions = {}; mockSelection.mockReset(); mockTrigger.mockReset(); });
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
  const check = (view: ReturnType<typeof render>) => view.getByRole('checkbox', { name: 'Serie 1 completada' });
  const open = async (detail: SessionDetailDto) => {
    const setup = fixture(detail); await setup.controller.refresh(); const view = renderWithPressOpen(<setup.Screen />); await act(async () => {});
    return { ...setup, view, set: () => setup.controller.getExercise(EXERCISE_ID)!.draft.sets[0]!, load: () => view.getByLabelText(/^(Peso|Segundos) serie 1 de PRESS$/), reps: () => view.getByLabelText('Reps serie 1 de PRESS') };
  };
  it.each<[string, ReturnType<typeof emptyDetail>, { load?: string; reps?: string }, { load: string; reps: string }, string]>([
    ['nothing typed: the plan', emptyDetail({ targetReps: 8, targetWeightKg: 62.5 }), {}, { load: '62,5', reps: '8' }, 'Guarda 62,5 kg por 8 reps'],
    ['reps typed, load empty', emptyDetail({ targetReps: 8, targetWeightKg: 60 }), { reps: '6' }, { load: '60', reps: '6' }, 'Guarda 60 kg por 6 reps'],
    ['all typed: the plan is ignored', emptyDetail({ targetReps: 8, targetWeightKg: 60 }), { load: '55', reps: '9' }, { load: '55', reps: '9' }, 'Guarda 55 kg por 9 reps'],
    ['reps with no load at all', emptyDetail({ targetReps: 8, targetWeightKg: null }), {}, { load: '', reps: '8' }, 'Guarda 8 reps'],
    ['bodyweight', emptyDetail({ targetReps: 12, targetWeightKg: null }, 'Peso corporal'), {}, { load: '', reps: '12' }, 'Guarda 12 reps'],
    ['time', emptyDetail({ targetReps: 1, targetWeightKg: 45 }, 'Tiempo (segundos)'), {}, { load: '45', reps: '1' }, 'Guarda 45 segundos por 1 rep'],
  ])('%s: saves exactly what the row shows', async (_name, detail, typed, expected, hint) => {
    const { controller, api, view, set, load, reps } = await open(detail);
    if (typed.load) fireEvent.changeText(load(), typed.load);
    if (typed.reps) fireEvent.changeText(reps(), typed.reps);
    const shown = (input: ReturnType<typeof load>) => input.props.value || (input.props.placeholder === '—' ? '' : input.props.placeholder);
    expect({ load: shown(load()), reps: shown(reps()) }).toEqual(expected);
    expect(check(view).props.accessibilityHint).toBe(hint);
    // A planned value never looks like a typed one, not even without the tone.
    expect(StyleSheet.flatten(reps().props.style).fontWeight).toBe(typed.reps ? '600' : '400');
    expect(set()).toMatchObject({ actualWeightKg: typed.load ?? '', actualReps: typed.reps ?? '', isCompleted: false });
    fireEvent(check(view), 'accessibilityTap'); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(set()).toMatchObject({ actualWeightKg: expected.load, actualReps: expected.reps, isCompleted: true });
    expect(jest.mocked(api.save).mock.calls.at(-1)![2].sets[0]).toMatchObject({ isCompleted: true, actualReps: Number(expected.reps),
      actualWeightKg: expected.load ? Number(expected.load.replace(',', '.')) : null });
    controller.dispose();
  });
  it.each([['no plan and nothing typed', null], ['a planned load without reps', 60]])('%s: the tap saves nothing and opens the reps', async (_name, targetWeightKg) => {
    const { controller, api, view, set } = await open(emptyDetail({ targetReps: null, targetWeightKg }));
    const focus = jest.spyOn(TextInput.State, 'focusTextInput').mockImplementation(() => undefined);
    expect(check(view).props.accessibilityHint).toBe('Faltan las reps. Abre el campo');
    const input = view.UNSAFE_getAllByType(TextInput).find(node => node.props.accessibilityLabel === 'Reps serie 1 de PRESS')!;
    const focused = jest.spyOn(input.instance ?? {}, 'focus' as never);
    fireEvent(check(view), 'accessibilityTap'); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(focus.mock.calls.length + focused.mock.calls.length).toBeGreaterThan(0);
    expect(set()).toMatchObject({ actualReps: '', actualWeightKg: '', isCompleted: false }); expect(api.save).not.toHaveBeenCalled(); controller.dispose();
  });
  it('responds on the tap, also with planned values, and undoing keeps what was saved', async () => {
    const { controller, api, view, set } = await open(emptyDetail({ targetReps: 8, targetWeightKg: 60 }));
    let confirm!: () => void;
    jest.mocked(api.save).mockReturnValueOnce(new Promise(resolve => { confirm = () => resolve({ status: 'ok', data: { sessionExerciseId: EXERCISE_ID, updatedAt: NEXT_VERSION }, meta }); }));
    fireEvent(check(view), 'accessibilityTap'); await act(async () => {});
    expect(mockTrigger.mock.calls).toEqual([['setComplete']]);
    await act(async () => { confirm(); await controller.flush(EXERCISE_ID); });
    expect(mockTrigger.mock.calls).toEqual([['setComplete']]);
    fireEvent(check(view), 'accessibilityTap'); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(set()).toMatchObject({ actualReps: '8', actualWeightKg: '60', isCompleted: false }); expect(mockTrigger).toHaveBeenCalledTimes(1); controller.dispose();
  });
  it('with its stopwatch running, the tap records the time run and never the planned one', async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    const { controller, view, set, load } = await open(emptyDetail({ targetReps: 1, targetWeightKg: 60 }, 'Tiempo (segundos)'));
    fireEvent.press(view.getByRole('button', { name: 'Iniciar cronómetro de serie 1' })); await act(async () => {});
    expect(load().props.placeholder).toBe('—'); expect(check(view).props.accessibilityHint).toBe('Guarda el tiempo del cronómetro por 1 rep');
    act(() => { jest.advanceTimersByTime(20_000); });
    fireEvent(check(view), 'accessibilityTap'); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(set()).toMatchObject({ actualWeightKg: '20', actualReps: '1', isCompleted: true }); expect(controller.getStopwatch()).toBeNull(); controller.dispose();
  });
});
describe('#645 · cronómetro de una serie por tiempo', () => {
  beforeEach(() => { mockHeaderOptions = {}; mockSelection.mockReset(); mockTrigger.mockReset(); });
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
  it('an exercise measured in time reads SEG and keeps its stopwatch column', async () => {
    const { controller, Screen } = fixture(timedDetail()); await controller.refresh();
    const view = renderWithPressOpen(<Screen />); await act(async () => {});
    expect(view.getAllByText('SEG', { includeHiddenElements: true }).length).toBeGreaterThan(0);
    expect(view.getAllByLabelText('Cronómetro', { includeHiddenElements: true }).length).toBeGreaterThan(0);
    expect(view.getByRole('button', { name: 'Iniciar cronómetro de serie 1' })).toBeTruthy();
    expect(view.getByLabelText('Segundos serie 1 de PRESS')).toBeTruthy();
  });
  it('Iniciar counts up; Parar records the seconds and completes the set; only one runs', async () => {
    jest.useFakeTimers({ now: 1_000_000 });
    const { controller, Screen } = fixture(timedDetail()); await controller.refresh();
    const view = renderWithPressOpen(<Screen />); await act(async () => {});
    fireEvent.press(view.getByRole('button', { name: 'Iniciar cronómetro de serie 1' })); await act(async () => {});
    expect(view.getByRole('button', { name: 'Iniciar cronómetro de serie 2' }).props.accessibilityState).toMatchObject({ disabled: true });
    act(() => { jest.advanceTimersByTime(45_000); });
    const stop = view.getByRole('button', { name: 'Parar cronómetro de serie 1: 0:45' });
    fireEvent.press(stop); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(controller.getExercise(EXERCISE_ID)!.draft.sets[0]).toMatchObject({ actualWeightKg: '45', isCompleted: true });
    expect(mockTrigger).toHaveBeenCalledWith('setComplete');
    expect(view.getByRole('button', { name: 'Iniciar cronómetro de serie 2' }).props.accessibilityState).toMatchObject({ disabled: false });
  });
  it('−/+ step a timed set by 5 seconds (#814, 13)', async () => {
    const { controller, Screen } = fixture(timedDetail()); await controller.refresh();
    const view = renderWithPressOpen(<Screen />); await act(async () => {});
    fireEvent.changeText(view.getByLabelText('Segundos serie 1 de PRESS'), '40');
    fireEvent.press(view.getByRole('button', { name: 'Sumar 5 s a segundos de serie 1' }));
    expect(view.getByLabelText('Segundos serie 1 de PRESS').props.value).toBe('45'); controller.dispose();
  });
  it('a weight exercise keeps the KG column and has no stopwatch or RIR', async () => {
    const { controller, Screen } = fixture(); await controller.refresh();
    const view = renderWithPressOpen(<Screen />); await act(async () => {});
    expect(view.queryByRole('button', { name: /cronómetro/ })).toBeNull(); expect(view.getAllByText('KG', { includeHiddenElements: true }).length).toBeGreaterThan(0);
    expect(view.queryByText('RIR', { includeHiddenElements: true })).toBeNull();
  });
  it('a free bar in kg offers its plates, a machine or another unit does not, and looking writes nothing', async () => {
    const { controller, api, Screen } = fixture(); await controller.refresh(); const view = renderWithPressOpen(<Screen />); await act(async () => {});
    fireEvent.press(view.getByRole('button', { name: 'Discos para 40 kg, Configurar' }));
    expect(view.getByText('Tu equipo')).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Cerrar discos' })); await act(async () => { await controller.flush(EXERCISE_ID); });
    expect(controller.getExercise(EXERCISE_ID)!.dirty).toBe(false); expect(api.save).not.toHaveBeenCalled();
    view.unmount(); controller.dispose();
    for (const change of [{ implementSnapshot: 'Máquina' }, { weightModeSnapshot: 'Lingotes (no kg)' }]) {
      const detail = testDetail(); Object.assign(detail.exercises[0], change);
      const other = fixture(detail); await other.controller.refresh(); const shown = renderWithPressOpen(<other.Screen />); await act(async () => {});
      expect(shown.queryByTestId('session-plates')).toBeNull(); shown.unmount(); other.controller.dispose();
    }
  });
});
