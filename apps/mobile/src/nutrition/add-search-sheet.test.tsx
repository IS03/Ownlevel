import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { useState, useSyncExternalStore } from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Modal } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import type { FoodsResponse, PersonalFood } from '@/api/nutrition-food';
import type { MobileApiReadResult } from '@/api/results';
import type { QuickIntent, QuickOptions, QuickSelection } from '@/api/nutrition-quick';
import { AddSearchSheet, type AddSearch } from './add-search-sheet';
import { FoodController, type FoodApi } from './food-controller';
import { QuickController, type QuickApi } from './quick-controller';
import { PlanController, type PlanApi } from './plan-controller';
import { personalFood } from './food-fixture.test-helper';
import { nutritionFixture } from './day-fixture.test-helper';
import { quickDate, quickId, quickOption, quickOptions, quickPreview, quickReceipt } from './quick-fixture.test-helper';

jest.mock('./meal-timing', () => ({ MealTiming: () => null }));
jest.mock('./meal-projection', () => ({ MealProjection: () => null, MomentMeals: () => null }));
jest.mock('./meal-date-control', () => ({ MealDateControl: () => null }));
let mockToday = '2026-12-31';
jest.mock('./day-format', () => ({ ...jest.requireActual<typeof import('./day-format')>('./day-format'), nutritionToday: () => mockToday, loadableDay: (date: string) => date > mockToday ? mockToday : date }));
// The native segmented picker, as plain options.
jest.mock('@/settings/native-segmented', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SettingsSegmented: ({ options, onChange }: { options: { value: string; label: string }[]; onChange: (value: string) => void }) => options.map(o => <Text key={o.value} onPress={() => onChange(o.value)}>{o.label}</Text>) };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

