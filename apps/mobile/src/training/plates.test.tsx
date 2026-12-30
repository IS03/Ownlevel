import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { OwnlevelThemeProvider, type ThemeMode } from '@/design-system';
import type { SessionExerciseDraft } from './active-session-model';
import { loadOf, normalizePlates, platesFor, resultLabel, togglePlate, usesPlates, warmupGuide } from './plates';
import { resetPlatesForTests } from './plates-storage';
import { SessionPlates } from './session-plates';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 393, height: 852, scale: 3, fontScale: mockFontScale }) }));
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: 'owner' } } }) }));
jest.mock('@/platform/haptics', () => ({ haptics: { selection: jest.fn() } }));
jest.mock('./exercise-choice-menu', () => jest.requireActual('./exercise-choice-menu.tsx'));
jest.mock('./routine-form-sheet', () => ({ RoutineFormSheet: ({ children, open }: { children: React.ReactNode; open: boolean }) => open ? children : null }));

const common = [20, 10, 5, 2.5, 1.25];
describe('armado', () => {
  it.each<[number, number, number[], number[]]>([
    [100, 20, common, [20, 20]], [62.5, 20, common, [20, 1.25]], [20, 20, common, []], [60, 15, common, [20, 2.5]],
    // The fewest plates, not the heaviest first.
    [80, 20, [25, 15, 10, 1], [15, 15]], [40, 20, [7, 5, 1], [5, 5]],
  ])('%p kg con barra de %p', (load, bar, plates, expected) => {
    expect(platesFor(load, bar, plates)).toEqual({ kind: 'exact', loading: { load, plates: expected } });
  });
  it('without an exact build it gives the closest below and above', () => {
    expect(platesFor(61, 20, common)).toEqual({ kind: 'near', below: { load: 60, plates: [20] }, above: { load: 62.5, plates: [20, 1.25] } });
    expect(platesFor(47, 20, [10])).toEqual({ kind: 'near', below: { load: 40, plates: [10] }, above: { load: 60, plates: [10, 10] } });
    expect(platesFor(30, 20, [20])).toEqual({ kind: 'near', below: { load: 20, plates: [] }, above: { load: 60, plates: [20] } });
    // 6 and 4 leave gaps between what can be built.
    expect(platesFor(34, 20, [6, 4])).toEqual({ kind: 'near', below: { load: 32, plates: [6] }, above: { load: 36, plates: [4, 4] } });
    expect(resultLabel(platesFor(61, 20, common))).toBe('No da justo');
  });
  it('lighter than the bar: only the bar, above', () => {
    expect(platesFor(10, 20, common)).toEqual({ kind: 'near', below: null, above: { load: 20, plates: [] } });
    expect(resultLabel(platesFor(10, 20, common))).toBe('Menos que la barra');
  });
  it('no rounding noise, and the heaviest load stays quick', () => {
    expect(platesFor(21.1, 20, [0.5, 0.25])).toMatchObject({ below: { load: 21 }, above: { load: 21.5 } });
    const started = Date.now(); expect(platesFor(1000, 7.5, [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5]).kind).toBe('exact'); expect(Date.now() - started).toBeLessThan(500);
  });
});
it('reads only weights', () => { expect(['62,5', '62.5', '', ' ', '0', '-5', 'abc', '5000'].map(loadOf)).toEqual([62.5, 62.5, null, null, null, null, null, null]); });
it('only a free bar noted whole and in kg', () => {
  expect([['Barra', 'Total con barra'], ['Barra', 'Peso total'], [' barra ', 'total con  barra'], [null, 'Total con barra']].map(([tool, mode]) => usesPlates(tool!, mode!))).toEqual([true, true, true, true]);
  for (const [tool, mode] of [['Smith', 'Total con barra'], ['Polea con barra', 'Peso total'], ['Máquina', 'Peso total'], ['Mancuernas', 'Por mancuerna'], ['Barra', 'Por brazo'], ['Barra', 'Lingotes (no kg)'], ['Barra', 'Tiempo (segundos)'], ['Barra', 'Peso corporal'], ['Barra', null], [null, 'Peso total']] as const)
    expect(usesPlates(tool, mode)).toBe(false);
});
it('what is stored wrong never becomes a bar', () => {
  expect(normalizePlates({ bar: '20', plates: [5, 'x', 20, 3] })).toEqual({ bar: null, plates: [20, 5] });
  expect(normalizePlates(null)).toEqual({ bar: null, plates: [] });
  expect(togglePlate(togglePlate({ bar: 20, plates: [5] }, 20), 5)).toEqual({ bar: 20, plates: [20] });
});
it('the guide climbs with builds that exist and stays under the working load', () => {
  expect(warmupGuide(100, 20, common).map(step => [step.load, step.reps])).toEqual([[20, 10], [50, 5], [75, 3]]);
  expect(warmupGuide(25, 20, common).map(step => step.load)).toEqual([20]);
  expect(warmupGuide(20, 20, common)).toEqual([]);
});

