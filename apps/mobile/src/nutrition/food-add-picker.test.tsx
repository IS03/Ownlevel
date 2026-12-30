import { fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { OwnlevelThemeProvider } from '@/design-system';
import type { PersonalFood } from '@/api/nutrition-food';
import type { FoodController, FoodState } from './food-controller';
import { FoodAddPicker } from './food-add-picker';
import { personalFood } from './food-fixture.test-helper';

jest.mock('./meal-date-control', () => ({ MealDateControl: () => null }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

/** Synthetic foods only. */
const food = (n: number, over: Partial<PersonalFood> = {}): PersonalFood => ({ ...personalFood, id: `10160000-0000-4000-8000-${String(n).padStart(12, '0')}`, name: `ALIMENTO ${n}`, ...over });
function show(foods: PersonalFood[] | null, over: Partial<FoodState> = {}) {
  const controller = { query: jest.fn(), begin: jest.fn(), load: jest.fn(), changeDate: jest.fn() }, onChoose = jest.fn();
  const state = { phase: 'idle', intent: null, date: '2026-12-30', search: '', foods, catalog: foods, listLoading: false, listError: false, ...over } as unknown as FoodState;
  const view = render(<OwnlevelThemeProvider initialMode="light"><FoodAddPicker controller={controller as unknown as FoodController} state={state} onChoose={onChoose} onClose={() => {}} /></OwnlevelThemeProvider>);
  return { controller, onChoose, view };
}

describe('Alimento por cantidad (#1016)', () => {
  it('a row says its amount, macros and calories, also to VoiceOver, and opens that food', () => {
    const { view, onChoose } = show([food(1, { servingQuantity: 100, servingUnit: 'g', calories: 220, proteinG: 6, carbsG: null, fatG: 20, precisionLevel: null })]);
    expect(view.getByText('100 g · P 6 · C — · G 20')).toBeTruthy(); expect(view.getByText('220 kcal')).toBeTruthy();
    const row = view.getByLabelText('Usar ALIMENTO 1');
    expect(row.props.accessibilityValue).toMatchObject({ text: '100 g, 220 kilocalorías' });
    fireEvent.press(row); expect(onChoose).toHaveBeenCalledTimes(1);
  });
  it('a food without calories explains itself and cannot be used', () => {
    const { view, onChoose } = show([food(1, { calories: null })]);
    expect(view.getByText('Completá calorías para poder agregarlo.')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Usar ALIMENTO 1')); expect(onChoose).not.toHaveBeenCalled();
  });
  it('a long catalog is drawn as a window, with its real count', () => {
    const { view } = show(Array.from({ length: 200 }, (_, n) => food(n)));
    expect(view.getAllByLabelText(/^Usar /).length).toBeLessThan(40); expect(view.getByText('200')).toBeTruthy();
  });
  it('nothing found: creates with what was searched; found: starts without a name', () => {
    const none = show([], { search: ' Hummus ', catalog: [food(1)] });
    expect(none.view.getByText('No encontramos «Hummus».')).toBeTruthy();
    fireEvent.press(none.view.getByTestId('food-list-create')); expect(none.controller.begin).toHaveBeenLastCalledWith(undefined, 'Hummus');
    const some = show([food(1)], { search: 'ali' });
    fireEvent.press(some.view.getByText('Nuevo alimento')); expect(some.controller.begin).toHaveBeenLastCalledWith(undefined, '');
  });
  it('a failed reading is never an empty list; loading is neither', () => {
    const failed = show(null, { listError: true });
    expect(failed.view.getByTestId('food-add-picker-failed')).toBeTruthy(); expect(failed.view.queryByText('Todavía no tenés alimentos.')).toBeNull();
    const loading = show(null, { listLoading: true });
    expect(loading.view.getByTestId('food-add-picker-loading')).toBeTruthy(); expect(loading.view.queryByText('Todavía no tenés alimentos.')).toBeNull();
    expect(show([]).view.getByText('Todavía no tenés alimentos.')).toBeTruthy();
  });
  it('with a write pending nothing can be created or chosen', () => {
    const { view, controller } = show([food(1)], { phase: 'pending' } as Partial<FoodState>);
    fireEvent.press(view.getByText('Nuevo alimento')); expect(controller.begin).not.toHaveBeenCalled();
  });
});
