import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { Alert, Modal } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OwnlevelThemeProvider } from '@/design-system';
import type { PersonalFood } from '@/api/nutrition-food';
import { FoodController, type FoodApi } from './food-controller';
import { FoodIntentRepository } from './food-storage';
import { foodReceipt, personalFood } from './food-fixture.test-helper';
import { quickOptions } from './quick-fixture.test-helper';
import { nutritionFixture } from './day-fixture.test-helper';
import { PlateEditor } from './plate-editor';
import { PlateController, type PlateApi } from './plate-controller';
import { PlateIntentRepository } from './plate-storage';

jest.mock('./day-resource', () => ({ useNutritionDayResource: () => ({ state: { status: 'loading' } }) }));
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: null }) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

/** N6 · «Nuevo alimento» inside Plato. Synthetic foods only. */
const DATE = '2026-11-20', meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
const bread: PersonalFood = { ...personalFood, id: '42200000-0000-4000-8000-000000000201', version: '1'.repeat(64), name: 'PAN LACTAL', servingQuantity: 1, servingUnit: 'rebanada', calories: 65 };
const storage = () => {
  const map = new Map<string, string>();
  return { getItem: async (k: string) => map.get(k) ?? null, setItem: async (k: string, v: string) => { map.set(k, v); }, removeItem: async (k: string) => { map.delete(k); } };
};
async function fixture(created: Partial<PersonalFood> = {}) {
  const hummus: PersonalFood = { ...personalFood, id: foodReceipt.id, name: 'HUMMUS', servingQuantity: 100, servingUnit: 'g', calories: 166, ...created };
  const catalog = [bread];
  const foodApi = {
    list: jest.fn<FoodApi['list']>().mockImplementation(async () => ({ status: 'ok', data: { status: 'ok', foods: [...catalog] }, meta })),
    detail: jest.fn<FoodApi['detail']>().mockResolvedValue({ status: 'ok', data: { status: 'ok', food: hummus }, meta }),
    write: jest.fn<FoodApi['write']>().mockImplementation(async () => { catalog.push(hummus); return { status: 'ok', data: foodReceipt, meta }; }),
  };
  const plateApi: PlateApi = {
    foods: jest.fn<PlateApi['foods']>().mockImplementation(async () => ({ status: 'ok', data: { status: 'ok', foods: [...catalog] }, meta }) as never),
    saved: jest.fn<PlateApi['saved']>().mockResolvedValue({ status: 'ok', data: { ...quickOptions(), saved: { status: 'ok', items: [] } }, meta }),
    preview: jest.fn<PlateApi['preview']>(), confirm: jest.fn<PlateApi['confirm']>(),
    read: jest.fn<PlateApi['read']>().mockImplementation(async d => ({ status: 'ok', data: nutritionFixture(d), meta })),
  };
  let key = 0;
  const foods = new FoodController(foodApi, new FoodIntentRepository(storage(), 'owner'), () => `food:${++key}`);
  const plate = new PlateController(plateApi, new PlateIntentRepository(storage(), 'owner'), jest.fn<() => void>(), () => 'plate:1');
  const ui = () => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <OwnlevelThemeProvider initialMode="light"><PlateEditor controller={plate} state={plate.getSnapshot()} food={{ controller: foods, state: foods.getSnapshot() }} /></OwnlevelThemeProvider>
  </SafeAreaProvider>;
  const view = render(ui());
  plate.subscribe(() => view.rerender(ui())); foods.subscribe(() => view.rerender(ui()));
  await act(async () => { await foods.initialize(); await plate.initialize(); plate.open(DATE); });
  // A plate in progress: two slices of bread, its own name.
  act(() => { fireEvent.press(view.getByLabelText('Agregar PAN LACTAL al plato')); });
  act(() => { fireEvent.press(view.getByLabelText('Sumar PAN LACTAL')); plate.rename('Picada'); });
  return { plate, plateApi, foods, foodApi, view, hummus };
}
const items = (plate: PlateController) => plate.getSnapshot().draft!.items.map(item => [item.source.kind === 'food' ? item.source.food.name : '', item.quantity]);
const fill = (view: ReturnType<typeof render>, name: string | null, calories = '166') => {
  if (name !== null) fireEvent.changeText(view.getByLabelText('Nombre'), name);
  if (calories) fireEvent.changeText(view.getByLabelText('Calorías'), calories);
};
const save = async (view: ReturnType<typeof render>) => { await act(async () => { fireEvent.press(view.getByTestId('food-save')); }); };