const set = (weight: string, extra: object = {}) => ({ localId: weight, setNumber: 1, targetReps: 8, targetWeightKg: null, targetRir: null, actualReps: '', actualWeightKg: weight, isCompleted: false, notes: null, setKind: 'work', ...extra });
function show(sets: object[], theme: ThemeMode = 'light') {
  const frozen = JSON.stringify(sets), onOpenChange = jest.fn();
  const view = render(<OwnlevelThemeProvider initialMode={theme}><SessionPlates name="Press" onOpenChange={onOpenChange} sets={sets as unknown as SessionExerciseDraft['sets']} /></OwnlevelThemeProvider>);
  return Object.assign(view, { onOpenChange, untouched: () => expect(JSON.stringify(sets)).toBe(frozen) });
}
describe('en la sesión', () => {
  beforeEach(async () => { mockFontScale = 1; await resetPlatesForTests('owner'); });
  it('asks for the bar and the plates, never assuming them', async () => {
    const view = show([set('60')]);
    fireEvent.press(view.getByRole('button', { name: 'Discos para 60 kg, Configurar' }));
    expect(view.onOpenChange).toHaveBeenCalledWith(true);
    expect(view.queryByText(/por lado/)).toBeNull();
    expect(view.getByText('Elegí')).toBeTruthy();
    expect(view.getAllByRole('checkbox').every(chip => chip.props.accessibilityState.checked === false)).toBe(true);
    fireEvent.press(view.getByRole('button', { name: 'Peso de la barra, Elegí' }));
    fireEvent.press(view.getByRole('button', { name: '15 kg' }));
    expect(view.queryByText(/por lado/)).toBeNull();
    fireEvent.press(view.getByRole('checkbox', { name: 'Disco de 20 kg' })); fireEvent.press(view.getByRole('checkbox', { name: 'Disco de 2,5 kg' }));
    expect(view.getAllByText('20 + 2,5 por lado').length).toBeGreaterThan(0);
  });
  it.each<[ThemeMode, number]>([['light', 1], ['dark', 1], ['light', 2]])('builds the pending load and guides without touching the sets (%s, letra %p)', async (theme, fontScale) => {
    mockFontScale = fontScale; await resetPlatesForTests('owner', { bar: 20, plates: common });
    const view = show([set('40', { isCompleted: true, setKind: 'warmup' }), set('', { targetWeightKg: 100 }), set('61')], theme);
    fireEvent.press(view.getByRole('button', { name: 'Discos para 100 kg, 20 más 20 por lado, con tu barra de 20 kg' }));
    // The pending load is the one drawn, disc by disc, with its bar and its side.
    const hero = within(view.getByTestId('plates-hero'));
    expect(view.getByLabelText('100 kg. 20 más 20 por lado. Con tu barra de 20 kg')).toBeTruthy();
    expect(hero.getByText('Próxima serie')).toBeTruthy(); expect(hero.getByText('20 + 20 por lado')).toBeTruthy();
    expect(hero.getAllByTestId('plate', { includeHiddenElements: true })).toHaveLength(2);
    expect(view.getByLabelText('40 kg. 10 por lado')).toBeTruthy();
    expect(view.getByLabelText(/^61 kg\. No se puede armar justo con tus discos\. Más cerca por debajo: 60 kg, 20 por lado\. Más cerca por arriba: 62,5 kg, 20 más 1,25 por lado$/)).toBeTruthy();
    expect(view.queryByTestId('plates-warmup')).toBeNull();
    fireEvent.press(view.getByRole('button', { name: 'Calentamiento sugerido' }));
    expect(view.getByText('Solo una guía para llegar a 100 kg: no agrega series ni cuenta como trabajo.')).toBeTruthy();
    expect(view.getByLabelText('50 kg por 5 reps. 10 más 5 por lado')).toBeTruthy();
    view.untouched();
  });
  it('a load that cannot be built is never drawn as if it could: only the closest ones are', async () => {
    await resetPlatesForTests('owner', { bar: 15, plates: [10, 5] });
    const view = show([set('36')]); fireEvent.press(view.getByTestId('session-plates'));
    const hero = within(view.getByTestId('plates-hero'));
    expect(hero.getByLabelText('36 kg. No se puede armar justo con tus discos')).toBeTruthy();
    expect(hero.getByLabelText('Más cerca por debajo: 35 kg. 10 por lado')).toBeTruthy(); expect(hero.getByLabelText('Más cerca por arriba: 45 kg. 10 más 5 por lado')).toBeTruthy();
    expect(hero.getAllByTestId('plate', { includeHiddenElements: true })).toHaveLength(3);
    view.untouched();
  });
  it('a side with too many discs is said, not drawn', async () => {
    await resetPlatesForTests('owner', { bar: 20, plates: [0.5] });
    const view = show([set('60')]); fireEvent.press(view.getByTestId('session-plates'));
    expect(view.getByTestId('plates-hero')).toBeTruthy(); expect(view.queryByTestId('plate-bar', { includeHiddenElements: true })).toBeNull();
  });
  it('a pending set without a load says so instead of borrowing another one', async () => {
    await resetPlatesForTests('owner', { bar: 20, plates: common });
    expect(show([set('60', { isCompleted: true }), set('')]).getByRole('button', { name: 'Discos, Sin carga, con tu barra de 20 kg' })).toBeTruthy();
  });
  it('says when the setup could not be saved', async () => {
    await resetPlatesForTests('owner', { bar: 20, plates: common }, async () => { throw new Error('full'); });
    const view = show([set('60')]); fireEvent.press(view.getByTestId('session-plates'));
    // Ready, the equipment is folded until it is asked for.
    expect(view.queryByRole('checkbox')).toBeNull(); fireEvent.press(view.getByRole('button', { name: 'Tu equipo, barra de 20 kg' }));
    fireEvent.press(view.getByRole('checkbox', { name: 'Disco de 10 kg' })); await act(async () => {});
    expect(view.getByText(/no pudimos guardarlo en este dispositivo/)).toBeTruthy();
  });
});
