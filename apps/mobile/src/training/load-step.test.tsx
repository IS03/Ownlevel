import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, renderHook } from '@testing-library/react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import { SET_STEPS } from './active-session-model';
import { chosenLoadStep, LOAD_STEP_OPTIONS, loadStepLabel, loadStepUnit, normalizeLoadSteps, withLoadStep } from './load-step';
import { LoadStepMenu } from './load-step-menu';
import { loadSteps, loadStepsKey, useLoadStep, type LoadStepSetting } from './load-step-storage';

let mockOwner: string | null = 'ana';
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: mockOwner ? { user: { id: mockOwner } } : null }) }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() } }));
jest.mock('./load-step-menu', () => jest.requireActual('./load-step-menu.tsx'));
const settle = () => act(async () => { await new Promise(resolve => setImmediate(resolve)); });
beforeEach(async () => { mockOwner = 'ana'; loadSteps.forget(); await AsyncStorage.clear(); });

describe('la regla', () => {
  it('offers a step for kilos and plates of a stack; time and bodyweight keep the factory one', () => {
    expect([null, 'Peso total', 'Por mancuerna', 'Total con barra', 'Lingotes (no kg)', 'Tiempo (segundos)', 'Peso corporal'].map(loadStepUnit)).toEqual(['kg', 'kg', 'kg', 'kg', 'placas', null, null]);
    expect(Object.values(LOAD_STEP_OPTIONS).flat().every(step => step > 0)).toBe(true);
  });
  it('a step chosen in another unit stops applying and comes back with its unit', () => {
    const steps = withLoadStep({}, 'press', 'kg', 1.25);
    expect(chosenLoadStep(steps, 'press', 'Por mancuerna')).toBe(1.25);
    for (const mode of ['Lingotes (no kg)', 'Tiempo (segundos)', 'Peso corporal']) expect(chosenLoadStep(steps, 'press', mode)).toBeNull();
    expect(chosenLoadStep(steps, 'press', 'Peso total')).toBe(1.25);
    expect(chosenLoadStep(steps, 'remo', 'Peso total')).toBeNull();
    expect(chosenLoadStep(steps, 'constructor', 'Peso total')).toBeNull();
    expect(withLoadStep(steps, 'press', 'kg', null)).toEqual({});
  });
  it('what is stored wrong is the factory step, never zero', () => {
    expect(normalizeLoadSteps({ a: { step: 0, unit: 'kg' }, b: { step: 1, unit: 's' }, c: { step: '1', unit: 'kg' }, d: null, e: { step: 5, unit: 'kg' }, f: { step: 5, unit: 'placas' } })).toEqual({ e: { step: 5, unit: 'kg' } });
    for (const value of [null, [], 'x', 3]) expect(normalizeLoadSteps(value)).toEqual({});
    expect([loadStepLabel(1.25, 'kg'), loadStepLabel(1, 'placas'), loadStepLabel(2, 'placas')]).toEqual(['1,25 kg', '1 placa', '2 placas']);
  });
});

describe('en el dispositivo', () => {
  const read = (exercise = 'press', mode: string | null = 'Peso total') => renderHook(({ id, weightMode }: { id: string; weightMode: string | null }) => useLoadStep(id, weightMode), { initialProps: { id: exercise, weightMode: mode } });
  const pick = (setting: LoadStepSetting | null, label: string) => act(() => setting!.choices.find(choice => choice.label === label)!.choose());
  it('is kept by account and by exercise', async () => {
    const press = read(); await settle();
    expect(press.result.current).toMatchObject({ step: SET_STEPS.kg.step, label: '2,5 kg' });
    expect(press.result.current!.choices.map(choice => choice.label)).toEqual(['De fábrica · 2,5 kg', '0,5 kg', '1 kg', '1,25 kg', '2 kg', '2,5 kg', '5 kg']);
    expect(press.result.current!.choices.filter(choice => choice.selected).map(choice => choice.key)).toEqual(['factory']);
    pick(press.result.current, '1 kg'); await settle();
    expect(press.result.current!.step).toBe(1);
    expect(JSON.parse((await AsyncStorage.getItem(loadStepsKey('ana')))!)).toEqual({ press: { step: 1, unit: 'kg' } });
    expect(read('remo').result.current!.step).toBe(2.5);
    mockOwner = 'beto'; const other = read(); await settle();
    expect(other.result.current!.step).toBe(2.5); expect(await AsyncStorage.getItem(loadStepsKey('beto'))).toBeNull();
    // Another opening of the app.
    mockOwner = 'ana'; loadSteps.forget(); const again = read(); await settle();
    expect(again.result.current!.step).toBe(1);
    pick(again.result.current, 'De fábrica · 2,5 kg'); await settle();
    expect(again.result.current!.step).toBe(2.5); expect(await AsyncStorage.getItem(loadStepsKey('ana'))).toBe('{}');
  });
  it('a change of weight mode goes back to the factory step', async () => {
    const view = read(); await settle(); pick(view.result.current, '5 kg');
    view.rerender({ id: 'press', weightMode: 'Lingotes (no kg)' });
    expect(view.result.current).toMatchObject({ step: 2.5, label: '2,5 placas' });
    view.rerender({ id: 'press', weightMode: 'Tiempo (segundos)' }); expect(view.result.current).toBeNull();
    view.rerender({ id: 'press', weightMode: 'Peso total' }); expect(view.result.current!.step).toBe(5);
    mockOwner = null; view.rerender({ id: 'press', weightMode: 'Peso total' }); expect(view.result.current).toBeNull();
  });
  it('an unreadable record is never written over, and a failed save says so', async () => {
    const setItem = jest.fn(async () => { throw new Error('full'); });
    let broken = true;
    const store = loadSteps.store('ana', { getItem: async () => { if (broken) throw new Error('locked'); return null; }, setItem });
    const view = read(); await settle(); expect(store.getSnapshot().status).toBe('unreadable');
    expect(view.result.current).toMatchObject({ step: 2.5 });
    expect(view.result.current!.choices.map(choice => choice.key)).toEqual(['retry']); expect(setItem).not.toHaveBeenCalled();
    broken = false; pick(view.result.current, 'No pudimos leerlo. Reintentar'); await settle();
    pick(view.result.current, '1 kg'); await settle();
    expect(view.result.current).toMatchObject({ step: 1, unsaved: true });
  });
});

describe('el selector', () => {
  const setting = (choose: () => void): LoadStepSetting => ({ step: 2.5, label: '2,5 kg', unsaved: false, choices: [
    { key: 'factory', label: 'De fábrica · 2,5 kg', selected: true, choose }, { key: '1', label: '1 kg', selected: false, choose }] });
  it('elsewhere a short sheet has the same choices', () => {
    const choose = jest.fn(), view = render(<OwnlevelThemeProvider><LoadStepMenu name="Press" setting={setting(choose)} disabled={false} /></OwnlevelThemeProvider>);
    fireEvent.press(view.getByRole('button', { name: 'Paso de carga de Press: 2,5 kg' }));
    fireEvent.press(view.getByText('1 kg')); expect(choose).toHaveBeenCalledTimes(1); expect(view.queryByText('1 kg')).toBeNull();
  });
});
