/** #815 end to end on iOS: the real wheels, the real sheet and the real write controller. Only the API is faked. */
import { act, fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { useSyncExternalStore, type ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import { nutritionFixture } from './day-fixture.test-helper';
import { DayWriteController, type DayWriteApi } from './day-write-controller';
import { DayWriteRepository } from './day-write-storage';
import type { NutritionStoragePort } from './intent-repository';
import { EMPTY_ROW } from './metric-duration.ios';
import { MetricEntrySheet } from './metric-entry-sheet';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), triggerHaptic: jest.fn() }));
jest.mock('expo', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ...jest.requireActual<object>('expo'), requireNativeView: (_module: string, name: string) => function NativeView({ children, ...props }: { children?: ReactNode }) {
    return <View {...props} testID={`native-${name}`}>{children}</View>;
  } };
});
jest.mock('./metric-duration', () => jest.requireActual('./metric-duration.ios'));
jest.mock('@/design-system/app-sheet', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { AppSheet: ({ children }: { children: ReactNode }) => <View>{children}</View>, useAppSheetDismiss: () => () => {} };
});
jest.mock('@/training/exercise-segmented', () => ({
  ExerciseSegmented: (props: import('@/training/exercise-segmented').ExerciseSegmentedProps<string>) => {
    const { SegmentedControl } = jest.requireActual<typeof import('@/design-system')>('@/design-system');
    return <SegmentedControl {...props} />;
  },
}));

const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
async function open(before: number | null, key: 'sleep' | 'work' | null) {
  const data = nutritionFixture();
  if (data.activity.status !== 'ok') throw Error('fixture');
  const metric = data.activity.data.metrics[0];
  Object.assign(metric, { value: before, valueType: 'duration', unit: 'min', label: 'Duración', systemKey: key, target: null, updatedAt: before === null ? null : `${data.date}T12:00:00.000001Z` });
  const stored = new Map<string, string>();
  const port: NutritionStoragePort = { getItem: async k => stored.get(k) ?? null, setItem: async (k, v) => { stored.set(k, v); }, removeItem: async k => { stored.delete(k); } };
  const mutate = jest.fn<DayWriteApi['mutate']>().mockResolvedValue({ status: 'ok', data: { status: 'saved', operation: 'metrics', date: data.date }, meta });
  const read = jest.fn<DayWriteApi['read']>().mockResolvedValue({ status: 'ok', data: JSON.parse(JSON.stringify(data)), meta });
  const controller = new DayWriteController({ mutate, read }, new DayWriteRepository(port, 'owner'), jest.fn(), () => 'metric:1');
  await controller.initialize();
  controller.open('metrics', data);
  function Harness() {
    const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
    return state.draft ? <MetricEntrySheet id={metric.id} controller={controller} state={state} onClose={() => {}} /> : null;
  }
  const view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, bottom: 34, left: 0, right: 0 } }}><OwnlevelThemeProvider initialMode="light"><Harness /></OwnlevelThemeProvider></SafeAreaProvider>);
  const turn = (wheel: 0 | 1, selection: number) => { fireEvent(view.getAllByTestId('native-PickerView')[wheel], 'selectionChange', { nativeEvent: { selection } }); };
  const check = () => view.getByLabelText('Guardar Duración');
  const save = async () => { await act(async () => { fireEvent.press(check()); }); };
  return { view, mutate, turn, check, save };
}

describe.each(['sleep', 'work', null] as const)('duration with system key %s: 0 from the wheel (#815)', key => {
  it('does not save while the wheels are untouched', async () => {
    const { mutate, check, save, view } = await open(null, key);
    expect(view.queryByText('Registrar 0 min')).toBeNull();
    expect(check().props.accessibilityState.disabled).toBe(true);
    await save();
    expect(mutate).not.toHaveBeenCalled();
  });
  it.each([0, 1] as const)('saves 0 once wheel %i is turned to 0', async wheel => {
    const { mutate, turn, check, save, view } = await open(null, key);
    turn(wheel, 0);
    expect(check().props.accessibilityState.disabled).toBe(false);
    expect(view.getByText('Quedaría en 0 h 0 min')).toBeTruthy();
    expect(mutate).not.toHaveBeenCalled();
    await save();
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0][0]).toMatchObject({ changes: [{ value: 0 }] });
  });
  it('disables the check again when the wheel goes back to "sin dato"', async () => {
    const { mutate, turn, check, save } = await open(null, key);
    turn(1, 25);
    turn(0, EMPTY_ROW);
    expect(check().props.accessibilityState.disabled).toBe(true);
    await save();
    expect(mutate).not.toHaveBeenCalled();
  });
  it('replaces a recorded duration with 0 like any other value', async () => {
    const { mutate, turn, save, view } = await open(30, key);
    fireEvent.press(view.getByText('Reemplazar'));
    turn(1, 0);
    await save();
    expect(mutate.mock.calls[0][0]).toMatchObject({ changes: [{ value: 0 }] });
  });
});
