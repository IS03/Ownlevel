import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import type { PlannedMeal } from '@/api/nutrition-plan';
import { PlanController, type PlanApi } from './plan-controller';
import { PlannedSheet, type PlannedTarget } from './planned-sheet';

const mockToday = '2026-10-02';
let mockLive: PlannedMeal[] = [];
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: null }) }));
jest.mock('./use-plan-controller', () => ({ usePlannedMeals: () => ({ meals: mockLive }) }));
jest.mock('./day-format', () => ({ ...jest.requireActual<typeof import('./day-format')>('./day-format'), nutritionToday: () => mockToday }));
jest.mock('./day-calendar', () => ({ NutritionMonthSheet: () => null }));
jest.mock('./meal-timing-model', () => ({ ...jest.requireActual<typeof import('./meal-timing-model')>('./meal-timing-model'), loadTime: (date: string) => date === '2026-10-02' ? '2026-10-02T14:25:00-03:00' : undefined }));
// The native clock has its own tests; here what it is given and what it hands back.
const mockTiming = jest.fn();
jest.mock('./meal-timing', () => ({ MealTiming: (props: unknown) => { mockTiming(props); return null; } }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
const base = { calories: 200, proteinG: 10, carbsG: null, fatG: 3 }, V = '2026-10-01T12:00:00.000000Z', V2 = '2026-10-01T13:00:00.000000Z', id = '96100000-0000-4000-8000-000000000001', op = '96100000-0000-4000-8000-000000000009';
const meal: PlannedMeal = { id, updatedAt: V, mealLabel: 'dinner', time: '21:00', title: 'Tarta', description: null, quantity: 1, unit: null, precision: null, ...base, base: { ...base, quantity: 1 }, source: 'same' };
const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' } as const;
async function setup(target: Partial<PlannedTarget> = {}) {
  const eat = jest.fn<PlanApi['eat']>(async i => ({ status: 'ok', meta, data: { status: 'eaten', operationId: op, date: mockToday, id: i.id, meal: { id: op, updatedAt: V } } }));
  const change = jest.fn<PlanApi['change']>(async i => ({ status: 'ok', meta, data: i.operation === 'remove' ? { status: 'removed', id: i.id, date: mockToday } : { status: 'saved', id: i.id, date: mockToday, updatedAt: V2 } }));
  const controller = new PlanController({ eat, change, create: jest.fn<PlanApi['create']>(), undo: jest.fn<PlanApi['undo']>() }, { read: async () => null, write: async () => {}, clear: async () => {} }, () => {}, () => 'key');
  await controller.initialize();
  const element = () => <OwnlevelThemeProvider initialMode="light"><PlannedSheet target={{ meal, date: mockToday, mode: 'eat', ...target }} controller={controller} state={controller.getSnapshot()} onClose={() => {}} /></OwnlevelThemeProvider>;
  const view = render(element()); controller.subscribe(() => view.rerender(element()));
  return { eat, change };
}
beforeEach(() => { mockLive = [meal]; mockTiming.mockClear(); jest.restoreAllMocks(); });

describe('Hoja de lo previsto (#961)', () => {
  it('«Lo comí» proposes now, never the planned time, and scales what is known', async () => {
    const { eat } = await setup();
    fireEvent.press(screen.getByLabelText('Más cantidad'));
    expect(screen.getByText('P 15 · C — · G 4,5')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Registrar · 300 kcal'));
    await waitFor(() => expect(eat).toHaveBeenCalledTimes(1));
    expect(eat.mock.calls[0][0]).toEqual({ idempotencyKey: 'key', id, updatedAt: V, quantity: 1.5, mealLabel: 'dinner', time: '14:25' });
  });
  it('on a past day it stays without a time unless one is chosen', async () => {
    const { eat } = await setup({ date: '2026-09-30' });
    expect(mockTiming.mock.calls.at(-1)![0]).toMatchObject({ date: '2026-09-30', value: { mealLabel: 'dinner' } });
    expect((mockTiming.mock.calls.at(-1)![0] as { value: object }).value).not.toHaveProperty('consumedAt');
    fireEvent.press(screen.getByLabelText('Registrar · 200 kcal'));
    await waitFor(() => expect(eat.mock.calls[0]?.[0].time).toBeNull());
  });
  it('edits quantity, moment and planned time, with the version that is stored now', async () => {
    mockLive = [{ ...meal, updatedAt: V2 }];
    const { change } = await setup({ mode: 'edit' });
    act(() => (mockTiming.mock.calls.at(-1)![0] as { onChange: (l: string, t: string, d: boolean) => void }).onChange('lunch', '2026-10-02T13:00:00-03:00', true));
    fireEvent.changeText(screen.getByLabelText('Cantidad, porción'), '2'); fireEvent.press(screen.getByLabelText('Guardar'));
    await waitFor(() => expect(change.mock.calls[0]?.[0]).toEqual({ idempotencyKey: 'key', id, updatedAt: V2, operation: 'edit', date: mockToday, mealLabel: 'lunch', time: '13:00', quantity: 2 }));
  });
  it('does not send a quantity that is not one', async () => {
    const { eat } = await setup();
    fireEvent.changeText(screen.getByLabelText('Cantidad, porción'), 'x');
    expect(screen.getByText('Ingresá una cantidad positiva, con hasta tres decimales.')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Registrar')); expect(eat).not.toHaveBeenCalled();
  });
  it('a saved meal that changed is only brought in when asked', async () => {
    mockLive = [{ ...meal, source: 'changed' }];
    const { change } = await setup({ mode: 'edit' }); expect(change).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText('Traer los valores actuales'));
    await waitFor(() => expect(change.mock.calls[0]?.[0].operation).toBe('refresh'));
  });
  it('«Quitar» asks first', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { change } = await setup({ mode: 'edit' });
    fireEvent.press(screen.getByLabelText('Quitar')); expect(change).not.toHaveBeenCalled();
    act(() => alert.mock.calls[0][2]!.find(b => b.text === 'Quitar')!.onPress!());
    await waitFor(() => expect(change.mock.calls[0]?.[0].operation).toBe('remove'));
  });
});
