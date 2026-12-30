import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { Modal } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import type { RecipeApi } from './recipe-controller';
import { RecipeController } from './recipe-controller';
import type { StoredRecipe } from './recipe-storage';
import type { CopyRequest } from './copy-model';
import { canMakeRecipe, recipeIntent, recipeMeals, recipeTotals } from './recipe-model';
import { RecipeSheet } from './recipe-sheet';
import { amount } from './day-format';
import { nutritionFixture } from './day-fixture.test-helper';

const meal = (n: number, patch = {}) => {
  const day = nutritionFixture('2026-10-01').nutrition;
  if (day.status !== 'ok' || day.data.dayState !== 'recorded') throw new Error('fixture');
  return { ...day.data.meals[0], id: `10040000-0000-4000-8000-00000000000${n}`, title: `Comida ${n}`, mealLabel: 'lunch' as const, calories: 200, proteinG: 10, carbsG: 20, fatG: 5, ...patch };
};
const request: CopyRequest = { sourceDate: '2026-10-01', title: 'Guardar como receta', meals: [meal(1), meal(2, { proteinG: null }), meal(3), meal(4, { calories: null })] };
const receipt = { status: 'confirmed' as const, operation: 'create' as const, id: '10040000-0000-4000-8000-000000000099', version: 'a'.repeat(64), updatedAt: '2026-10-01T12:00:00+00:00' };
const ok = { status: 'ok' as const, meta: { durationMs: 1, httpStatus: 201, outcome: 'ok' as const }, data: receipt };
async function setup(create = jest.fn<RecipeApi['create']>(async () => ok), stored: StoredRecipe | null = null) {
  let kept = stored;
  const invalidate = jest.fn();
  const controller = new RecipeController({ create }, { read: async () => kept, write: async row => { kept = row; }, clear: async () => { kept = null; } }, invalidate, () => 'recipe:1');
  await controller.initialize();
  const onClose = jest.fn();
  const element = () => <OwnlevelThemeProvider initialMode="light"><RecipeSheet request={request} controller={controller} state={controller.getSnapshot()} onClose={onClose} /></OwnlevelThemeProvider>;
  const view = render(element()); controller.subscribe(() => view.rerender(element()));
  return { create, controller, invalidate, onClose, kept: () => kept };
}
const choose = (...numbers: number[]) => numbers.forEach(n => fireEvent.press(screen.getByLabelText(`Comida ${n}, 200 kcal`)));
const type = (name: string) => fireEvent.changeText(screen.getByLabelText('Nombre de la receta'), name);
const save = () => fireEvent.press(screen.getByTestId('meal-recipe-save'));
const modal = () => screen.UNSAFE_getAllByType(Modal)[0];

describe('«Guardar como receta» (N7)', () => {
  it('nothing comes chosen; it needs two meals and a name, and sends only their ids and versions', async () => {
    const { create, invalidate, onClose } = await setup();
    expect(screen.queryByLabelText(/^Comida 4/)).toBeNull();
    expect(screen.getByText('1 comida sin calorías cargadas no puede ser parte de una receta.')).toBeTruthy();
    expect(screen.getByText('Elegí al menos 2 comidas')).toBeTruthy();
    choose(1); type('Almuerzo de oficina'); save();
    choose(3); type('   '); save();
    expect(screen.getByText('Poné un nombre para guardarla.')).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
    type('  Almuerzo   de oficina ');
    expect(screen.getByText('Total · 400 kcal')).toBeTruthy();
    expect(screen.getByText('Guardar receta · 2 comidas')).toBeTruthy();
    save();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][0]).toEqual({ idempotencyKey: 'recipe:1', name: 'Almuerzo de oficina', meals: [1, 3].map(n => ({ id: meal(n).id, updatedAt: meal(n).updatedAt })) });
    await waitFor(() => expect(modal().props.visible).toBe(false));
    expect(invalidate).toHaveBeenCalledTimes(1);
    fireEvent(modal(), 'dismiss'); expect(onClose).toHaveBeenCalled();
  });

  it('a macro missing in one ingredient is unknown in the recipe, not zero nor a partial sum', async () => {
    await setup();
    choose(1, 2);
    expect(screen.queryByText(/Proteína \d/)).toBeNull();
    expect(screen.getByText(new RegExp(`Proteína ${amount(null, 'g')}`))).toBeTruthy();
    expect(screen.getByText(/Carbohidratos 40 g/)).toBeTruthy();
    expect(screen.getByText('Si a una comida le falta un macro, la receta queda sin ese dato.')).toBeTruthy();
    expect(recipeTotals([meal(1), meal(2, { proteinG: null })]).proteinG).toEqual({ value: null, missing: 1 });
    expect(recipeTotals([meal(1), meal(3)]).proteinG).toEqual({ value: 20, missing: 0 });
    expect(canMakeRecipe([meal(1), meal(4, { calories: null })])).toBe(false);
  });

  it('an explicit 0 kcal is a value: it can be an ingredient, but a recipe of 0 kcal cannot be saved', async () => {
    const water = meal(5, { calories: 0 }), coffee = meal(6, { calories: 0 });
    const meals = [meal(1), water, coffee, meal(4, { calories: null })];
    expect(recipeMeals(meals).map(m => m.id)).toEqual([meal(1).id, water.id, coffee.id]);
    expect(recipeTotals([meal(1), water]).calories).toEqual({ value: 200, missing: 0 });
    const source: CopyRequest = { ...request, meals };
    expect(recipeIntent(source, new Set([meal(1).id, water.id]), 'Con agua', 'k')?.meals.map(m => m.id)).toEqual([meal(1).id, water.id]);
    expect(recipeIntent(source, new Set([water.id, coffee.id]), 'Solo agua', 'k')).toBeNull();
  });

  it('a lost answer is checked with the same key, and the meals and the name stay', async () => {
    const create = jest.fn<RecipeApi['create']>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(ok);
    const { controller, kept } = await setup(create);
    choose(1, 3); type('Merienda'); save();
    await waitFor(() => expect(screen.getByText('No sabemos si se guardó la receta. Comprobalo antes de guardar otra.')).toBeTruthy());
    expect(kept()?.intent.idempotencyKey).toBe('recipe:1');
    expect(screen.queryByTestId('meal-recipe-save')).toBeNull();
    expect(screen.getByDisplayValue('Merienda')).toBeTruthy();
    fireEvent.press(screen.getByLabelText(/^Comida 1/));
    await act(async () => { fireEvent.press(screen.getByText('Comprobar')); });
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
    expect(create.mock.calls[1][0]).toEqual(create.mock.calls[0][0]);
    expect(controller.getSnapshot()).toMatchObject({ phase: 'idle', intent: null });
    expect(kept()).toBeNull();
  });

  it('a repeated name is said, nothing is saved and the choice can be corrected', async () => {
    const create = jest.fn<RecipeApi['create']>(async () => ({ status: 'conflict', meta: { durationMs: 1, httpStatus: 409, outcome: 'conflict' }, message: 'Ya existe una comida guardada activa con ese nombre.' }) as never);
    const { kept } = await setup(create);
    choose(1, 3); type('Merienda'); save();
    await waitFor(() => expect(screen.getByText('Ya existe una comida guardada activa con ese nombre. No se guardó la receta.')).toBeTruthy());
    expect(kept()).toBeNull();
    expect(screen.getByLabelText(/^Comida 1/).props.accessibilityState).toMatchObject({ checked: true });
    type('Merienda 2');
    expect(screen.queryByText(/Ya existe/)).toBeNull();
    expect(modal().props.visible).toBe(true);
  });
});
