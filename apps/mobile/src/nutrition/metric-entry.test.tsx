import { act, fireEvent, render, renderHook, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { withTiming } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import type { MobileNutritionDayResponse, NutritionDayMetric } from '@/api/nutrition-day';
import { AppSheet, AppText, NoticeOutlet, OwnlevelThemeProvider } from '@/design-system';
import type { NutritionStoragePort } from './intent-repository';
import { DayWriteController, type DayWriteApi } from './day-write-controller';
import { DayWriteRepository } from './day-write-storage';
import { DayWriteEditor } from './day-write-editor';
import { nutritionFixture } from './day-fixture.test-helper';
import { NutritionDayPanel } from './day-panel';
import { MetricEntrySheet } from './metric-entry-sheet';
import { MetricCapsule } from './save-notice.test-helper';
import { metricTicket, oneEach } from './save-tickets';
import { METRIC_NOTICE_MS, METRIC_RESULT_MS, NOTICE_SCREEN_READER_MS, dayWriteInFlight, useMetricEntry } from './use-metric-entry';
import { confirmedMetricUndo, metricEntryCandidate, metricRaw, quickMetricValue, sameMetricTimestamp } from './metric-entry-model';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/design-system/app-sheet',()=>{
 const React=jest.requireActual<typeof import('react')>('react');
 const {View}=jest.requireActual<typeof import('react-native')>('react-native');
 const Context=React.createContext<()=>void>(()=>{});
 return {AppSheet:({children,onClose,testID}:{children:React.ReactNode;onClose:()=>void;testID?:string})=><Context.Provider value={onClose}><View testID={testID}>{children}</View></Context.Provider>,useAppSheetDismiss:()=>{const close=React.useContext(Context);return(after?:()=>void)=>{close();after?.();};}};
});
jest.mock('@/training/exercise-segmented', () => ({
  ExerciseSegmented: (props: import('@/training/exercise-segmented').ExerciseSegmentedProps<string>) => {
    const { SegmentedControl } = jest.requireActual<typeof import('@/design-system')>('@/design-system');
    return <SegmentedControl {...props} />;
  },
}));
jest.mock('./metric-duration', () => jest.requireActual('./metric-duration.tsx'));
// The window: home indicator only. Inside a tab the screen's own insets also count the tab bar (34 + 49).
jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual<typeof import('react-native-safe-area-context')>('react-native-safe-area-context');
  return { ...actual, initialWindowMetrics: { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, bottom: 34, left: 0, right: 0 } } };
});
const date = '2026-10-02', meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
const failure = { status: 'unavailable' as const, reason: 'network' as const, meta: { ...meta, outcome: 'unavailable' as const } };
const conflict = { status: 'conflict' as const, code: 'METRICS_CHANGED' as const, message: 'El valor cambió en otro dispositivo.', meta: { ...meta, httpStatus: 409, outcome: 'conflict' as const } };
const metricId = '41100000-0000-4000-8000-000000000003';
function setup(value: number | null = 0.5, type: NutritionDayMetric['valueType'] = 'decimal', target: number | null = 2) {
  let current = nutritionFixture(), revision = 0;
  if (current.activity.status === 'ok') {
    current.activity.data.metrics[0] = { ...current.activity.data.metrics[0], value, valueType: type, target,
      label: type === 'duration' ? 'Sueño' : type === 'integer' ? 'Pasos' : 'Agua', unit: type === 'integer' ? 'pasos' : type === 'duration' ? 'min' : 'L', systemKey: type === 'integer' ? 'steps' : type === 'duration' ? 'sleep' : 'water', updatedAt: value === null ? null : `${date}T12:00:00.000001Z` };
    current.activity.data.metrics.push({ ...current.activity.data.metrics[0], id: '41100000-0000-4000-8000-000000000004', label: 'Otra métrica', value: 100, updatedAt: `${date}T12:00:00.000001Z`, unit: '', valueType: 'integer', systemKey: null });
  }
  const map = new Map<string, string>();
  const port: NutritionStoragePort = { getItem: async key => map.get(key) ?? null, setItem: async (key, value) => { map.set(key, value); }, removeItem: async key => { map.delete(key); } };
  const apply = (value: number | null, id = metricId) => {
    current = JSON.parse(JSON.stringify(current));
    if (current.activity.status === 'ok') { const metric=current.activity.data.metrics.find(m=>m.id===id)!;metric.value = value; metric.updatedAt = value === null ? null : `${date}T13:00:00.${String(++revision).padStart(6, '0')}Z`; }
  };
  const read = jest.fn<DayWriteApi['read']>().mockImplementation(async () => ({ status: 'ok', data: JSON.parse(JSON.stringify(current)), meta }));
  const mutate = jest.fn<DayWriteApi['mutate']>().mockImplementation(async intent => {
    expect(intent.operation).toBe('metrics');
    if (intent.operation !== 'metrics' || current.activity.status !== 'ok') throw new Error('Unexpected operation');
    expect(intent.changes).toHaveLength(1); const metric=current.activity.data.metrics.find(m=>m.id===intent.changes[0].metricId);expect(metric).toBeDefined();
    if (intent.changes[0].expectedUpdatedAt !== metric!.updatedAt) return conflict;
    apply(intent.changes[0].value,intent.changes[0].metricId);
    return { status: 'ok', data: { status: 'saved', operation: 'metrics', date }, meta };
  });
  let key = 0;
  const repository = new DayWriteRepository(port, 'owner');
  const controller = new DayWriteController({ mutate, read }, repository, jest.fn(), () => `metric:${++key}`);
  return { controller, repository, mutate, read, apply, data: () => current };
}
function Harness({ f }: { f: ReturnType<typeof setup> }) {
  const state = useSyncExternalStore(f.controller.subscribe, f.controller.getSnapshot);
  const entry = useMetricEntry(f.controller, date);
  return <>
    <NutritionDayPanel data={f.data()} onDetail={() => f.controller.open('metrics', f.data())} onMetric={entry.open} />
    {entry.entry && state.draft && !state.background ? <MetricEntrySheet id={entry.entry.id} controller={f.controller} state={state} onClose={entry.close} /> : null}
    {!entry.entry && !state.background && !(entry.undoing && dayWriteInFlight(state)) ? <DayWriteEditor controller={f.controller} state={state} /> : null}
    {entry.undoing && dayWriteInFlight(state) ? <MetricCapsule notice={{date,message:'Deshaciendo…',undo:null}} disabled pending onUndo={()=>{}} onClose={()=>{}}/>:null}
    <NoticeOutlet tickets={oneEach([metricTicket(f.controller, state)])} />
    {state.message && !state.draft && !entry.feedbackHandled ? <AppText>{state.message}</AppText> : null}
    {entry.notice ? <MetricCapsule key={entry.notice.id} notice={entry.notice} disabled={state.phase !== 'idle'} onUndo={() => entry.undoNotice(entry.notice?.id)} onClose={() => entry.dismissNotice(entry.notice?.id)} /> : null}
  </>;
}
async function open(f = setup(), screenBottom = 34) {
  await f.controller.initialize();
  const view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, bottom: screenBottom, left: 0, right: 0 } }}><OwnlevelThemeProvider initialMode="light"><Harness f={f} /></OwnlevelThemeProvider></SafeAreaProvider>);
  await act(async () => { fireEvent.press(view.getByTestId(`nutrition-metric-${metricId}`)); });
  return { f, view };
}
const save = async (view: Awaited<ReturnType<typeof open>>['view'], label = 'Agua') => { await act(async () => { fireEvent.press(view.getByLabelText(`Guardar ${label}`)); }); };
beforeEach(() => { jest.clearAllMocks(); });
const recordedMetric=(f:ReturnType<typeof setup>,index=0)=>{const data=f.data();if(data.activity.status!=='ok')throw Error('fixture');return data.activity.data.metrics[index];};
it('#635: a newer confirmation replaces the previous; its Deshacer only reverts the latest, and closing never revives the older',async()=>{
  const f=setup(1);await f.controller.initialize();const hook=renderHook(()=>useMetricEntry(f.controller,date));
  await act(async()=>{await hook.result.current.quick(f.data(),recordedMetric(f),0.25);});
  const older=hook.result.current.notice!.id;
  await act(async()=>{await hook.result.current.quick(f.data(),recordedMetric(f,1),2);});
  expect(hook.result.current.notice?.message).toBe('Otra métrica: 102');
  // A tap begun on the replaced notice does nothing.
  await act(async()=>hook.result.current.undoNotice(older));expect(f.mutate).toHaveBeenCalledTimes(2);
  await act(async()=>hook.result.current.undoNotice(hook.result.current.notice!.id));
  expect(recordedMetric(f).value).toBe(1.25);expect(recordedMetric(f,1).value).toBe(100);expect(f.mutate).toHaveBeenCalledTimes(3);
  expect(hook.result.current.notice?.message).toBe('Otra métrica: 100 · deshecho');
  act(()=>hook.result.current.dismissNotice(hook.result.current.notice!.id));expect(hook.result.current.notice).toBeNull();
  hook.unmount();f.controller.dispose();
});
it('#635: Agua 1 → 1,25 → 1,5: Deshacer restores 1,25, with no «reemplazado» notice left behind',async()=>{
  const f=setup(1);await f.controller.initialize();const hook=renderHook(()=>useMetricEntry(f.controller,date));
  await act(async()=>{await hook.result.current.quick(f.data(),recordedMetric(f),0.25);});
  await act(async()=>{await hook.result.current.quick(f.data(),recordedMetric(f),0.25);});
  expect(hook.result.current.notice?.message).toBe('Agua: 1,5 L');
  await act(async()=>hook.result.current.undoNotice(hook.result.current.notice!.id));
  expect(recordedMetric(f).value).toBe(1.25);expect(f.mutate).toHaveBeenCalledTimes(3);
  expect(hook.result.current.notice?.message).toBe('Agua: 1,25 L · deshecho');expect(hook.result.current.notice?.undo).toBeNull();
  act(()=>hook.result.current.dismissNotice());await act(async()=>hook.result.current.undoNotice());
  expect(f.mutate).toHaveBeenCalledTimes(3);hook.unmount();f.controller.dispose();
});
it('#635: one window from the confirmation, hidden behind an editor, never revived once it ran out',async()=>{
  jest.useFakeTimers();
  try{
    const f=setup(1);await f.controller.initialize();const hook=renderHook(()=>useMetricEntry(f.controller,date));
    await act(async()=>{await hook.result.current.quick(f.data(),recordedMetric(f),0.25);});
    act(()=>jest.advanceTimersByTime(METRIC_NOTICE_MS-1000));
    act(()=>hook.result.current.open(f.data(),recordedMetric(f)));expect(hook.result.current.notice).toBeNull();
    act(()=>jest.advanceTimersByTime(500));act(()=>hook.result.current.close());expect(hook.result.current.notice?.undo).not.toBeNull();
    act(()=>jest.advanceTimersByTime(499));expect(hook.result.current.notice).not.toBeNull();
    act(()=>jest.advanceTimersByTime(1));expect(hook.result.current.notice).toBeNull();
    act(()=>hook.result.current.open(f.data(),recordedMetric(f)));act(()=>hook.result.current.close());expect(hook.result.current.notice).toBeNull();
    await act(async()=>{await hook.result.current.quick(f.data(),recordedMetric(f,1),2);});
    expect(hook.result.current.notice?.message).toBe('Otra métrica: 102');
    hook.unmount();f.controller.dispose();
  }finally{jest.useRealTimers();}
});
describe('#511 how long a confirmation stays',()=>{
  const undone=async()=>{
    const f=setup(1);await f.controller.initialize();const hook=renderHook(()=>useMetricEntry(f.controller,date));
    await act(async()=>{await hook.result.current.quick(f.data(),recordedMetric(f),0.25);});
    await act(async()=>hook.result.current.undoNotice());
    return {f,hook};
  };
  it('a confirmed undo («· deshecho», no action left) clears in 2,5 s, and the notice that offers Deshacer keeps its ten',async()=>{
    jest.useFakeTimers();
    try{
      const f=setup(1);await f.controller.initialize();const hook=renderHook(()=>useMetricEntry(f.controller,date));
      await act(async()=>{await hook.result.current.quick(f.data(),recordedMetric(f),0.25);});
      expect(hook.result.current.notice?.undo).not.toBeNull();
      act(()=>jest.advanceTimersByTime(9999));expect(hook.result.current.notice?.undo).not.toBeNull();
      act(()=>jest.advanceTimersByTime(1));expect(hook.result.current.notice).toBeNull();
      await act(async()=>{await hook.result.current.quick(f.data(),recordedMetric(f),0.25);});
      await act(async()=>hook.result.current.undoNotice());
      expect(hook.result.current.notice?.message).toContain('deshecho');expect(hook.result.current.notice?.undo).toBeNull();
      act(()=>jest.advanceTimersByTime(METRIC_RESULT_MS-1));expect(hook.result.current.notice?.message).toContain('deshecho');
      act(()=>jest.advanceTimersByTime(1));expect(hook.result.current.notice).toBeNull();
      hook.unmount();f.controller.dispose();
    }finally{jest.useRealTimers();}
  });
  it('with a screen reader on, a result keeps the full window: it may still be being read',async()=>{
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo,'isScreenReaderEnabled').mockResolvedValue(true);
    try{
      const {f,hook}=await undone();
      act(()=>jest.advanceTimersByTime(METRIC_RESULT_MS+500));expect(hook.result.current.notice?.message).toContain('deshecho');
      act(()=>jest.advanceTimersByTime(NOTICE_SCREEN_READER_MS));expect(hook.result.current.notice).toBeNull();
      hook.unmount();f.controller.dispose();
    }finally{jest.useRealTimers();jest.restoreAllMocks();}
  });
});
it('never carries confirmation slots across controller/account identity',async()=>{
  const f=setup(1),other=setup(2);await f.controller.initialize();await other.controller.initialize();
  const hook=renderHook(({controller}:{controller:DayWriteController})=>useMetricEntry(controller,date),{initialProps:{controller:f.controller}});
  await act(async()=>{await hook.result.current.quick(f.data(),recordedMetric(f),0.25);});
  expect(hook.result.current.notice).not.toBeNull();hook.rerender({controller:other.controller});expect(hook.result.current.notice).toBeNull();
  hook.unmount();f.controller.dispose();other.controller.dispose();
});
it('does not fabricate a named success or undo when the confirmed read no longer contains the metric',async()=>{
  const f=setup(1);await f.controller.initialize();
  f.read.mockImplementationOnce(async()=>{const data=JSON.parse(JSON.stringify(f.data())) as MobileNutritionDayResponse;if(data.activity.status==='ok')data.activity.data.metrics=[];return {status:'ok',data,meta};});
  const hook=renderHook(()=>useMetricEntry(f.controller,date));await act(async()=>{await hook.result.current.quick(f.data(),recordedMetric(f),0.25);});
  expect(f.mutate).toHaveBeenCalledTimes(1);expect(hook.result.current.notice).toBeNull();expect(hook.result.current.feedbackHandled).toBe(false);
  hook.unmount();f.controller.dispose();
});
it('keeps undo readback pending until a real failure, then recovers its receipt without another write',async()=>{
  const {f,view}=await open();fireEvent.changeText(view.getByLabelText('Valor de Agua'),'0,25');await save(view);
  let release!:(r:Awaited<ReturnType<DayWriteApi['read']>>)=>void;
  f.read.mockReturnValueOnce(new Promise(done=>{release=done;}));
  await act(async()=>{fireEvent.press(view.getByLabelText('Deshacer cambio de métrica'));});
  expect(view.getByText('Deshaciendo…')).toBeTruthy();expect(view.queryByText('Actualizar fecha confirmada')).toBeNull();
  await act(async()=>{release(failure);});
  expect(view.queryByText('Deshaciendo…')).toBeNull();expect(view.getByText('Actualizar fecha confirmada')).toBeTruthy();
  await act(async()=>{fireEvent.press(view.getByText('Actualizar fecha confirmada'));});
  expect(f.mutate).toHaveBeenCalledTimes(2);expect(view.getByLabelText('Deshecho. Agua: 0,5 L')).toBeTruthy();
});
it('opts the shared Home/Nutrition metric sheet into closing its keyboard at the start of the exit', async () => {
  const { view } = await open();
  expect(view.UNSAFE_getByType(AppSheet).props.dismissKeyboardOnClose).toBe(true);
  expect(view.UNSAFE_getByType(AppSheet).props.nativeKeyboard).toBe(true);
  expect(view.UNSAFE_getByType(AppSheet).props.onShow).toBeUndefined();
  expect(view.getByLabelText('Valor de Agua').props.autoFocus).toBe(false);
});
it('opens a duration metric directly without waiting for a keyboard notification', async () => {
  const { view } = await open(setup(null, 'duration'));
  expect(view.UNSAFE_getByType(AppSheet).props.nativeKeyboard).toBeUndefined();
  expect(view.UNSAFE_getByType(AppSheet).props.onShow).toBeUndefined();
});
it('duration sheet opened from a tab reserves only the home indicator: the tab bar is behind it (#400)', async () => {
  const bottom = async (type?: 'duration') => {
    const { view } = await open(setup(60, type), 83);
    const value = StyleSheet.flatten(view.getByTestId('nutrition-metric-sheet').props.style).paddingBottom;
    view.unmount(); return value;
  };
  expect(await bottom('duration')).toBe(34);
  // The keyboard sheet keeps the screen inset it pairs with the native keyboard motion.
  expect(await bottom()).toBe(83);
});
it('gives Nutrition panel presses the shared champagne veil without moving the content', async () => {
  const { view } = await open();
  const cell = view.getByTestId(`nutrition-metric-${metricId}`);
  const veil = within(cell).getByTestId('press-veil', { includeHiddenElements: true });
  expect(StyleSheet.flatten(veil.props.style)).toMatchObject({ top: -8, bottom: -8, left: -12, right: -12, borderRadius: 20, opacity: 0 });
  expect(veil.props.pointerEvents).toBe('none');
  expect(veil.props.accessibilityElementsHidden).toBe(true);
  expect(StyleSheet.flatten(cell.props.style).backgroundColor).toBeUndefined();
  jest.mocked(withTiming).mockClear();
  fireEvent(cell, 'pressIn');
  expect(withTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: 120 }));
  fireEvent(cell, 'pressOut');
  expect(withTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 200 }));
});
describe('quick entry uses the same durable day writer and exact undo',()=>{
 const first=(f:ReturnType<typeof setup>)=>{const d=f.data();if(d.activity.status!=='ok')throw new Error('Missing fixture');return d.activity.data.metrics[0];};
 it.each([null,0,1.5])('creates or adds to the displayed value %s, and undo restores missing rather than zero',async(value)=>{
  const f=setup(value);await f.controller.initialize();
  const hook=renderHook(()=>useMetricEntry(f.controller,date));
  await act(async()=>{await hook.result.current.quick(f.data(),first(f),0.25);});
  expect(f.mutate).toHaveBeenCalledTimes(1);expect(first(f).value).toBe((value??0)+0.25);
  expect(hook.result.current.notice?.undo?.before.value).toBe(value);
  await act(async()=>{hook.result.current.undoNotice();});
  expect(first(f).value).toBe(value);
  expect(f.mutate.mock.calls[1][0]).toMatchObject({operation:'metrics',changes:[{metricId,value}]});
 });
 it('blocks consecutive taps before persistence/network finishes, without losing or doubling an accepted sum',async()=>{
  const f=setup(1);await f.controller.initialize();
  const hook=renderHook(()=>useMetricEntry(f.controller,date));
  const original=f.mutate.getMockImplementation()!;
  let release!:()=>void;
  f.mutate.mockImplementationOnce(async i=>{await new Promise<void>(r=>{release=r;});return original(i);});
  let pending!:Promise<boolean>;
  await act(async()=>{pending=hook.result.current.quick(f.data(),first(f),0.25);});
  await act(async()=>{expect(await hook.result.current.quick(f.data(),first(f),0.25)).toBe(false);});
  expect(f.mutate).toHaveBeenCalledTimes(1);
  await act(async()=>{release();await pending;});expect(first(f).value).toBe(1.25);
 });
 it('a competing update conflicts, reads truth and never retries the addition automatically',async()=>{
  const f=setup(1),old=f.data();await f.controller.initialize();
  const hook=renderHook(()=>useMetricEntry(f.controller,date));
  f.apply(2);
  await act(async()=>{await hook.result.current.quick(old,old.activity.status==='ok'?old.activity.data.metrics[0]:first(f),0.25);});
  expect(f.controller.getSnapshot().phase).toBe('conflict');expect(first(f).value).toBe(2);
  expect(f.mutate).toHaveBeenCalledTimes(1);expect(hook.result.current.notice).toBeNull();
 });
 it('an uncertain quick entry preserves the same idempotency key and recovery uses the same body',async()=>{
  const f=setup(1);await f.controller.initialize();const hook=renderHook(()=>useMetricEntry(f.controller,date));
  f.mutate.mockResolvedValueOnce(failure);
  await act(async()=>{await hook.result.current.quick(f.data(),first(f),0.25);});
  const stored=await f.repository.read();expect(stored).not.toBeNull();
  await act(async()=>{await f.controller.recover();});
  expect(f.mutate.mock.calls[1][0]).toEqual(stored!.intent);expect(first(f).value).toBe(1.25);
 });
 it('decimal arithmetic is exact, duration portions integral, timestamp comparison retains microseconds',()=>{
  const m=first(setup(0.1));expect(quickMetricValue(m,0.2)).toBe(0.3);
  expect(quickMetricValue({...m,valueType:'duration'},0.5)).toBeUndefined();
  expect(quickMetricValue(m,0)).toBeUndefined();
  expect(sameMetricTimestamp('2026-10-02T12:00:00.000001Z','2026-10-02T09:00:00.000001-03:00')).toBe(true);
  expect(sameMetricTimestamp('2026-10-02T12:00:00.000001Z','2026-10-02T12:00:00.000002Z')).toBe(false);
 });
});