const meta = { durationMs: 1, httpStatus: 200, outcome: 'ok' } as const;
const down = { status: 'unavailable', reason: 'network', meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' } } as const;
const store = () => { let value: unknown = null; return { read: async () => value, write: async (next: unknown) => { value = next; }, clear: async () => { value = null; } }; };
const readOptions = jest.fn<QuickApi['options']>(), readFoods = jest.fn<FoodApi['list']>(), confirm = jest.fn<QuickApi['confirm']>(), readDay = jest.fn<QuickApi['read']>();
const options = (change: Partial<QuickOptions> = {}) => ({ status: 'ok', data: { ...quickOptions(), ...change }, meta }) as MobileApiReadResult<QuickOptions>;
const foodsOk = (foods: PersonalFood[] = [personalFood]) => ({ status: 'ok', data: { status: 'ok', foods }, meta }) as MobileApiReadResult<FoodsResponse>;

const createPlan = jest.fn<PlanApi['create']>();
async function setup(pinnedIds: string[] = [], date = quickDate) {
  const plans = new PlanController({ create: createPlan, change: jest.fn<PlanApi['change']>(), eat: jest.fn<PlanApi['eat']>(), undo: jest.fn<PlanApi['undo']>() }, store() as never, () => {}, () => 'plan-key');
  await plans.initialize();
  const quick = new QuickController({ options: readOptions, preview: async (s: QuickSelection) => ({ status: 'ok', data: quickPreview(s), meta }) as never, confirm, read: readDay }, store() as never, () => {});
  const foods = new FoodController({ list: readFoods, detail: async () => down as never, write: async () => down as never }, store() as never);
  const methods = { onManual: jest.fn(), onQuick: jest.fn(), onFood: jest.fn(), onPlate: jest.fn() }, onManual = jest.fn();
  await quick.initialize(); await foods.initialize();
  function Harness() {
    const quickState = useSyncExternalStore(quick.subscribe, quick.getSnapshot), foodState = useSyncExternalStore(foods.subscribe, foods.getSnapshot), planState = useSyncExternalStore(plans.subscribe, plans.getSnapshot);
    const [search, setSearch] = useState<AddSearch | null>({ date, confirming: false, leaving: null });
    if (search?.confirming && !quickState.open) setSearch(null);
    return <OwnlevelThemeProvider initialMode="light">{search ? <AddSearchSheet plans={{ controller: plans, state: planState }} search={search} onChange={setSearch} quick={{ controller: quick, state: quickState }} foods={{ controller: foods, state: foodState }} pinnedIds={pinnedIds} methods={methods} onManual={onManual} /> : null}</OwnlevelThemeProvider>;
  }
  quick.prepare(); void foods.load();
  const view = render(<Harness />); await act(async () => {});
  const type = (text: string) => fireEvent.changeText(view.getByLabelText('Buscar comida o alimento'), text);
  return { view, plans, quick, foods, methods, onManual, type };
}

describe('Hoja «Agregar» (#949)', () => {
  beforeEach(() => { readOptions.mockReset().mockResolvedValue(options()); readFoods.mockReset().mockResolvedValue(foodsOk()); confirm.mockReset(); readDay.mockReset().mockResolvedValue(down as never); });

  it('empty shows the pinned meals and the four methods; a method opens only once the sheet is gone', async () => {
    const { view, methods } = await setup([quickId]);
    expect(view.getByTestId('add-search-pinned')).toBeTruthy(); expect(view.getByText('PASTA')).toBeTruthy();
    for (const label of ['A mano', 'Rápido', 'Alimento por cantidad', 'Plato']) expect(view.getByText(label)).toBeTruthy();
    fireEvent.press(view.getByText('Plato')); expect(methods.onPlate).not.toHaveBeenCalled();
    act(() => { fireEvent(view.UNSAFE_getByType(Modal), 'dismiss'); });
    expect(methods.onPlate).toHaveBeenCalledTimes(1); expect(view.queryByTestId('add-search')).toBeNull();
  });
  it('typing mixes both types with their label and never reads again', async () => {
    readOptions.mockResolvedValue(options({ saved: { status: 'ok', items: [{ ...quickOption(), name: 'Café con leche' }] } }));
    const { view, type } = await setup();
    for (const text of ['c', 'ca', 'cafe']) type(text);
    expect(view.getByLabelText('CAFÉ, Alimento, 22,5 kilocalorías')).toBeTruthy(); expect(view.getByLabelText('Café con leche, Comida, 300 kilocalorías')).toBeTruthy();
    expect(readOptions).toHaveBeenCalledTimes(1); expect(readFoods).toHaveBeenCalledTimes(1);
  });
  it('a result opens its own confirmation for that day, writes nothing by itself, and going back keeps the text', async () => {
    const { view, quick, type } = await setup();
    type('cafe'); await act(async () => { fireEvent.press(view.getByTestId(`add-result-food:${personalFood.id}`)); });
    expect(view.getByTestId('quick-meal-editor')).toBeTruthy();
    expect(quick.getSnapshot().draft).toMatchObject({ date: quickDate, option: { source: { kind: 'food', id: personalFood.id, version: personalFood.version } } });
    expect(confirm).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(view.getByLabelText('Volver')); });
    expect(view.getByLabelText('Buscar comida o alimento').props.value).toBe('cafe'); expect(view.getByTestId(`add-result-food:${personalFood.id}`)).toBeTruthy();
    expect(quick.getSnapshot().open).toBe(false);
  });
  it('confirming twice sends one registration with its key and the version that was read; an unknown outcome is kept', async () => {
    confirm.mockResolvedValue(down as never);
    const { view, quick, type } = await setup();
    type('pasta'); await act(async () => { fireEvent.press(view.getByTestId(`add-result-saved:${quickId}`)); });
    const save = await view.findByText(/Agregar al día ·/);
    await waitFor(() => expect(quick.getSnapshot().preview).not.toBeNull());
    await act(async () => { fireEvent.press(save); fireEvent.press(save); });
    expect(confirm).toHaveBeenCalledTimes(1);
    const intent = confirm.mock.calls[0]![0] as QuickIntent;
    expect(intent).toMatchObject({ operation: 'register', date: quickDate, source: { kind: 'saved', id: quickId, version: 'a'.repeat(64) } }); expect(intent.idempotencyKey).toBeTruthy();
    expect(quick.getSnapshot().phase).toBe('uncertain'); expect(view.UNSAFE_getByType(Modal).props.allowSwipeDismissal).toBe(false);
    await act(async () => { fireEvent.press(view.getByText('Comprobar intento guardado')); });
    expect((confirm.mock.calls[1]![0] as QuickIntent).idempotencyKey).toBe(intent.idempotencyKey);
  });
  it('a confirmed registration closes the sheet', async () => {
    confirm.mockResolvedValue({ status: 'ok', data: quickReceipt, meta } as never);
    const day = nutritionFixture(quickDate); if (day.nutrition.status === 'ok') day.nutrition.data.meals[0] = { ...day.nutrition.data.meals[0]!, id: quickReceipt.resourceId };
    readDay.mockResolvedValue({ status: 'ok', data: day, meta } as never);
    const { view, quick, type } = await setup();
    type('pasta'); await act(async () => { fireEvent.press(view.getByTestId(`add-result-saved:${quickId}`)); });
    await waitFor(() => expect(quick.getSnapshot().preview).not.toBeNull());
    await act(async () => { fireEvent.press(view.getByText(/Agregar al día ·/)); });
    await waitFor(() => expect(quick.getSnapshot()).toMatchObject({ phase: 'idle', open: false, intent: null }));
    expect(confirm).toHaveBeenCalledTimes(1); expect(view.queryByTestId('add-search')).toBeNull(); expect(view.queryByTestId('quick-meal-editor')).toBeNull();
  });
  it('one list failing shows the other and says so; it is never «no results»', async () => {
    readOptions.mockResolvedValue(down as never);
    const { view, type } = await setup();
    type('cafe'); expect(view.getByTestId('add-search-saved-failed')).toBeTruthy(); expect(view.getByText('CAFÉ')).toBeTruthy();
    type('zzz'); expect(view.queryByText(/No encontramos/)).toBeNull(); expect(view.getByTestId('add-search-manual')).toBeTruthy();
    readOptions.mockResolvedValue(options()); await act(async () => { fireEvent.press(view.getByLabelText('Reintentar')); });
    expect(view.queryByTestId('add-search-saved-failed')).toBeNull(); expect(view.getByText('No encontramos «zzz».')).toBeTruthy();
  });
  it('a saved section the server could not read, and both lists down, are failures too', async () => {
    readOptions.mockResolvedValue(options({ saved: { status: 'unavailable' } as never })); readFoods.mockResolvedValue(down as never);
    const { view, type } = await setup();
    type('cafe'); expect(view.getByTestId('add-search-failed')).toBeTruthy(); expect(view.queryByText(/No encontramos/)).toBeNull();
  });
  it('while a list is still loading there is no «no results» either', async () => {
    readFoods.mockReturnValue(new Promise(() => {}));
    const { view, type } = await setup();
    type('zzz'); expect(view.getByTestId('add-search-loading')).toBeTruthy(); expect(view.queryByText(/No encontramos/)).toBeNull(); expect(view.queryByTestId('add-search-manual')).toBeNull();
  });
  it('with nothing found, «Cargar a mano» takes the text along', async () => {
    const { view, type, onManual } = await setup();
    type(' Milanesa '); expect(view.getByText('No encontramos «Milanesa».')).toBeTruthy();
    fireEvent.press(view.getByTestId('add-search-manual')); act(() => { fireEvent(view.UNSAFE_getByType(Modal), 'dismiss'); });
    expect(onManual).toHaveBeenCalledWith('Milanesa');
  });
  it('a food without calories is found but cannot be opened', async () => {
    readFoods.mockResolvedValue(foodsOk([{ ...personalFood, calories: null }]));
    const { view, type, quick } = await setup();
    type('cafe'); expect(view.getByText('Completá calorías para poder agregarlo.')).toBeTruthy();
    fireEvent.press(view.getByTestId(`add-result-food:${personalFood.id}`)); expect(quick.getSnapshot().open).toBe(false);
  });
  it('«Prever» plans the option with its version and no time, and registers nothing', async () => {
    mockToday = quickDate;
    const { view, quick, type } = await setup();
    createPlan.mockImplementation(async intent => ({ status: 'ok', meta, data: { status: 'planned', operationId: quickId, date: intent.date, meals: [{ id: quickId, updatedAt: '2026-10-01T12:00:00.000000Z' }] } }));
    type('cafe'); await act(async () => { fireEvent.press(view.getByTestId(`add-result-food:${personalFood.id}`)); });
    expect(view.getByLabelText(/^Agregar al día/)).toBeTruthy();
    fireEvent.press(view.getByText('Prever'));
    await act(async () => { fireEvent.press(view.getByLabelText(/^Prever para hoy · /)); });
    expect(createPlan).toHaveBeenCalledTimes(1);
    expect(createPlan.mock.calls[0][0]).toMatchObject({ idempotencyKey: 'plan-key', date: quickDate, copy: null, selection: { source: { kind: 'food', id: personalFood.id, version: personalFood.version }, time: null } });
    expect(confirm).not.toHaveBeenCalled(); expect(quick.getSnapshot()).toMatchObject({ open: false, intent: null }); expect(view.queryByTestId('add-search-modal')).toBeNull();
    mockToday = '2026-12-31';
  });
  it('on a day ahead only planning is offered; back to «Registrar» it lands today (B4-4)', async () => {
    mockToday = '2026-09-30';
    const { view, quick, type } = await setup([quickId], quickDate);
    expect(view.queryByTestId('add-search-methods')).toBeNull();
    type('nada de esto'); expect(view.queryByTestId('add-search-manual')).toBeNull();
    type('cafe'); await act(async () => { fireEvent.press(view.getByTestId(`add-result-food:${personalFood.id}`)); });
    expect(view.queryByLabelText(/^Agregar al día/)).toBeNull(); expect(view.getByLabelText(/^Prever para /)).toBeTruthy();
    await act(async () => { await quick.save(); });
    expect(confirm).not.toHaveBeenCalled(); expect(quick.getSnapshot().message).toBe('Elegí hoy o un día pasado.');
    await act(async () => { fireEvent.press(view.getByText('Registrar')); });
    expect(quick.getSnapshot().date).toBe(mockToday); expect(quick.getSnapshot().draft?.date).toBe(mockToday);
    mockToday = '2026-12-31';
  });
  it('a lost answer keeps the attempt and checks it with the same key', async () => {
    mockToday = quickDate;
    const { view, plans, type } = await setup(); createPlan.mockReset().mockResolvedValue(down as never);
    type('cafe'); await act(async () => { fireEvent.press(view.getByTestId(`add-result-food:${personalFood.id}`)); });
    fireEvent.press(view.getByText('Prever')); await act(async () => { fireEvent.press(view.getByLabelText(/^Prever para hoy/)); });
    expect(plans.getSnapshot().phase).toBe('uncertain'); expect(view.queryByLabelText(/^Prever para hoy/)).toBeNull();
    await act(async () => { fireEvent.press(view.getByText('Comprobar')); });
    expect(createPlan.mock.calls.map(([i]) => i.idempotencyKey)).toEqual(['plan-key', 'plan-key']);
    mockToday = '2026-12-31';
  });
});
