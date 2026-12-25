import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Modal, StyleSheet } from 'react-native';
import * as ReactNative from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import type { MobileNutritionDayResponse } from '@/api/nutrition-day';
import { MealCopyController, type CopyApi } from './copy-controller';
import { PlanController, type PlanApi } from './plan-controller';
import type { StoredCopy } from './copy-storage';
import type { CopyRequest } from './copy-model';
import { CopySheet } from './copy-sheet';
import { nutritionFixture } from './day-fixture.test-helper';
import { useCopyNotice } from './use-copy-notice';
import { MEAL_NOTICE_MS } from './use-meal-notice';

const mockToday = '2026-10-02';
let mockDay: (date: string) => MobileNutritionDayResponse;
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: null }) }));
jest.mock('./day-format', () => ({ ...jest.requireActual<typeof import('./day-format')>('./day-format'), nutritionToday: () => mockToday }));
jest.mock('./day-resource', () => ({ useNutritionDayResource: (_client: unknown, date: string) => ({ state: { status: 'ready', current: { data: mockDay(date) } } }) }));
// The calendar has its own tests (future days are disabled there); here it only hands back a day.
jest.mock('./day-calendar', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { NutritionMonthSheet: ({ onSelect }: { onSelect: (d: string) => void }) => <><Text onPress={() => onSelect('2026-09-28')}>elegir 28</Text><Text onPress={() => onSelect('2026-10-05')}>elegir 5</Text></> };
});
jest.mock('@expo/ui/swift-ui', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Host: View, DatePicker: (props: object) => <View {...props} testID="clock" /> };
});
const meal = (n: number, patch = {}) => {
  const day = nutritionFixture('2026-10-01').nutrition;
  if (day.status !== 'ok' || day.data.dayState !== 'recorded') throw new Error('fixture');
  return { ...day.data.meals[0], id: `41100000-0000-4000-8000-00000000000${n}`, title: `Comida ${n}`, mealLabel: 'lunch' as const, ...patch };
};
const request: CopyRequest = { sourceDate: '2026-10-01', title: 'Copiar almuerzo', meals: [meal(1), meal(2, { proteinG: 12 }), meal(3, { calories: null })] };
async function setup(copyRequest = request) {
  let stored: StoredCopy | null = null;
  const copy = jest.fn<CopyApi['copy']>(async sent => ({ status: 'ok', meta: { durationMs: 1, httpStatus: 201, outcome: 'ok' }, data: { status: 'copied', operationId: '41100000-0000-4000-8000-000000000099', sourceDate: sent.sourceDate, date: sent.date, meals: sent.meals.map(m => ({ id: m.id, updatedAt: m.updatedAt })) } }));
  const controller = new MealCopyController({ copy, undo: jest.fn<CopyApi['undo']>(async sent => ({ status: 'ok', meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' }, data: { status: 'undone', operationId: sent.operationId, date: mockToday, removedMealIds: [] } })) },
    { read: async () => stored, write: async row => { stored = row; }, clear: async () => { stored = null; } }, () => {}, () => 'key');
  const create = jest.fn<PlanApi['create']>(async sent => ({ status: 'ok', meta: { durationMs: 1, httpStatus: 201, outcome: 'ok' }, data: { status: 'planned', operationId: '41100000-0000-4000-8000-000000000098', date: sent.date, meals: sent.copy!.meals.map(m => ({ id: m.id, updatedAt: m.updatedAt })) } }));
  const plans = new PlanController({ create, change: jest.fn<PlanApi['change']>(), eat: jest.fn<PlanApi['eat']>(), undo: jest.fn<PlanApi['undo']>() }, { read: async () => null, write: async () => {}, clear: async () => {} }, () => {}, () => 'plan');
  await controller.initialize(); await plans.initialize();
  const onClose = jest.fn();
  const element = () => <OwnlevelThemeProvider initialMode="light"><CopySheet plans={{ controller: plans, state: plans.getSnapshot() }} request={copyRequest} controller={controller} state={controller.getSnapshot()} onClose={onClose} /></OwnlevelThemeProvider>;
  const view = render(element()); controller.subscribe(() => view.rerender(element())); plans.subscribe(() => view.rerender(element()));
  return { copy, create, controller, onClose };
}
const pickPast = () => { fireEvent.press(screen.getByLabelText('Destino: Hoy')); fireEvent.press(screen.getByText('elegir 28')); };
beforeEach(() => { mockDay = date => nutritionFixture(date); });
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

describe('«Copiar a…» sheet', () => {
  it('to a day ahead they only go as planned: no real meal, no time', async () => {
    const { copy, create } = await setup();
    fireEvent.press(screen.getByLabelText('Destino: Hoy')); fireEvent.press(screen.getByText('elegir 5'));
    expect(screen.getByText(/Quedan como previstas/)).toBeTruthy(); expect(screen.queryByText('Sin hora')).toBeNull();
    fireEvent.press(screen.getByLabelText(/^Prever 2 comidas para lun 5/));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][0]).toEqual({ idempotencyKey: 'plan', date: '2026-10-05', selection: null, copy: { sourceDate: '2026-10-01', meals: [1, 2].map(n => ({ id: meal(n).id, updatedAt: meal(n).updatedAt, mealLabel: 'lunch' })) } });
    expect(copy).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.UNSAFE_getAllByType(Modal)[0].props.visible).toBe(false));
  });
  it('defaults to today without a time, lists what goes with honest totals and says what stays out', async () => {
    const { copy, onClose } = await setup();
    expect(screen.getByText('Comida 1')).toBeTruthy(); expect(screen.queryByText('Comida 3')).toBeNull();
    expect(screen.getByText('1 comida sin calorías no se copia.')).toBeTruthy();
    expect(screen.getByText('Total · 400 kcal')).toBeTruthy(); expect(screen.getByText(/Proteína 12 g · parcial/)).toBeTruthy();
    expect(screen.queryByText('Sin hora')).toBeNull();
    fireEvent.press(screen.getByLabelText('Copiar 2 comidas a hoy'));
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(1));
    expect(copy.mock.calls[0][0]).toMatchObject({ date: mockToday, meals: [{ time: null }, { time: null }] });
    await waitFor(() => expect(screen.UNSAFE_getAllByType(Modal)[0].props.visible).toBe(false));
    fireEvent(screen.UNSAFE_getAllByType(Modal)[0], 'dismiss'); expect(onClose).toHaveBeenCalled();
  });
  it('on a past day the time is optional: «Sin hora» unless it is chosen, and it can be cleared', async () => {
    const { copy } = await setup(); pickPast();
    fireEvent.press(screen.getByLabelText('Hora de Almuerzo: Sin hora'));
    expect(screen.getByTestId('clock').props.selection.getHours()).toBe(13);
    fireEvent.press(screen.getByText('Cancelar')); expect(screen.getByLabelText('Hora de Almuerzo: Sin hora')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Hora de Almuerzo: Sin hora')); fireEvent.press(screen.getByText('Elegir esta hora'));
    fireEvent.press(screen.getByLabelText('Hora de Almuerzo: 13:00')); fireEvent.press(screen.getByText('Dejar sin hora'));
    fireEvent.press(screen.getByLabelText('Hora de Almuerzo: Sin hora')); fireEvent.press(screen.getByText('Elegir esta hora'));
    fireEvent.press(screen.getByLabelText(/^Copiar 2 comidas a lun/));
    await waitFor(() => expect(copy.mock.calls[0][0]).toMatchObject({ date: '2026-09-28', meals: [{ time: '13:00' }, { time: '13:00' }] }));
  });
  it('warns about a day with a historical summary before confirming', async () => {
    mockDay = date => { const day = nutritionFixture(date); if (date !== mockToday && day.nutrition.status === 'ok' && day.nutrition.data.dayState === 'recorded') day.nutrition.data.meals[0].entryKind = 'legacy_daily_summary'; return day; };
    const { copy } = await setup(); pickPast();
    expect(screen.getByText('Ese día tiene un resumen histórico y no admite comidas. Elegí otra fecha.')).toBeTruthy();
    fireEvent.press(screen.getByLabelText(/^Copiar 2 comidas a lun/)); expect(copy).not.toHaveBeenCalled();
  });
  it('says it when the day is the same one, without blocking', async () => {
    await setup({ ...request, sourceDate: mockToday });
    expect(screen.getByText('Ya están en este día: se van a sumar otra vez.')).toBeTruthy();
  });
  it('an unknown result keeps the sheet with one way out: check the same attempt', async () => {
    const { copy } = await setup();
    copy.mockResolvedValueOnce({ status: 'unavailable', reason: 'timeout', meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' } });
    fireEvent.press(screen.getByLabelText('Copiar 2 comidas a hoy'));
    await screen.findByText('No sabemos si se copió. Comprobalo antes de volver a copiar.');
    expect(screen.queryByLabelText('Copiar 2 comidas a hoy')).toBeNull();
    await act(async () => { fireEvent.press(screen.getByText('Comprobar')); });
    expect(copy.mock.calls.map(([i]) => i.idempotencyKey)).toEqual(['key', 'key']);
  });
  it('stacks names and values with large text', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 2 });
    await setup();
    expect(StyleSheet.flatten(screen.getByLabelText('Comida 1, 200 kcal').props.style)).toMatchObject({ flexDirection: 'column' });
  });
});
describe('the copy notice', () => {
  it('offers one «Deshacer» for the group during its window, then a brief confirmation', async () => {
    jest.useFakeTimers();
    const { controller } = await setup();
    const { result } = renderHook(() => useCopyNotice(controller));
    const copy = () => act(async () => { await controller.copy(idempotencyKey => ({ idempotencyKey, sourceDate: '2026-10-01', date: mockToday, meals: request.meals.slice(0, 2).map(m => ({ id: m.id, updatedAt: m.updatedAt, mealLabel: 'lunch', time: null })) })); });
    await copy(); expect(result.current.notice?.message).toBe('2 comidas copiadas a hoy');
    await act(async () => { result.current.undo(); await jest.advanceTimersByTimeAsync(1); }); expect(result.current.notice?.message).toBe('Copia deshecha');
    act(() => { jest.advanceTimersByTime(1600); }); expect(result.current.notice).toBeNull();
    await copy(); act(() => { jest.advanceTimersByTime(MEAL_NOTICE_MS); }); expect(result.current.notice).toBeNull();
  });
});