describe('individual metric sheet and existing writer', () => {
  it('opens only that metric, previews comma addition, closes without saving', async () => {
    const { f, view } = await open();
    expect(view.getByTestId('nutrition-metric-sheet')).toBeTruthy();
    expect(view.queryByTestId('nutrition-day-write-editor')).toBeNull();
    fireEvent.changeText(view.getByLabelText('Valor de Agua'), '0,25');
    expect(view.getByText('Quedaría en 0,75 L')).toBeTruthy();
    expect(view.getByLabelText('Guardar Agua').props.accessibilityState.disabled).toBe(false);
    fireEvent.press(view.getByLabelText('Cerrar Agua sin guardar'));
    expect(view.queryByTestId('nutrition-metric-sheet')).toBeNull(); expect(f.mutate).not.toHaveBeenCalled(); expect(await f.repository.read()).toBeNull();
  });
  it('sends a single CAS change, confirms it and undoes with the new version and a new key', async () => {
    const { f, view } = await open();
    fireEvent.changeText(view.getByLabelText('Valor de Agua'), '0,25'); await save(view);
    await view.findByTestId('nutrition-metric-notice');
    const first = f.mutate.mock.calls[0][0];
    expect(first).toMatchObject({ operation: 'metrics', changes: [{ metricId, value: 0.75, expectedUpdatedAt: `${date}T12:00:00.000001Z` }] });
    expect(view.queryByTestId('nutrition-metric-sheet')).toBeNull();
    await act(async () => { fireEvent.press(view.getByLabelText('Deshacer cambio de métrica')); });
    const second = f.mutate.mock.calls[1][0];
    expect(second).toMatchObject({ changes: [{ value: 0.5, expectedUpdatedAt: `${date}T13:00:00.000001Z` }] });
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey); expect(f.data().activity).toMatchObject({ data: { metrics: [{ value: 0.5 }, { value: 100 }] } });
    expect(view.getByLabelText('Deshecho. Agua: 0,5 L')).toBeTruthy(); expect(view.queryByText('Deshacer')).toBeNull();
    fireEvent(view.getByLabelText('Deshecho. Agua: 0,5 L'), 'accessibilityAction', {nativeEvent:{actionName:'dismiss'}});
    expect(view.queryByText('Cambios guardados.')).toBeNull();
  });
  it('starts missing values in replace, omits add/target, and can save zero then undo to null', async () => {
    const { f, view } = await open(setup(null, 'decimal', null));
    expect(view.queryByText('Sumar a hoy')).toBeNull(); expect(view.queryByText('Quitar el valor de hoy')).toBeNull();
    expect(view.getByText('Viernes 2 · sin dato hoy')).toBeTruthy();
    expect(view.getByLabelText('Guardar Agua').props.accessibilityState.disabled).toBe(true);
    fireEvent.changeText(view.getByLabelText('Valor de Agua'), '0'); await save(view);
    await view.findByText('Agua: 0 L');
    await act(async () => { fireEvent.press(view.getByLabelText('Deshacer cambio de métrica')); });
    expect(f.mutate.mock.calls[1][0]).toMatchObject({ changes: [{ value: null }] });
    expect(await view.findByLabelText('Deshecho. Agua: Sin dato')).toBeTruthy();
  });
  it.each([null, 0, 0.5])('does not offer removal in the initial entry mode for %s', async value => {
    const { f, view } = await open(setup(value));
    expect(view.queryByText(/Quitar el valor/)).toBeNull();
    expect(view.queryByRole('button', { name: /Quitar el valor/ })).toBeNull();
    expect(view.getByLabelText('Guardar Agua').props.accessibilityState.disabled).toBe(true);
    expect(f.mutate).not.toHaveBeenCalled();
  });
  it.each([0, 0.5])('removes an explicit value %s only when requested and undoes it as the same number', async value => {
    const { f, view } = await open(setup(value));
    fireEvent.press(view.getByText('Reemplazar'));
    expect(view.getByLabelText('Guardar Agua').props.accessibilityState.disabled).toBe(true);
    fireEvent.press(view.getByRole('button', { name: /^Quitar el valor/ }));
    expect(view.getByText('Quedaría sin registro')).toBeTruthy();
    expect(f.mutate).not.toHaveBeenCalled();
    await save(view);
    const removal = f.mutate.mock.calls[0][0];
    expect(removal).toMatchObject({ changes: [{ value: null, expectedUpdatedAt: `${date}T12:00:00.000001Z` }] });
    expect(recordedMetric(f).value).toBeNull();
    expect(await view.findByText('Agua: Sin dato')).toBeTruthy();
    await act(async () => { fireEvent.press(view.getByLabelText('Deshacer cambio de métrica')); });
    const undo = f.mutate.mock.calls[1][0];
    expect(undo).toMatchObject({ changes: [{ value, expectedUpdatedAt: null }] });
    expect(undo.idempotencyKey).not.toBe(removal.idempotencyKey);
    expect(recordedMetric(f).value).toBe(value);
  });
  it('still allows manual replacement with zero and undo restores the exact previous value', async () => {
    const { f, view } = await open(setup(0.5));
    fireEvent.press(view.getByText('Reemplazar'));
    fireEvent.changeText(view.getByLabelText('Valor de Agua'), '0');
    await save(view);
    expect(f.mutate.mock.calls[0][0]).toMatchObject({ changes: [{ value: 0 }] });
    await view.findByTestId('nutrition-metric-notice');
    await act(async () => { fireEvent.press(view.getByLabelText('Deshacer cambio de métrica')); });
    expect(f.mutate.mock.calls[1][0]).toMatchObject({ changes: [{ value: 0.5, expectedUpdatedAt: `${date}T13:00:00.000001Z` }] });
  });
  it('replacement is absolute; blank, fractional integers and unchanged values cannot save', async () => {
    const { f, view } = await open(setup(100, 'integer'));
    fireEvent.press(view.getByText('Reemplazar'));
    expect(view.getByLabelText('Valor de Pasos').props.keyboardType).toBe('number-pad');
    expect(view.getByLabelText('Guardar Pasos').props.accessibilityState.disabled).toBe(true);
    for (const raw of ['', '2,5', '-2', '2147483648']) {
      fireEvent.changeText(view.getByLabelText('Valor de Pasos'), raw);
      expect(view.getByLabelText('Guardar Pasos').props.accessibilityState.disabled).toBe(true);
    }
    fireEvent.changeText(view.getByLabelText('Valor de Pasos'), '250'); await save(view, 'Pasos');
    expect(f.mutate.mock.calls[0][0]).toMatchObject({ changes: [{ value: 250 }] });
  });
  it('starts empty behind a grey placeholder in both modes, so typing never keeps a leading zero', async () => {
    const { view } = await open(setup(100, 'integer'));
    const input = () => view.getByLabelText('Valor de Pasos');
    expect(input().props.value).toBe(''); expect(input().props.placeholder).toBe('0');
    expect(view.getByText('Escribí cuánto sumar')).toBeTruthy();
    fireEvent.changeText(input(), '500');
    expect(input().props.value).toBe('500'); expect(view.getByText('Quedaría en 600 pasos')).toBeTruthy();
    fireEvent.press(view.getByText('Reemplazar'));
    expect(input().props.value).toBe(''); expect(input().props.placeholder).toBe('100');
    expect(view.getByText('Escribí el nuevo valor')).toBeTruthy();
  });
  it('duration input converts hours/minutes into canonical minutes', async () => {
    const { f, view } = await open(setup(60, 'duration'));
    fireEvent.changeText(view.getByLabelText('Horas'), '0'); fireEvent.changeText(view.getByLabelText('Minutos'), '30');
    expect(view.getByText('Quedaría en 1 h 30 min')).toBeTruthy(); await save(view, 'Sueño');
    expect(f.mutate.mock.calls[0][0]).toMatchObject({ changes: [{ value: 90 }] });
  });
  it.each([null, 90])('#815: saves a chosen 0 with the check for a duration starting at %s and restores the previous reading on undo', async before => {
    const { f, view } = await open(setup(before, 'duration'));
    if (before !== null) fireEvent.press(view.getByText('Reemplazar'));
    else {
      expect(view.getByLabelText('Horas').props.value).toBe('');
      expect(view.getByLabelText('Minutos').props.value).toBe('');
    }
    expect(view.getByLabelText('Guardar Sueño').props.accessibilityState.disabled).toBe(true);
    expect(view.queryByRole('button', { name: 'Registrar 0 min' })).toBeNull();
    fireEvent.changeText(view.getByLabelText('Horas'), '0');
    fireEvent.changeText(view.getByLabelText('Minutos'), '0');
    expect(view.getByText('Quedaría en 0 h 0 min')).toBeTruthy();
    expect(f.mutate).not.toHaveBeenCalled();
    await save(view, 'Sueño');
    expect(f.mutate.mock.calls[0][0]).toMatchObject({ changes: [{ value: 0 }] });
    expect(await view.findByText('Sueño: 0 h 0 min')).toBeTruthy();
    await act(async () => { fireEvent.press(view.getByLabelText('Deshacer cambio de métrica')); });
    expect(f.mutate.mock.calls[1][0]).toMatchObject({ changes: [{ value: before, expectedUpdatedAt: `${date}T13:00:00.000001Z` }] });
  });
  it('#815: an untouched duration without a reading writes nothing, on the check or on close', async () => {
    const { f, view } = await open(setup(null, 'duration'));
    expect(view.getByText(/El 0 también cuenta/)).toBeTruthy();
    expect(view.getByLabelText('Guardar Sueño').props.accessibilityState.disabled).toBe(true);
    await save(view, 'Sueño');
    fireEvent.press(view.getByLabelText('Cerrar Sueño sin guardar'));
    expect(f.mutate).not.toHaveBeenCalled();
    expect(recordedMetric(f).value).toBeNull();
  });
  it('#815: closing with a chosen 0 and without the check writes nothing', async () => {
    const { f, view } = await open(setup(null, 'duration'));
    fireEvent.changeText(view.getByLabelText('Minutos'), '0');
    expect(view.getByLabelText('Guardar Sueño').props.accessibilityState.disabled).toBe(false);
    fireEvent.press(view.getByLabelText('Cerrar Sueño sin guardar'));
    expect(f.mutate).not.toHaveBeenCalled();
    expect(recordedMetric(f).value).toBeNull();
  });
  it('#815: adding 0 to a recorded duration stays disabled', async () => {
    const { f, view } = await open(setup(90, 'duration'));
    expect(view.getByLabelText('Horas').props.value).toBe('0');
    expect(view.getByLabelText('Guardar Sueño').props.accessibilityState.disabled).toBe(true);
    await save(view, 'Sueño');
    expect(f.mutate).not.toHaveBeenCalled();
  });
  it('#815: removing a recorded duration still sends null, not 0', async () => {
    const { f, view } = await open(setup(90, 'duration'));
    fireEvent.press(view.getByText('Reemplazar'));
    fireEvent.press(view.getByRole('button', { name: /^Quitar el valor/ }));
    expect(view.getByText('Quedaría sin registro')).toBeTruthy();
    await save(view, 'Sueño');
    expect(f.mutate).toHaveBeenCalledTimes(1);
    expect(f.mutate.mock.calls[0][0]).toMatchObject({ changes: [{ value: null }] });
  });
  it('#815: a 0 is not shown as saved until the server confirms it', async () => {
    const f = setup(null, 'duration');
    let answer!: (result: typeof failure) => void;
    f.mutate.mockImplementationOnce(() => new Promise(resolve => { answer = resolve; }));
    const { view } = await open(f);
    fireEvent.changeText(view.getByLabelText('Minutos'), '0');
    await save(view, 'Sueño');
    // #1038: the sheet leaves with the write; the capsule says it is still being saved.
    expect(view.queryByLabelText('Guardar Sueño')).toBeNull(); expect(view.getByText('Guardando sueño…')).toBeTruthy();
    expect(view.queryByTestId('nutrition-metric-notice')).toBeNull();
    await act(async () => { answer(failure); });
    expect(await view.findByText('No sabemos si se guardó')).toBeTruthy();
    expect(view.queryByTestId('nutrition-metric-notice')).toBeNull();
    expect(recordedMetric(f).value).toBeNull();
    await act(async () => { fireEvent.press(view.getByText('Comprobar')); });
    expect(await view.findByText('Sueño: 0 h 0 min')).toBeTruthy();
    expect(f.mutate.mock.calls[1][0]).toEqual(f.mutate.mock.calls[0][0]);
  });
  it('sums a positive value over recorded zero and restores zero rather than missing on undo', async () => {
    const { f, view } = await open(setup(0, 'integer'));
    fireEvent.changeText(view.getByLabelText('Valor de Pasos'), '0');
    expect(view.getByLabelText('Guardar Pasos').props.accessibilityState.disabled).toBe(true);
    fireEvent.changeText(view.getByLabelText('Valor de Pasos'), '10');
    await save(view, 'Pasos');
    expect(f.mutate.mock.calls[0][0]).toMatchObject({ changes: [{ value: 10, expectedUpdatedAt: `${date}T12:00:00.000001Z` }] });
    await view.findByText('Pasos: 10 pasos');
    await act(async () => { fireEvent.press(view.getByLabelText('Deshacer cambio de métrica')); });
    expect(f.mutate.mock.calls[1][0]).toMatchObject({ changes: [{ value: 0, expectedUpdatedAt: `${date}T13:00:00.000001Z` }] });
    expect(await view.findByLabelText('Deshecho. Pasos: 0 pasos')).toBeTruthy();
  });
  it('keeps an ambiguous zero write locked and explicitly recovers the same key and payload', async () => {
    const f = setup(); f.mutate.mockResolvedValueOnce(failure);
    const { view } = await open(f);
    fireEvent.press(view.getByText('Reemplazar'));
    fireEvent.changeText(view.getByLabelText('Valor de Agua'), '0');
    await save(view);
    expect(await view.findByText('No sabemos si se guardó')).toBeTruthy(); expect(view.queryByLabelText('Guardar Agua')).toBeNull();
    // Another metric waits: one stored intent, never two.
    await act(async () => { fireEvent.press(view.getByTestId(`nutrition-metric-${metricId}`)); }); expect(view.queryByLabelText('Guardar Agua')).toBeNull();
    expect(view.queryByTestId('nutrition-metric-notice')).toBeNull();
    await act(async () => { fireEvent.press(view.getByText('Comprobar')); });
    expect(f.mutate.mock.calls[0][0]).toMatchObject({ changes: [{ value: 0 }] });
    expect(f.mutate.mock.calls[1][0]).toEqual(f.mutate.mock.calls[0][0]); await view.findByTestId('nutrition-metric-notice');
  });
  it('confirmed saves with failed rereads offer read recovery, never another write or early undo', async () => {
    const f = setup(); f.read.mockResolvedValueOnce(failure);
    const { view } = await open(f); fireEvent.changeText(view.getByLabelText('Valor de Agua'), '0,25'); await save(view);
    expect(await view.findByText('Guardado. Falta actualizar el día')).toBeTruthy(); expect(view.queryByText('Deshacer')).toBeNull();
    await act(async () => { fireEvent.press(view.getByText('Actualizar')); });
    expect(f.mutate).toHaveBeenCalledTimes(1); await view.findByText('Deshacer');
  });
  it('recomputes addition only after explicit conflict review and requires another save', async () => {
    const f = setup(); f.mutate.mockImplementationOnce(async () => { f.apply(2); return conflict; });
    const { view } = await open(f); fireEvent.changeText(view.getByLabelText('Valor de Agua'), '0,25'); await save(view);
    expect(await view.findByText('Cambió en otro lado. No se guardó')).toBeTruthy(); expect(view.getByText(/^Agua: /)).toBeTruthy(); await act(async () => { fireEvent.press(view.getByText('Revisar')); });
    expect(await view.findByText('Ahora: 2 L')).toBeTruthy();
    await act(async () => { fireEvent.press(view.getByText('Revisar lo que escribí')); });
    expect(f.mutate).toHaveBeenCalledTimes(1); expect(view.getByText('Quedaría en 2,25 L')).toBeTruthy();
    await save(view); expect(f.mutate.mock.calls[1][0]).toMatchObject({ changes: [{ value: 2.25, expectedUpdatedAt: `${date}T13:00:00.000001Z` }] });
  });
  it.each([null, 0])('keeps a staged %s assignment through conflict review with a fresh CAS version', async value => {
    const f = setup(); f.mutate.mockImplementationOnce(async () => { f.apply(2); return conflict; });
    const { view } = await open(f);
    fireEvent.press(view.getByText('Reemplazar'));
    if (value === null) fireEvent.press(view.getByRole('button', { name: /^Quitar el valor/ }));
    else fireEvent.changeText(view.getByLabelText('Valor de Agua'), '0');
    await save(view);
    expect(await view.findByText('Cambió en otro lado. No se guardó')).toBeTruthy(); await act(async () => { fireEvent.press(view.getByText('Revisar')); });
    expect(await view.findByText('Ahora: 2 L')).toBeTruthy();
    await act(async () => { fireEvent.press(view.getByText('Revisar lo que escribí')); });
    expect(f.mutate).toHaveBeenCalledTimes(1);
    await save(view);
    const [attempt, reviewed] = f.mutate.mock.calls.map(([intent]) => intent);
    expect(reviewed).toMatchObject({ changes: [{ value, expectedUpdatedAt: `${date}T13:00:00.000001Z` }] });
    expect(reviewed.idempotencyKey).not.toBe(attempt.idempotencyKey);
  });
  it('undo conflicts preserve a later server value and expose the existing conflict editor', async () => {
    const { f, view } = await open(); fireEvent.changeText(view.getByLabelText('Valor de Agua'), '0,25'); await save(view);
    await view.findByTestId('nutrition-metric-notice'); f.apply(3);
    await act(async () => { fireEvent.press(view.getByLabelText('Deshacer cambio de métrica')); });
    expect(await view.findByTestId('nutrition-day-write-editor')).toBeTruthy();
    expect(f.controller.getSnapshot().phase).toBe('conflict'); expect(f.data().activity).toMatchObject({ data: { metrics: [{ value: 3 }, { value: 100 }] } });
    expect(f.mutate).toHaveBeenCalledTimes(2);
  });
});