describe('N6 · a new food without leaving Plato', () => {
  it('creates it inside the same sheet, adds it after what was there and keeps everything else', async () => {
    const { plate, plateApi, foods, foodApi, view } = await fixture();
    fireEvent.changeText(view.getByLabelText('Buscar en tus alimentos'), 'hummus');
    await act(async () => { fireEvent.press(view.getByText('Nuevo alimento')); });
    // One native sheet: the form is drawn in the plate's own, and what was searched is its name.
    expect(view.UNSAFE_getAllByType(Modal)).toHaveLength(1);
    expect(view.getByTestId('food-editor')).toBeTruthy();
    expect(view.getByLabelText('Nombre').props.value).toBe('hummus');
    expect(items(plate)).toEqual([['PAN LACTAL', '2']]);
    fill(view, null);
    expect(view.getByText('Guardar y sumar al plato')).toBeTruthy();
    await save(view);
    await waitFor(() => expect(view.queryByTestId('food-editor')).toBeNull());
    expect(items(plate)).toEqual([['PAN LACTAL', '2'], ['HUMMUS', '100']]);
    expect(plate.getSnapshot()).toMatchObject({ open: true, draft: { title: 'Picada', date: DATE } });
    // In the list it already wears its amount instead of «+».
    expect(view.getByTestId(`plate-amount-${foodReceipt.id}`)).toBeTruthy();
    expect(view.queryByLabelText('Agregar HUMMUS al plato')).toBeNull();
    expect(foods.getSnapshot()).toMatchObject({ open: false, inside: false, intent: null, message: null });
    // Creating a food registers nothing: one catalog write, no plate sent.
    expect(foodApi.write).toHaveBeenCalledTimes(1);
    expect(foodApi.write.mock.calls[0]![0]).toMatchObject({ operation: 'create', idempotencyKey: 'food:1' });
    expect(plateApi.confirm).not.toHaveBeenCalled();
  });

  it('nothing found: the empty list offers to create it with that name, inside the plate', async () => {
    const { plate, view } = await fixture();
    fireEvent.changeText(view.getByLabelText('Buscar en tus alimentos'), 'hummus');
    await act(async () => { fireEvent.press(view.getByLabelText('Crear alimento hummus')); });
    expect(view.UNSAFE_getAllByType(Modal)).toHaveLength(1); expect(view.getByLabelText('Nombre').props.value).toBe('hummus');
    expect(items(plate)).toEqual([['PAN LACTAL', '2']]);
  });

  it('leaving the form, by its button or swiping down, goes back to the plate as it was and writes nothing', async () => {
    const { plate, foods, foodApi, view } = await fixture();
    await act(async () => { fireEvent.press(view.getByText('Nuevo alimento')); });
    fireEvent.press(view.getByLabelText('Cerrar edición'));
    expect(view.queryByTestId('food-editor')).toBeNull();
    await act(async () => { fireEvent.press(view.getByText('Nuevo alimento')); });
    fill(view, 'Hummus');
    act(() => { fireEvent(view.UNSAFE_getByType(Modal), 'requestClose'); });
    expect(view.queryByTestId('food-editor')).toBeNull();
    expect(plate.getSnapshot().open).toBe(true);
    expect(items(plate)).toEqual([['PAN LACTAL', '2']]);
    // The swiped draft is kept, like in the library.
    await act(async () => { fireEvent.press(view.getByText('Nuevo alimento')); });
    expect(view.getByLabelText('Nombre').props.value).toBe('Hummus');
    expect(foods.getSnapshot().inside).toBe(true);
    expect(foodApi.write).not.toHaveBeenCalled();
  });

  it('an unknown outcome is checked with the same attempt and adds the food once', async () => {
    const { plate, foodApi, view } = await fixture();
    foodApi.write.mockImplementationOnce(async () => { throw new Error('offline'); });
    await act(async () => { fireEvent.press(view.getByText('Nuevo alimento')); });
    fill(view, 'Hummus'); await save(view);
    await waitFor(() => expect(view.getByText('Comprobar intento de catálogo')).toBeTruthy());
    fireEvent.press(view.getByText('Volver · conservar intento'));
    expect(items(plate)).toEqual([['PAN LACTAL', '2']]);
    // Asking for a new one again shows the unconfirmed one first: it is never typed and sent twice.
    await act(async () => { fireEvent.press(view.getByText('Nuevo alimento')); });
    await act(async () => { fireEvent.press(view.getByText('Comprobar intento de catálogo')); });
    await waitFor(() => expect(view.queryByTestId('food-editor')).toBeNull());
    expect(items(plate)).toEqual([['PAN LACTAL', '2'], ['HUMMUS', '100']]);
    expect(foodApi.write.mock.calls.map(([intent]) => intent.idempotencyKey)).toEqual(['food:1', 'food:1']);
  });

  it('a name that already exists stays in the form and leaves the plate alone', async () => {
    const { plate, foodApi, view } = await fixture();
    foodApi.write.mockResolvedValueOnce({ status: 'conflict', code: 'FOOD_NAME_EXISTS', message: 'Ya tenés un alimento con ese nombre.', meta });
    await act(async () => { fireEvent.press(view.getByText('Nuevo alimento')); });
    fill(view, 'PAN LACTAL'); await save(view);
    await waitFor(() => expect(view.getByText('Ya tenés un alimento con ese nombre.')).toBeTruthy());
    expect(view.getByTestId('food-editor')).toBeTruthy();
    expect(items(plate)).toEqual([['PAN LACTAL', '2']]);
  });

  it('an explicit 0 kcal is not a missing value: the food goes into the plate', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    try {
      const { plate, view, foodApi } = await fixture({ calories: 0 });
      await act(async () => { fireEvent.press(view.getByText('Nuevo alimento')); });
      fill(view, 'Hummus', '0'); await save(view);
      await waitFor(() => expect(view.queryByTestId('food-editor')).toBeNull());
      expect(foodApi.write.mock.calls[0][0].fields).toMatchObject({ calories: 0 });
      expect(items(plate).map(([name]) => name)).toEqual(['PAN LACTAL', 'HUMMUS']);
      expect(alert).not.toHaveBeenCalled();
    } finally { alert.mockRestore(); }
  });

  it('a food without calories is saved but cannot go into the plate, and says so', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    try {
      const { plate, view } = await fixture({ calories: null, proteinG: 8 });
      await act(async () => { fireEvent.press(view.getByText('Nuevo alimento')); });
      fill(view, 'Hummus', ''); fireEvent.changeText(view.getByLabelText('Proteína (g)'), '8'); await save(view);
      await waitFor(() => expect(view.queryByTestId('food-editor')).toBeNull());
      expect(alert).toHaveBeenCalledWith('Alimento guardado', '«HUMMUS» quedó en tus alimentos. Sin calorías cargadas no se puede sumar al plato.');
      expect(items(plate)).toEqual([['PAN LACTAL', '2']]);
      expect(view.getByText('HUMMUS')).toBeTruthy();
      expect(plate.getSnapshot().message).toBeNull();
    } finally { alert.mockRestore(); }
  });
});