describe('metric entry bounds and undo guards', () => {
  it('keeps four-decimal addition exact and rejects overflow', () => {
    const f = setup(0.1), data = f.data();
    expect(metricEntryCandidate(data, metricId, 'add', metricRaw(0.2, false))).toMatchObject({ value: 0.3, valid: true });
    expect(metricEntryCandidate(data, metricId, 'add', metricRaw(9999999999.9999, false))).toMatchObject({ valid: false });
  });
  it('does not offer undo over a newer value or changed metric definition', () => {
    const f = setup(), baseline = f.data();
    const metric = baseline.activity.status === 'ok' ? baseline.activity.data.metrics[0] : null;
    const intent = { operation: 'metrics' as const, date, idempotencyKey: 'save', changes: [{ metricId, definitionUpdatedAt: metric!.definitionUpdatedAt!, expectedUpdatedAt: metric!.updatedAt, value: 0.75 }] };
    f.apply(1); expect(confirmedMetricUndo(intent, baseline, f.data())).toBeNull();
    f.apply(0.75); if (f.data().activity.status === 'ok') (f.data().activity as Extract<MobileNutritionDayResponse['activity'], { status: 'ok' }>).data.metrics[0].unit = 'ml';
    expect(confirmedMetricUndo(intent, baseline, f.data())).toBeNull();
  });
  it('cancelling an undo conflict releases the pending UI before another editor is opened', async () => {
    const f = setup(); await f.controller.initialize();
    const hook = renderHook(() => useMetricEntry(f.controller, date));
    await act(async () => { hook.result.current.open(f.data(), (f.data().activity as Extract<MobileNutritionDayResponse['activity'], { status: 'ok' }>).data.metrics[0]); });
    await act(async () => { f.controller.changeMetric(metricId, 'value', '0,75'); await f.controller.save(); });
    f.apply(3);
    await act(async () => { hook.result.current.undoNotice(); });
    expect(f.controller.getSnapshot().phase).toBe('conflict'); expect(hook.result.current.undoing).toBe(true);
    await act(async () => { f.controller.close(); });
    expect(hook.result.current.undoing).toBe(false);
    await act(async () => { f.controller.open('context', f.data()); });
    expect(hook.result.current.entry).toBeNull(); expect(hook.result.current.undoing).toBe(false);
  });
  it('confirmation observers cannot turn a successful write into a failed write', async () => {
    const f = setup(); await f.controller.initialize(); f.controller.subscribeConfirmed(() => { throw new Error('UI observer'); });
    f.controller.open('metrics', f.data()); f.controller.changeMetric(metricId, 'value', '0,75'); await f.controller.save();
    expect(f.controller.getSnapshot().phase).toBe('idle'); expect(await f.repository.read()).toBeNull();
  });
});

describe('#635 swipe dismissal of the metric notice', () => {
  const swipeDown = () => act(() => fireGestureHandler(getByGestureTestId('metric-notice-dismiss'), [
    { state: State.BEGAN, translationX: 0, translationY: 0 }, { state: State.ACTIVE, translationX: 0, translationY: 80 }, { state: State.END, translationX: 0, translationY: 80 }]));
  it('consecutive saves leave one notice, the latest; swiping it hides it with no write and brings nothing back', async () => {
    const f = setup(1); await f.controller.initialize(); let entry!: ReturnType<typeof useMetricEntry>;
    function Host() {
      const current = useMetricEntry(f.controller, date);
      useEffect(() => { entry = current; });
      return current.notice ? <MetricCapsule key={current.notice.id} notice={current.notice} disabled={false} onUndo={() => current.undoNotice(current.notice?.id)} onClose={() => current.dismissNotice(current.notice?.id)} /> : null;
    }
    const view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, bottom: 34, left: 0, right: 0 } }}><OwnlevelThemeProvider initialMode="light"><Host /></OwnlevelThemeProvider></SafeAreaProvider>);
    await act(async () => { await entry.quick(f.data(), recordedMetric(f), 0.25); });
    await act(async () => { await entry.quick(f.data(), recordedMetric(f, 1), 2); });
    expect(view.getByLabelText('Registrado. Otra métrica: 102')).toBeTruthy(); expect(view.queryByLabelText(/^Registrado\. Agua: /)).toBeNull(); expect(view.queryByText(/anterior/i)).toBeNull();
    expect(view.getByRole('button', { name: 'Deshacer cambio de métrica' })).toBeTruthy(); expect(f.mutate).toHaveBeenCalledTimes(2);
    swipeDown();
    expect(view.queryByTestId('nutrition-metric-notice')).toBeNull(); expect(f.mutate).toHaveBeenCalledTimes(2); expect(recordedMetric(f, 1).value).toBe(102);
    f.controller.dispose();
  });
});
it('#891: no «Listo» bar over the keyboard, the ✓ in the header is the way out',async()=>{
  const {view}=await open();
  expect(view.getByLabelText('Valor de Agua').props.inputAccessoryViewID).toBeUndefined();
  expect(view.queryByLabelText('Cerrar teclado')).toBeNull();
  expect(view.getByLabelText('Guardar Agua')).toBeTruthy();
});
describe('#1038: a second record while another screen left one unresolved', () => {
  const otherId = '41100000-0000-4000-8000-000000000004';
  async function unresolved(f: ReturnType<typeof setup>) {
    const other = new DayWriteController({ mutate: f.mutate, read: f.read }, f.repository, () => {}, () => 'other:1');
    await other.initialize(); other.open('metrics', f.data()); other.changeMetric(otherId, 'value', '7');
    f.mutate.mockResolvedValueOnce(failure); await other.save(true);
    return other;
  }
  it('its sheet keeps what was typed, checks the earlier one first and saves only when asked again', async () => {
    const { f, view } = await open(setup(1)); fireEvent.changeText(view.getByLabelText('Valor de Agua'), '0,5');
    const other = await unresolved(f); await save(view);
    expect(f.mutate).toHaveBeenCalledTimes(1); expect(view.getByLabelText('Valor de Agua').props.value).toBe('0,5');
    expect(view.getByText(/Hay otro registro sin confirmar/)).toBeTruthy();
    await act(async () => { fireEvent.press(view.getByText('Comprobar el anterior')); });
    expect(f.mutate).toHaveBeenCalledTimes(2); expect(recordedMetric(f, 1).value).toBe(7); expect(recordedMetric(f).value).toBe(1);
    expect(view.getByLabelText('Valor de Agua').props.value).toBe('0,5'); expect(view.getByText(/ya se guardó/)).toBeTruthy();
    await save(view); expect(f.mutate).toHaveBeenCalledTimes(3); expect(recordedMetric(f).value).toBe(1.5); expect(view.queryByLabelText('Valor de Agua')).toBeNull();
    view.unmount(); other.dispose(); f.controller.dispose();
  });
  it('one sent with a tap opens its sheet with the value it was about to write', async () => {
    const f = setup(1); await f.controller.initialize(); const other = await unresolved(f);
    let entry!: ReturnType<typeof useMetricEntry>;
    function Tap() {
      const state = useSyncExternalStore(f.controller.subscribe, f.controller.getSnapshot), value = useMetricEntry(f.controller, date);
      useEffect(() => { entry = value; });
      return value.entry && state.draft && !state.background ? <MetricEntrySheet id={value.entry.id} controller={f.controller} state={state} onClose={value.close} /> : null;
    }
    const view = render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, bottom: 34, left: 0, right: 0 } }}><OwnlevelThemeProvider initialMode="light"><Tap /></OwnlevelThemeProvider></SafeAreaProvider>);
    await act(async () => { await entry.quick(f.data(), recordedMetric(f), 0.25); });
    expect(f.mutate).toHaveBeenCalledTimes(1); expect(view.getByLabelText('Valor de Agua').props.value).toBe('1,25'); expect(view.getByText(/Hay otro registro sin confirmar/)).toBeTruthy();
    view.unmount(); other.dispose(); f.controller.dispose();
  });
});
