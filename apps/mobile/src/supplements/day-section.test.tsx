import { act, fireEvent, render, within } from '@testing-library/react-native';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { integrationStore } from '@/integrations/store';
import type { SupplementFoodSnapshot, SupplementVersion } from '@/api/supplements';
import { OwnlevelThemeProvider } from '@/design-system';
import { HomeSupplements } from '@/home/home-supplements';
import type { DayEntry, SupplementController, SupplementState } from './controller';
import { cardStatus } from './day-model';
import { DayRegisterSheet } from './day-section';
import { NutritionSupplements, NutritionSupplementsPill } from './nutrition-section';
import type { SupplementSurface } from './use-day';
import { DAY, dayOf, daySupplementOf, eventId, eventOf, foodId, mealId, occRevision, occurrenceOf, operationId, revision, slotKey, supplementId, version } from './fixture.test-helper';

let mockSnapshot: SupplementState;
const mockController = { getSnapshot: () => mockSnapshot, submit: jest.fn(), recover: jest.fn(), loadDay: jest.fn(), dismissNotice: jest.fn(), load: jest.fn(), refreshDay: jest.fn(), watchDay: jest.fn(() => jest.fn()) };
const controller = mockController as unknown as SupplementController;
let mockMeals: { id: string; title: string | null; description: string | null; calories: number | null; entryKind: 'meal' | 'legacy_daily_summary' }[] = [];
let mockNutritionStatus: 'ready' | 'loading' | 'unavailable' | 'stale' = 'ready';
const mockRetry = jest.fn();
const mockManage = jest.fn();
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: null }) }));
jest.mock('./time-field', () => {
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return { TimeField: ({ value, onChange }: { value: string | null; onChange: (time: string | null) => void }) =>
    <TextInput accessibilityLabel="Hora (opcional)" value={value ?? ''} onChangeText={text => onChange(text || null)} /> };
});
jest.mock('expo-router', () => ({ ...jest.requireActual<object>('expo-router'), useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]) }));
jest.mock('@/nutrition/day-resource', () => ({
  useNutritionDayResource: () => {
    const current = { data: { date: '2026-12-15', today: '2026-12-15', nutrition: { status: 'ok', data: { dayState: 'recorded', meals: mockMeals } }, activity: { status: 'unavailable' } } };
    return { date: '2026-12-15', refresh: mockRetry, reload: jest.fn(),
      state: mockNutritionStatus === 'ready' ? { status: 'ready', current } : mockNutritionStatus === 'loading' ? { status: 'loading' }
        : mockNutritionStatus === 'stale' ? { status: 'unavailable', previous: current } : { status: 'unavailable', previous: undefined } };
  },
}));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), triggerHaptic: jest.fn(), haptics: { selection: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  initialWindowMetrics: { frame: { x: 0, y: 0, width: 402, height: 874 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } },
}));

const idle = (patch: Partial<SupplementState> = {}): SupplementState => ({ load: 'ready', catalog: null, days: {}, write: 'idle', intent: null, notice: null, completed: null, ...patch });
const entryOf = (day = dayOf(), patch: Partial<DayEntry> = {}): DayEntry => ({ load: 'ready', day, outdated: false, ...patch });
const wrap = (ui: React.ReactElement) => <OwnlevelThemeProvider initialMode="light">{ui}</OwnlevelThemeProvider>;
const show = (ui: React.ReactElement) => render(wrap(ui));
/** What the controller holds is what the surface shows: the queue reads the day again from it before each write. */
const holds = (entry: DayEntry | undefined, state: SupplementState, date = entry?.day?.date ?? DAY) => { mockSnapshot = { ...state, days: entry ? { ...state.days, [date]: entry } : state.days }; };
const surface = (entry: DayEntry | undefined, state = idle()): SupplementSurface => { holds(entry, state); return { controller, state, entry, date: DAY }; };

const second = '52200000-0000-4000-8000-000000000002';
const slot2 = '52200000-0000-4000-8000-0000000000a2';
const food: SupplementFoodSnapshot = { foodId, name: 'Creatina', servingQuantity: 5, servingUnit: 'g', calories: 20, proteinG: 0, carbsG: null, fatG: null, precision: 'label', version: 'b'.repeat(64) };
const linkedVersion: SupplementVersion = { ...version, nutrition: { food, quantityPerUnit: 1 } };
const twoDay = () => dayOf({
  supplements: [daySupplementOf(), daySupplementOf({ id: second, name: 'Zinc', sortOrder: 1, occurrences: [occurrenceOf({ slotKey: slot2, dose: 1, remaining: 1 })] })],
  summary: { scheduled: 2, resolved: 0, registered: 0, partialOpen: 0, skipped: 0, unregistered: 2, pendingContext: 0 },
});
const linkedDay = () => dayOf({ supplements: [daySupplementOf({ name: 'Creatina', version: linkedVersion })] });
const sheet = (entry: DayEntry | undefined, state = idle(), date = DAY) => { holds(entry, state, date); return <DayRegisterSheet controller={controller} date={date} entry={entry} onClose={jest.fn()} state={state} />; };

beforeEach(() => {
  jest.clearAllMocks();
  mockMeals = [{ id: mealId, title: 'Desayuno', description: null, calories: 410, entryKind: 'meal' }];
  mockNutritionStatus = 'ready';
});

describe('Inicio block', () => {
  it('is absent without a controller, without a reading and without supplements; it reads nothing by itself', () => {
    const none = show(<HomeSupplements surface={undefined} />);
    expect(none.queryByTestId('home-supplements')).toBeNull();
    none.unmount();
    const noController = show(<HomeSupplements surface={{ ...surface(entryOf()), controller: null }} />);
    expect(noController.queryByTestId('home-supplements')).toBeNull();
    noController.unmount();
    expect(show(<HomeSupplements surface={surface(undefined)} />).queryByTestId('home-supplements')).toBeNull();
    expect(show(<HomeSupplements surface={surface(entryOf(dayOf({ supplements: [] })))} />).queryByTestId('home-supplements')).toBeNull();
    expect(mockController.loadDay).not.toHaveBeenCalled();
    expect(mockController.refreshDay).not.toHaveBeenCalled();
  });
  it('summarises the tomas (no rows per supplement, no 0/0) and opens the quick register', () => {
    const view = show(<HomeSupplements surface={surface(entryOf(twoDay()))} />);
    expect(view.getByText('0 de 2 tomas registradas')).toBeTruthy();
    expect(view.getByText('2 sin registrar')).toBeTruthy();
    expect(view.queryByText('Magnesio')).toBeNull();
    expect(view.getByTestId('supplement-ring', { includeHiddenElements: true })).toBeTruthy();
    expect(view.queryByTestId('supplement-ring-arc', { includeHiddenElements: true })).toBeNull();
    fireEvent.press(view.getByTestId('home-supplements-summary'));
    expect(view.getByTestId('supplement-day-sheet')).toBeTruthy();
    expect(view.getByText('Magnesio')).toBeTruthy();
  });
  it('draws the arc for what is registered', () => {
    const day = dayOf({ summary: { scheduled: 2, resolved: 1, registered: 1, partialOpen: 0, skipped: 0, unregistered: 1, pendingContext: 0 } });
    const view = show(<HomeSupplements surface={surface(entryOf(day))} />);
    expect(view.getByText('1 de 2 tomas registradas')).toBeTruthy();
    expect(view.getByTestId('supplement-ring-arc', { includeHiddenElements: true })).toBeTruthy();
  });
  it('a failed read says so and offers a retry that reads that day again; never an empty block', () => {
    const view = show(<HomeSupplements surface={surface({ load: 'error', day: null, outdated: false })} />);
    expect(view.getByText(/No pudimos cargar tus suplementos/)).toBeTruthy();
    fireEvent.press(view.getByTestId('home-supplements-retry'));
    expect(mockController.loadDay).toHaveBeenCalledWith(DAY);
  });
  it('a confirmed day that could not be refreshed is shown as not current', () => {
    const view = show(<HomeSupplements surface={surface(entryOf(dayOf(), { load: 'error' }))} />);
    expect(view.getByText('Sin actualizar')).toBeTruthy();
  });
  it('an unsettled write is visible and recoverable from Inicio even with the sheet closed', () => {
    const view = show(<HomeSupplements surface={surface(entryOf(), idle({ write: 'uncertain', notice: { kind: 'info', message: 'No sabemos si se guardó.' } }))} />);
    expect(view.getByText('Falta confirmar un cambio')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-recover'));
    expect(mockController.recover).toHaveBeenCalledTimes(1);
  });
  it('hides when the last supplement was archived and the day has no facts', () => {
    const archived = dayOf({ supplements: [daySupplementOf({ archivedAt: '2026-12-10T00:00:00Z', occurrences: [] })] });
    expect(show(<HomeSupplements surface={surface(entryOf(archived))} />).queryByTestId('home-supplements')).toBeNull();
  });
  it('accessible summary: one control with the figures in its label', () => {
    const view = show(<HomeSupplements surface={surface(entryOf(twoDay()))} />);
    expect(view.getByLabelText(/Suplementos de hoy\. 0 de 2 tomas registradas\. 2 sin registrar/)).toBeTruthy();
  });
});

describe('Nutrición section', () => {
  it('the header pill reuses the selected day and opens the same register sheet as the card', () => {
    const selected = '2026-12-08';
    const chosen = { ...surface(entryOf(twoDay())), date: selected, entry: entryOf(dayOf({ ...twoDay(), date: selected })) };
    function Harness() {
      const [open, setOpen] = useState(false);
      return <><NutritionSupplementsPill surface={chosen} onPress={() => setOpen(true)} />
        <NutritionSupplements surface={chosen} onManage={mockManage} openFromPill={open} onClosePill={() => setOpen(false)} /></>;
    }
    const view = show(<Harness />);
    expect(view.getByText('0/2', { includeHiddenElements: true })).toBeTruthy();
    fireEvent.press(view.getByTestId('nutrition-supplements-pill'));
    expect(view.getByTestId('supplement-day-sheet')).toBeTruthy();
    expect(mockController.watchDay).toHaveBeenCalledWith(selected);
    fireEvent.press(view.getByLabelText('Cerrar suplementos'));
    expect(view.queryByTestId('supplement-day-sheet')).toBeNull();
  });
  it('the pill shows only its icon when no active supplement or confirmed schedule exists', () => {
    const noActive = show(<NutritionSupplementsPill surface={surface(entryOf(dayOf({ supplements: [] })))} onPress={jest.fn()} />);
    expect(noActive.queryByText(/0\/0/)).toBeNull();
    expect(noActive.getByTestId('nutrition-supplements-pill').props.accessibilityRole).toBe('button');
    noActive.unmount();
    const stale = show(<NutritionSupplementsPill surface={surface(entryOf(twoDay(), { load: 'error' }))} onPress={jest.fn()} />);
    expect(stale.queryByText('0/2')).toBeNull();
  });
  it('says how many are taken and what is missing; its header opens the register and the gear the administration', () => {
    const view = show(<NutritionSupplements onManage={mockManage} surface={surface(entryOf(twoDay()))} />);
    expect(view.getByText('0 de 2 tomados · faltan 2')).toBeTruthy();
    fireEvent.press(view.getByTestId('nutrition-supplements-manage'));
    expect(mockManage).toHaveBeenCalledTimes(1);
    fireEvent.press(view.getByTestId('nutrition-supplements-register'));
    expect(view.getByTestId('supplement-day-sheet')).toBeTruthy();
  });
  it('with no supplement the card is only the way in', () => {
    const view = show(<NutritionSupplements onManage={mockManage} surface={surface(entryOf(dayOf({ supplements: [] })))} />);
    expect(view.queryByTestId('nutrition-supplements-section')).toBeNull();
    expect(view.queryByText(/0 de 0/)).toBeNull();
    fireEvent.press(view.getByLabelText('Suplementos. Agregá los que tomás'));
    expect(mockManage).toHaveBeenCalledTimes(1);
  });
  it('one missing take is named, and nothing scheduled is not a zero', () => {
    const one = dayOf({ supplements: [daySupplementOf()], summary: { scheduled: 2, resolved: 1, registered: 1, partialOpen: 0, skipped: 0, unregistered: 1, pendingContext: 0 } });
    expect(cardStatus(one)).toBe('1 de 2 tomados · falta Magnesio');
    expect(cardStatus(dayOf({ supplements: [daySupplementOf({ occurrences: [] })], summary: { scheduled: null, resolved: null, registered: null, partialOpen: null, skipped: null, unregistered: null, pendingContext: 1 } })))
      .toBe('Sin tomas programadas · 1 toma según tu día');
    expect(cardStatus(dayOf({ supplements: [], summary: { scheduled: 3, resolved: 3, registered: 1, partialOpen: 0, skipped: 1, unregistered: 0, pendingContext: 0 } }))).toBe('1 de 3 tomados · 1 omitido · 1 parcial');
  });
  it('marks an open take in one tap with the same write as the sheet', () => {
    const view = show(<NutritionSupplements onManage={mockManage} surface={surface(entryOf(twoDay()))} />);
    fireEvent.press(view.getByTestId(`nutrition-supplement-mark-${second}-${slot2}`));
    expect(mockController.submit).toHaveBeenCalledTimes(1);
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ operation: 'register', date: DAY, items: [{ supplementId: second, kind: 'consume', slotKey: slot2, quantity: 1, declaredTime: null }] });
    expect(view.queryByTestId('supplement-day-sheet')).toBeNull();
  });
  it('a partial take is completed with what is left', () => {
    const partial = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ state: 'partial', consumed: 1, remaining: 1 })] })] });
    const view = show(<NutritionSupplements onManage={mockManage} surface={surface(entryOf(partial))} />);
    fireEvent.press(view.getByTestId(`nutrition-supplement-mark-${supplementId}-${slotKey}`));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ items: [{ quantity: 1 }] });
  });
  it('a take linked to a food opens its step instead of writing on its own', () => {
    const view = show(<NutritionSupplements onManage={mockManage} surface={surface(entryOf(linkedDay()))} />);
    fireEvent.press(view.getByTestId(`nutrition-supplement-mark-${supplementId}-${slotKey}`));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(within(view.getByTestId('supplement-day-sheet')).getByText('Creatina')).toBeTruthy();
  });
  it('writes nothing while another write is open, over a stale reading or on a day that has not arrived', () => {
    for (const ui of [
      <NutritionSupplements key="busy" onManage={mockManage} surface={surface(entryOf(twoDay()), idle({ write: 'uncertain' }))} />,
      <NutritionSupplements key="stale" onManage={mockManage} surface={surface(entryOf(twoDay(), { load: 'error' }))} />,
    ]) {
      const view = show(ui);
      fireEvent.press(view.getByTestId(`nutrition-supplement-mark-${second}-${slot2}`));
      expect(mockController.submit).not.toHaveBeenCalled();
      view.unmount();
    }
    const future = show(<NutritionSupplements onManage={mockManage} surface={{ ...surface(entryOf(twoDay())), date: '2026-12-20' }} />);
    expect(future.queryByTestId(`nutrition-supplement-mark-${second}-${slot2}`)).toBeNull();
  });
  it('shows four takes at most, the rest are in the sheet', () => {
    const many = dayOf({ supplements: Array.from({ length: 6 }, (_, i) => daySupplementOf({ id: `52200000-0000-4000-8000-00000000010${i}`, name: `S${i}`, sortOrder: i })) });
    const view = show(<NutritionSupplements onManage={mockManage} surface={surface(entryOf(many))} />);
    expect(view.getAllByLabelText(/^Marcar S/)).toHaveLength(4);
    fireEvent.press(view.getByText('Ver 2 más'));
    expect(view.getByTestId('supplement-day-sheet')).toBeTruthy();
  });
  it('a failed read is stated with retry', () => {
    const view = show(<NutritionSupplements onManage={mockManage} surface={surface({ load: 'error', day: null, outdated: false })} />);
    fireEvent.press(view.getByTestId('nutrition-supplements-retry'));
    expect(mockController.loadDay).toHaveBeenCalledWith(DAY);
  });
  it('shows an unsettled write', () => {
    const view = show(<NutritionSupplements onManage={mockManage} surface={surface(entryOf(), idle({ write: 'pending' }))} />);
    expect(view.queryByText('Guardando…')).toBeNull();
    expect(view.getByTestId(`nutrition-supplement-mark-${supplementId}-${slotKey}`).props.accessibilityState?.disabled).toBe(true);
  });
});

describe('quick registration', () => {
  it('registers the usual dose of an unlinked take in one tap, with the day it was opened for', () => {
    const view = show(sheet(entryOf()));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    expect(mockController.submit).toHaveBeenCalledTimes(1);
    const [request, origin] = mockController.submit.mock.calls[0] as [{ operation: string; date: string; items: object[] }, string];
    expect(request).toEqual({ operation: 'register', date: DAY, items: [{ supplementId, kind: 'consume', slotKey, quantity: 2, unit: 'capsule', customUnitLabel: null, declaredTime: null, revision: occRevision }] });
    expect(typeof origin).toBe('string');
  });
  it('a linked take never registers in one tap: the choice is explicit, per record', () => {
    const view = show(sheet(entryOf(linkedDay())));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(view.getByText('Nutrición')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(view.getByText('Elegí una opción antes de registrar.')).toBeTruthy();
  });
  it('«solo suplemento» sends no nutrition', () => {
    const view = show(sheet(entryOf(linkedDay())));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId('supplement-choice-none'));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    const [request] = mockController.submit.mock.calls[0] as [{ items: { nutrition?: unknown }[] }];
    expect(request.items[0]).not.toHaveProperty('nutrition');
  });
  it('«registrar también como comida» previews the contribution from the frozen snapshot and asks for create', () => {
    const view = show(sheet(entryOf(linkedDay())));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    expect(view.getByText(/Suma aprox\. 8 kcal · 0 g prot\./)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-choice-create'));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    const [request] = mockController.submit.mock.calls[0] as [{ items: { nutrition?: unknown; quantity: number }[] }];
    expect(request.items[0]).toMatchObject({ quantity: 2, nutrition: { mode: 'create' } });
  });
  it('does not offer to create a meal with zero calories', () => {
    const zero: SupplementVersion = { ...version, nutrition: { food: { ...food, calories: 0.1 }, quantityPerUnit: 1 } };
    const view = show(sheet(entryOf(dayOf({ supplements: [daySupplementOf({ version: zero })] }))));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    expect(view.getByText('Con esa cantidad no suma calorías.')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-choice-create'));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('«ya lo registré en una comida» links by id one of the user\'s own meals of that day', () => {
    const view = show(sheet(entryOf(linkedDay())));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId('supplement-choice-link'));
    expect(view.getByText('Desayuno')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId(`supplement-meal-${mealId}`));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    const [request] = mockController.submit.mock.calls[0] as [{ items: { nutrition?: unknown }[] }];
    expect(request.items[0].nutrition).toEqual({ mode: 'link', mealId });
  });
  it('a legacy daily summary is not a meal to link, and the day then admits supplement only', () => {
    mockMeals = [{ id: mealId, title: 'Resumen', description: null, calories: 1800, entryKind: 'legacy_daily_summary' }];
    const view = show(sheet(entryOf(linkedDay())));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    expect(view.getByText(/resumen histórico/)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-choice-create'));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId('supplement-choice-none'));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit).toHaveBeenCalledTimes(1);
  });
  it('meal list states: loading and unavailable are not an apt day (create/link stay off, supplement only stays on); none is a real empty list', () => {
    const open = () => {
      const view = show(sheet(entryOf(linkedDay())));
      fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
      return view;
    };
    mockNutritionStatus = 'loading';
    let view = open();
    expect(view.getByText(/Revisando tus comidas/)).toBeTruthy();
    for (const id of ['supplement-choice-create', 'supplement-choice-link']) expect(view.getByTestId(id).props.accessibilityState?.disabled).toBe(true);
    view.unmount();
    // A failed refresh that still holds an old reading is NOT a confirmed day either.
    for (const status of ['unavailable', 'stale'] as const) {
      mockNutritionStatus = status;
      view = open();
      expect(view.getByText(/No pudimos leer tus comidas de ese día/)).toBeTruthy();
      for (const id of ['supplement-choice-create', 'supplement-choice-link']) expect(view.getByTestId(id).props.accessibilityState?.disabled).toBe(true);
      fireEvent.press(within(view.getByTestId('supplement-nutrition-retry')).getByRole('button', { name: 'Reintentar' }));
      expect(mockRetry).toHaveBeenCalled();
      fireEvent.press(view.getByTestId('supplement-choice-none'));
      fireEvent.press(view.getByTestId('supplement-consume-save'));
      expect(mockController.submit).toHaveBeenCalledTimes(1);
      mockController.submit.mockClear(); mockRetry.mockClear();
      view.unmount();
    }
    mockNutritionStatus = 'ready'; mockMeals = [];
    view = open();
    fireEvent.press(view.getByTestId('supplement-choice-link'));
    expect(view.getByText(/no tiene comidas tuyas para vincular/)).toBeTruthy();
  });
  it('a choice made on a reading that is gone (or a meal no longer in it) does not stand and cannot be sent', () => {
    mockNutritionStatus = 'ready';
    const view = show(sheet(entryOf(linkedDay())));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId('supplement-choice-link'));
    fireEvent.press(view.getByTestId(`supplement-meal-${mealId}`));
    mockNutritionStatus = 'unavailable';
    view.rerender(wrap(sheet(entryOf(linkedDay()))));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(view.getByText('Elegí una opción antes de registrar.')).toBeTruthy();
    // The reading comes back with the meal moved away: the old pick is not sent either.
    mockNutritionStatus = 'ready'; mockMeals = [];
    view.rerender(wrap(sheet(entryOf(linkedDay()))));
    fireEvent.press(view.getByTestId('supplement-choice-link'));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('a different quantity and a declared time are validated before anything is sent', () => {
    const view = show(sheet(entryOf(linkedDay())));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId('supplement-choice-none'));
    fireEvent.changeText(view.getByLabelText('Cantidad'), '0');
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(view.getByText('Poné una cantidad mayor que cero.')).toBeTruthy();
    fireEvent.changeText(view.getByLabelText('Cantidad'), '1,5');
    fireEvent.changeText(view.getByLabelText('Hora (opcional)'), '8:05');
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ items: [{ quantity: 1.5, declaredTime: '08:05' }] });
  });
});

describe('groups', () => {
  it('registers only the eligible pending takes of a moment, at their dose, as one atomic group', () => {
    const view = show(sheet(entryOf(twoDay())));
    fireEvent.press(view.getByTestId('supplement-group-morning'));
    const [request] = mockController.submit.mock.calls[0] as [{ operation: string; items: { supplementId: string; quantity: number; nutrition?: unknown }[] }];
    expect(request.operation).toBe('register');
    expect(request.items.map(i => [i.supplementId, i.quantity])).toEqual([[supplementId, 2], [second, 1]]);
    expect(request.items.every(i => i.nutrition === undefined)).toBe(true);
  });
  it('a group says it adds no macros when a linked supplement is in it, and never offers itself for a single pending take', () => {
    const day = dayOf({ supplements: [daySupplementOf({ version: linkedVersion }), daySupplementOf({ id: second, name: 'Zinc', sortOrder: 1, occurrences: [occurrenceOf({ slotKey: slot2 })] })] });
    const view = show(sheet(entryOf(day)));
    expect(view.getByText(/solo el suplemento: no suma comidas ni macros/)).toBeTruthy();
    const single = show(sheet(entryOf()));
    expect(single.queryByTestId('supplement-group-morning')).toBeNull();
  });
  it('a partial take is not part of a group of pending ones', () => {
    const day = dayOf({ supplements: [daySupplementOf(), daySupplementOf({ id: second, sortOrder: 1, occurrences: [occurrenceOf({ slotKey: slot2, state: 'partial', consumed: 1, remaining: 1, events: [eventOf({ supplementId: second, quantity: 1 })] })] })] });
    expect(show(sheet(entryOf(day))).queryByTestId('supplement-group-morning')).toBeNull();
  });
});

describe('states, corrections and undo', () => {
  const partialDay = () => dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ state: 'partial', consumed: 1, remaining: 1, events: [eventOf({ quantity: 1 })] })] })] });
  it('completes what is missing in one tap with the remaining quantity', () => {
    const view = show(sheet(entryOf(partialDay())));
    expect(view.getByText('Parcial · 1 cápsula de 2 cápsulas')).toBeTruthy();
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ items: [{ quantity: 1 }] });
  });
  it('«Hoy no» skips an untouched take; with consumption only the remainder', () => {
    let view = show(sheet(entryOf()));
    fireEvent.press(view.getByTestId(`supplement-more-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId('supplement-action-skip'));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ items: [{ kind: 'skip_slot', quantity: null, unit: null }] });
    view.unmount();
    mockController.submit.mockClear();
    view = show(sheet(entryOf(partialDay())));
    fireEvent.press(view.getByTestId(`supplement-more-${supplementId}-${slotKey}`));
    expect(view.getByText('Omitir el resto')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-action-skip'));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ items: [{ kind: 'skip_remainder' }] });
  });
  it('a registered take offers correction and undo, never a second «Hoy no»', () => {
    const day = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ state: 'registered', consumed: 2, remaining: 0, events: [eventOf()] })] })] });
    const view = show(sheet(entryOf(day)));
    expect(view.queryByTestId(`supplement-quick-${supplementId}-${slotKey}`)).toBeNull();
    fireEvent.press(view.getByTestId(`supplement-more-${supplementId}-${slotKey}`));
    expect(view.queryByTestId('supplement-action-skip')).toBeNull();
    fireEvent.press(view.getByTestId(`supplement-action-undo-${operationId}`));
    expect(mockController.submit.mock.calls[0][0]).toEqual({ operation: 'undo', date: DAY, operationId, events: [{ id: eventId, updatedAt: eventOf().updatedAt }], mealIds: [] });
  });
  it('correction sends the quantity and time with the event revision it was opened on', () => {
    const day = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ state: 'registered', consumed: 2, remaining: 0, events: [eventOf()] })] })] });
    const view = show(sheet(entryOf(day)));
    fireEvent.press(view.getByTestId(`supplement-more-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId(`supplement-action-correct-${eventId}`));
    fireEvent.changeText(view.getByLabelText('Cantidad'), '1');
    fireEvent.changeText(view.getByLabelText('Hora (opcional)'), '09:15');
    fireEvent.press(view.getByTestId('supplement-correct-save'));
    expect(mockController.submit.mock.calls[0][0]).toEqual({ operation: 'correct', date: DAY, eventId, expectedUpdatedAt: eventOf().updatedAt, quantity: 1, declaredTime: '09:15',
      target: { supplementId, slotKey, unit: 'capsule', customUnitLabel: null } });
  });
  it('a correction opened on an event that changed meanwhile cannot be saved: the user is told', () => {
    const open = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ state: 'registered', consumed: 2, remaining: 0, events: [eventOf()] })] })] });
    const view = show(sheet(entryOf(open)));
    fireEvent.press(view.getByTestId(`supplement-more-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId(`supplement-action-correct-${eventId}`));
    const changed = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ state: 'registered', consumed: 2, remaining: 0, events: [eventOf({ updatedAt: '2026-12-15T12:00:00.000001Z' })] })] })] });
    view.rerender(wrap(sheet(entryOf(changed))));
    expect(view.getByText(/cambió mientras lo corregías/)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-correct-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('a take that changed while its sheet was open cannot be saved from the old reading', () => {
    const view = show(sheet(entryOf(linkedDay())));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId('supplement-choice-none'));
    const moved = dayOf({ supplements: [daySupplementOf({ version: linkedVersion, occurrences: [occurrenceOf({ revision: 'd'.repeat(64) })] })] });
    view.rerender(wrap(sheet(entryOf(moved))));
    expect(view.getByText(/cambió mientras la registrabas/)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('an extra take uses the schedule revision of the supplement and the unit of its version, and is not a scheduled take', () => {
    const view = show(sheet(entryOf(dayOf({ supplements: [daySupplementOf({ occurrences: [] })] }))));
    fireEvent.press(view.getByTestId('supplement-additional'));
    fireEvent.press(view.getByTestId(`supplement-pick-${supplementId}`));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ operation: 'register', items: [{ slotKey: null, revision, unit: 'capsule', quantity: 2 }] });
  });
  it('lists the extra takes of the day apart, with their time source in words', () => {
    const extra = eventOf({ slotKey: null, declaredTime: '21:00', timeSource: 'declared' });
    const view = show(sheet(entryOf(dayOf({ supplements: [daySupplementOf({ additional: [extra] })] }))));
    expect(view.getByText('Otras tomas')).toBeTruthy();
    expect(view.getByText('a las 21:00')).toBeTruthy();
  });
});

describe('opened from a supplement history', () => {
  const scopedSheet = (entry: DayEntry) => <DayRegisterSheet controller={controller} date={DAY} entry={entry} onClose={jest.fn()} state={idle()} supplementId={supplementId} />;
  it('lists only that supplement and does not show the whole day summary as if it were its own', () => {
    const view = show(scopedSheet(entryOf(twoDay())));
    expect(view.getAllByText('Magnesio').length).toBeGreaterThan(0);
    expect(view.queryByText('Zinc')).toBeNull();
    expect(view.queryByText(/0 de 2 tomas registradas/)).toBeNull();
    expect(view.queryByTestId(`supplement-quick-${second}-${slot2}`)).toBeNull();
  });
  it('a retroactive take from here carries only that supplement', () => {
    const view = show(scopedSheet(entryOf(twoDay())));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    expect(mockController.submit).toHaveBeenCalledTimes(1);
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ operation: 'register', date: DAY, items: [{ supplementId, slotKey }] });
    expect((mockController.submit.mock.calls[0][0] as { items: unknown[] }).items).toHaveLength(1);
  });
  it('Deshacer of an operation that also touched another supplement still reverts the whole operation', () => {
    const otherEvent = eventOf({ id: '52200000-0000-4000-8000-0000000000e2', supplementId: second, slotKey: slot2, quantity: 1 });
    const day = dayOf({ supplements: [
      daySupplementOf({ occurrences: [occurrenceOf({ state: 'registered', consumed: 2, remaining: 0, events: [eventOf()] })] }),
      daySupplementOf({ id: second, name: 'Zinc', sortOrder: 1, occurrences: [occurrenceOf({ slotKey: slot2, dose: 1, state: 'registered', consumed: 1, remaining: 0, events: [otherEvent] })] }),
    ] });
    const view = show(scopedSheet(entryOf(day)));
    fireEvent.press(view.getByTestId(`supplement-more-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId(`supplement-action-undo-${operationId}`));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ operation: 'undo', date: DAY, operationId });
    expect((mockController.submit.mock.calls[0][0] as { events: { id: string }[] }).events.map(e => e.id).sort()).toEqual([eventId, otherEvent.id].sort());
  });
  it('a date where the supplement has nothing says so', () => {
    const view = show(scopedSheet(entryOf(dayOf({ supplements: [] }))));
    expect(view.getByText('Ese día no tiene tomas ni pauta de este suplemento.')).toBeTruthy();
  });
});

describe('context', () => {
  const conditionalDay = (patch = {}) => dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ eligible: false, conditional: 'pending_context' })] })], ...patch });
  it('a conditional take is neutral (not pending, not registrable) and the manual selector sets the day with its revision', () => {
    const view = show(sheet(entryOf(conditionalDay())));
    expect(view.getByText('2 cápsulas · según tu día')).toBeTruthy();
    expect(view.queryByTestId(`supplement-quick-${supplementId}-${slotKey}`)).toBeNull();
    fireEvent.press(view.getByLabelText('Descanso'));
    expect(mockController.submit.mock.calls[0][0]).toEqual({ operation: 'context', date: DAY, context: 'rest', expectedUpdatedAt: null });
  });
  it('a manual choice is replaced with its own revision and can be cleared', () => {
    const manual = conditionalDay({ context: { value: 'rest', source: 'manual', manual: { context: 'rest', updatedAt: '2026-12-15T11:00:00.000001Z' }, revision: 'c'.repeat(64) } });
    const view = show(sheet(entryOf(manual)));
    fireEvent.press(view.getByLabelText('Sin definir'));
    expect(mockController.submit.mock.calls[0][0]).toEqual({ operation: 'context', date: DAY, context: null, expectedUpdatedAt: '2026-12-15T11:00:00.000001Z' });
  });
  it('a real training session decides the day: no manual selector', () => {
    const bySession = conditionalDay({ context: { value: 'training', source: 'session', manual: null, revision: 'c'.repeat(64) } });
    const view = show(sheet(entryOf(bySession)));
    expect(view.queryByLabelText('Descanso')).toBeNull();
    expect(view.getByText('Día de entrenamiento · por tu sesión')).toBeTruthy();
  });
  it('no selector, and no «Sin definir», when nothing depends on the day type', () => {
    const view = show(sheet(entryOf()));
    expect(view.queryByLabelText('Descanso')).toBeNull();
    expect(view.queryByText('Sin definir')).toBeNull();
  });
});

describe('barriers in the UI', () => {
  it('an outdated or failed day cannot be written from, and says so with a retry', () => {
    const view = show(sheet(entryOf(dayOf(), { outdated: true })));
    expect(view.getByText(/no registramos nada nuevo/)).toBeTruthy();
    expect(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`).props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(view.getByTestId('supplement-day-retry'));
    expect(mockController.loadDay).toHaveBeenCalledWith(DAY);
  });
  it('a day that has not arrived yet can be looked at, never written', () => {
    const future = dayOf({ date: '2026-12-16', today: DAY });
    const view = show(sheet(entryOf(future), idle(), '2026-12-16'));
    expect(view.getByText(/todavía no llegó/)).toBeTruthy();
    expect(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`).props.accessibilityState?.disabled).toBe(true);
  });
  it('while a write is in flight nothing else can be started', () => {
    const view = show(sheet(entryOf(), idle({ write: 'pending' })));
    expect(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`).props.accessibilityState?.disabled).toBe(true);
    expect(view.queryByText('Guardando…')).toBeNull();
  });
  it('an unsettled write inside the sheet offers its recovery', () => {
    const view = show(sheet(entryOf(), idle({ write: 'uncertain' })));
    fireEvent.press(view.getByTestId('supplement-recover'));
    expect(mockController.recover).toHaveBeenCalledTimes(1);
  });
  it('loading and failed first reads are not an empty day', () => {
    expect(show(sheet(undefined)).getByText('Cargando tus tomas…')).toBeTruthy();
    const view = show(sheet({ load: 'error', day: null, outdated: false }));
    expect(view.getByText(/No pudimos cargar tus tomas/)).toBeTruthy();
    expect(view.queryByText(/No tenés tomas previstas/)).toBeNull();
  });
  it('a day with nothing scheduled says so plainly', () => {
    const day = dayOf({ supplements: [daySupplementOf({ occurrences: [] })], summary: { scheduled: null, resolved: null, registered: null, partialOpen: null, skipped: null, unregistered: null, pendingContext: 0 } });
    const view = show(sheet(entryOf(day)));
    expect(view.getByText('No tenés tomas previstas para este día.')).toBeTruthy();
  });
  it('returns to the list when its own write is confirmed, but not for another surface\'s', () => {
    const view = show(sheet(entryOf(linkedDay())));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId('supplement-choice-none'));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    const origin = mockController.submit.mock.calls[0][1] as string;
    const completed = (who: string | null, seq: number) => ({ seq, operation: 'register' as const, supplementId, origin: who, date: DAY, nutritionTouched: false, operationId });
    view.rerender(wrap(sheet(entryOf(linkedDay()), idle({ completed: completed('another-surface', 1) }))));
    expect(view.getByTestId('supplement-consume-save')).toBeTruthy();
    view.rerender(wrap(sheet(entryOf(linkedDay()), idle({ completed: completed(origin, 2) }))));
    expect(view.queryByTestId('supplement-consume-save')).toBeNull();
    expect(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`)).toBeTruthy();
  });
  it('keeps a last write confirmed before the sheet opened from closing it', () => {
    const old = { seq: 7, operation: 'register' as const, supplementId, origin: null, date: DAY, nutritionTouched: false, operationId };
    const view = show(sheet(entryOf(linkedDay()), idle({ completed: old })));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    expect(view.getByTestId('supplement-consume-save')).toBeTruthy();
  });
});


const PAST = '2026-12-14';
const created = { mode: 'created', mealId, mealAvailable: true, mealChangedElsewhere: false, values: { foodQuantity: 2, foodUnit: 'g', calories: 8, proteinG: 0, carbsG: null, fatG: null } } as const;

describe('extra and retroactive takes', () => {
  const extra = (patch = {}) => eventOf({ slotKey: null, ...patch });
  const withExtra = (e = extra(), patch = {}) => dayOf({ supplements: [daySupplementOf({ occurrences: [], additional: [e], ...patch })] });
  it('an extra take can be corrected from the list, with the supplement and unit it was read with', () => {
    const view = show(sheet(entryOf(withExtra())));
    fireEvent.press(view.getByTestId(`supplement-extra-${eventId}`));
    fireEvent.press(view.getByTestId(`supplement-action-correct-${eventId}`));
    expect(view.getByText(/15\/12\/2026/)).toBeTruthy();
    fireEvent.changeText(view.getByLabelText('Cantidad'), '3');
    fireEvent.press(view.getByTestId('supplement-correct-save'));
    expect(mockController.submit.mock.calls[0][0]).toEqual({ operation: 'correct', date: DAY, eventId, expectedUpdatedAt: eventOf().updatedAt, quantity: 3, declaredTime: null,
      target: { supplementId, slotKey: null, unit: 'capsule', customUnitLabel: null } });
  });
  it('an extra take can be undone as its exact operation, with the meals it created', () => {
    const view = show(sheet(entryOf(withExtra(extra({ nutrition: created })))));
    fireEvent.press(view.getByTestId(`supplement-extra-${eventId}`));
    fireEvent.press(view.getByTestId(`supplement-action-undo-${operationId}`));
    expect(mockController.submit.mock.calls[0][0]).toEqual({ operation: 'undo', date: DAY, operationId, events: [{ id: eventId, updatedAt: eventOf().updatedAt }], mealIds: [mealId] });
  });
  it('undo of a take whose created meal was edited elsewhere is not offered (the server would refuse the whole operation)', () => {
    const changed = { ...created, mealChangedElsewhere: true };
    const view = show(sheet(entryOf(withExtra(extra({ nutrition: changed })))));
    fireEvent.press(view.getByTestId(`supplement-extra-${eventId}`));
    expect(view.getByText(/cambió en Nutrición: no se puede deshacer desde acá/)).toBeTruthy();
    fireEvent.press(view.getByTestId(`supplement-action-undo-${operationId}`));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('an extra take stays barred like any write: not while the day is outdated', () => {
    const view = show(sheet(entryOf(withExtra(), { outdated: true })));
    fireEvent.press(view.getByTestId(`supplement-extra-${eventId}`));
    fireEvent.press(view.getByTestId(`supplement-action-undo-${operationId}`));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('before the first schedule an extra take needs an explicit unit: nothing from a future schedule travels, and no obligation is created', () => {
    const day = dayOf({ date: PAST, supplements: [daySupplementOf({ version: null, occurrences: [] })], summary: { scheduled: null, resolved: null, registered: null, partialOpen: null, skipped: null, unregistered: null, pendingContext: 0 } });
    const view = show(sheet(entryOf(day), idle(), PAST));
    expect(view.getByText(/14\/12\/2026/)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-additional'));
    expect(view.getByText('Sin pauta ese día')).toBeTruthy();
    fireEvent.press(view.getByTestId(`supplement-pick-${supplementId}`));
    expect(view.getByText('Antes de tu primera pauta', { exact: false })).toBeTruthy();
    fireEvent.press(view.getByText('Scoops'));
    fireEvent.changeText(view.getByLabelText('Cantidad'), '1');
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit.mock.calls[0][0]).toEqual({ operation: 'register', date: PAST, items: [{ supplementId, kind: 'consume', slotKey: null, quantity: 1, unit: 'scoop', customUnitLabel: null, declaredTime: null, revision }] });
    expect(JSON.stringify(mockController.submit.mock.calls[0][0])).not.toMatch(/nutrition/);
  });
  it('a custom unit needs its name (1 to 24 characters) and is sent normalised', () => {
    const day = dayOf({ date: PAST, supplements: [daySupplementOf({ version: null, occurrences: [] })] });
    const view = show(sheet(entryOf(day), idle(), PAST));
    fireEvent.press(view.getByTestId('supplement-additional'));
    fireEvent.press(view.getByTestId(`supplement-pick-${supplementId}`));
    fireEvent.press(view.getByText('Otra'));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(view.getByText('Escribí la unidad, hasta 24 caracteres.')).toBeTruthy();
    fireEvent.changeText(view.getByLabelText('Nombre de la unidad'), '  medida   chica ');
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ items: [{ unit: 'custom', customUnitLabel: 'medida chica', slotKey: null }] });
  });
  it('the catalogue, when it is already read, only suggests the unit (never a dose, equivalence or food)', () => {
    const day = dayOf({ date: PAST, supplements: [daySupplementOf({ version: null, occurrences: [] })] });
    const catalog = { today: DAY, orderRevision: revision, supplements: [{ id: supplementId, name: 'Magnesio', iconKey: 'capsule', sortOrder: 0, archivedAt: null, createdAt: 'x', updatedAt: 'x', versions: [{ ...version, unit: 'scoop' as const }] }] };
    const view = show(sheet(entryOf(day), idle({ catalog: catalog as never }), PAST));
    fireEvent.press(view.getByTestId('supplement-additional'));
    fireEvent.press(view.getByTestId(`supplement-pick-${supplementId}`));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ items: [{ unit: 'scoop' }] });
    expect(view.queryByTestId('supplement-choice-none')).toBeNull();
    expect(mockController.load).not.toHaveBeenCalled();
  });
  it('an archived supplement is offered only where it had a schedule or the day already passed', () => {
    const archived = daySupplementOf({ archivedAt: '2026-12-10T00:00:00Z', version: null, occurrences: [] });
    const today = show(sheet(entryOf(dayOf({ supplements: [archived] }))));
    expect(today.queryByTestId('supplement-additional')).toBeNull();
    today.unmount();
    const past = show(sheet(entryOf(dayOf({ date: PAST, supplements: [archived] })), idle(), PAST));
    fireEvent.press(past.getByTestId('supplement-additional'));
    expect(past.getByText('Archivado')).toBeTruthy();
  });
  it('a supplement archived today still registers a take that was scheduled on that past day, and joins its group', () => {
    const archived = (id: string, slot: string) => daySupplementOf({ id, archivedAt: '2026-12-15T09:00:00Z', occurrences: [occurrenceOf({ slotKey: slot })] });
    const day = dayOf({ date: PAST, supplements: [archived(supplementId, slotKey), archived(second, slot2)], summary: { scheduled: 2, resolved: 0, registered: 0, partialOpen: 0, skipped: 0, unregistered: 2, pendingContext: 0 } });
    const view = show(sheet(entryOf(day), idle(), PAST));
    expect(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-group-morning'));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ operation: 'register', date: PAST });
    expect((mockController.submit.mock.calls[0][0] as { items: unknown[] }).items).toHaveLength(2);
  });
});

describe('the day of the sheet', () => {
  it('shows the day unmistakably and keeps it if the screen moves on (midnight): nothing is sent to the new day', () => {
    const view = show(sheet(entryOf(twoDay())));
    expect(view.getByText(/Hoy · 15\/12\/2026/)).toBeTruthy();
    const next = '2026-12-16';
    view.rerender(wrap(<DayRegisterSheet controller={controller} date={next} entry={entryOf(dayOf({ date: next, today: next }))} onClose={jest.fn()} state={idle({ days: { [DAY]: entryOf(twoDay()) } })} />));
    expect(view.getByText(/La pantalla ya cambió de día/)).toBeTruthy();
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ operation: 'register', date: DAY });
    expect(mockController.watchDay).toHaveBeenCalledWith(DAY);
  });
  it('a draft in progress keeps its own day when the screen moves on', () => {
    const view = show(sheet(entryOf(linkedDay())));
    fireEvent.press(view.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId('supplement-choice-none'));
    const next = '2026-12-16';
    view.rerender(wrap(<DayRegisterSheet controller={controller} date={next} entry={entryOf(dayOf({ date: next, today: next }))} onClose={jest.fn()} state={idle({ days: { [DAY]: entryOf(linkedDay()) } })} />));
    fireEvent.press(view.getByTestId('supplement-consume-save'));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ date: DAY });
  });
});

describe('groups and summary', () => {
  const many = (n: number) => dayOf({
    supplements: Array.from({ length: n }, (_, i) => daySupplementOf({ id: `52200000-0000-4000-8000-${String(i + 100).padStart(12, '0')}`, name: `S${i}`, sortOrder: i, occurrences: [occurrenceOf({ slotKey: `52200000-0000-4000-8000-${String(i + 500).padStart(12, '0')}` })] })),
    summary: { scheduled: n, resolved: 0, registered: 0, partialOpen: 0, skipped: 0, unregistered: n, pendingContext: 0 },
  });
  it('with more than 20 pending takes it says exactly what goes now and what stays, and sends 20 in one atomic operation', () => {
    const view = show(sheet(entryOf(many(21))));
    expect(view.getByText('Registrar 20 de 21 pendientes')).toBeTruthy();
    expect(view.getByText(/Se registran 20 juntas; las otras 1 quedan pendientes/)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-group-morning'));
    expect((mockController.submit.mock.calls[0][0] as { items: unknown[] }).items).toHaveLength(20);
    expect(mockController.submit).toHaveBeenCalledTimes(1);
  });
  it('with 20 or fewer the button promises exactly what it sends', () => {
    const view = show(sheet(entryOf(many(20))));
    expect(view.getByText('Registrar 20 pendientes')).toBeTruthy();
    expect(view.queryByText(/quedan pendientes/)).toBeNull();
  });
  it('a partial take is shown as partial, not as nothing, and never as «sin pendientes»', () => {
    const day = dayOf({ summary: { scheduled: 3, resolved: 1, registered: 1, partialOpen: 1, skipped: 0, unregistered: 1, pendingContext: 0 } });
    const view = show(<HomeSupplements surface={surface(entryOf(day))} />);
    expect(view.getByText('1 de 3 tomas completas')).toBeTruthy();
    expect(view.getByText('1 parcial por completar · 1 sin registrar')).toBeTruthy();
    const open = dayOf({ summary: { scheduled: 2, resolved: 1, registered: 1, partialOpen: 1, skipped: 0, unregistered: 0, pendingContext: 0 } });
    const second = show(<HomeSupplements surface={surface(entryOf(open))} />);
    expect(second.getByText('1 parcial por completar')).toBeTruthy();
    expect(second.queryByText(/Sin pendientes/)).toBeNull();
  });
  it('a take whose remainder was skipped counts as a partial with consumption, not as skipped', () => {
    const day = dayOf({ summary: { scheduled: 2, resolved: 2, registered: 1, partialOpen: 0, skipped: 0, unregistered: 0, pendingContext: 0 } });
    const view = show(<HomeSupplements surface={surface(entryOf(day))} />);
    expect(view.getByText('1 parcial con el resto omitido · Sin pendientes')).toBeTruthy();
    expect(view.queryByText(/omitida entera/)).toBeNull();
  });
});

describe('context over a Nutrición mark', () => {
  const gymDay = (patch = {}) => dayOf({
    supplements: [daySupplementOf({ occurrences: [occurrenceOf({ eligible: true })], version: { ...version, frequency: 'training' } })],
    context: { value: 'training', source: 'nutrition', manual: null, revision: 'c'.repeat(64) }, ...patch,
  });
  it('shows the effective source and lets a manual choice take priority; going back removes only that choice', () => {
    const conditional = dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ eligible: true, conditional: null }), occurrenceOf({ slotKey: slot2, position: 1, eligible: false, conditional: 'not_applicable' })] })], context: { value: 'training', source: 'nutrition', manual: null, revision: 'c'.repeat(64) } });
    const view = show(sheet(entryOf(conditional)));
    expect(view.getByText('Tu día · Día de entrenamiento · marcado en Nutrición')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Descanso'));
    expect(mockController.submit.mock.calls[0][0]).toEqual({ operation: 'context', date: DAY, context: 'rest', expectedUpdatedAt: null });
    mockController.submit.mockClear();
    const manual = { ...conditional, context: { value: 'rest' as const, source: 'manual' as const, manual: { context: 'rest' as const, updatedAt: '2026-12-15T11:00:00.000001Z' }, revision: 'd'.repeat(64) } };
    const again = show(sheet(entryOf(manual)));
    expect(again.getByText('Tu día · Día de descanso · lo marcaste vos')).toBeTruthy();
    fireEvent.press(again.getByLabelText('Sin definir'));
    expect(mockController.submit.mock.calls[0][0]).toEqual({ operation: 'context', date: DAY, context: null, expectedUpdatedAt: '2026-12-15T11:00:00.000001Z' });
    void gymDay;
  });
});

describe('notices that outlive the sheet', () => {
  const noticed = (patch = {}) => idle({ notice: { kind: 'conflict', code: 'SUPPLEMENT_DAY_CHANGED', message: 'Esa toma cambió mientras la registrabas.', date: DAY }, ...patch });
  it('a conflict stays visible in Inicio and Nutrición with its day, a refresh and a way to dismiss it', () => {
    const home = show(<HomeSupplements surface={surface(entryOf(twoDay()), noticed())} />);
    expect(home.getByText(/15\/12\/2026 · Esa toma cambió/)).toBeTruthy();
    fireEvent.press(home.getByTestId('supplement-notice-refresh'));
    expect(mockController.loadDay).toHaveBeenCalledWith(DAY);
    fireEvent.press(home.getByTestId('supplement-notice-dismiss'));
    expect(mockController.dismissNotice).toHaveBeenCalledTimes(1);
    home.unmount();
    const nutrition = show(<NutritionSupplements onManage={mockManage} surface={surface(entryOf(twoDay()), noticed())} />);
    expect(nutrition.getByText(/Esa toma cambió/)).toBeTruthy();
  });
  it('shows nothing without a notice, and a write that was confirmed (notice cleared) is not presented as a problem', () => {
    const view = show(<HomeSupplements surface={surface(entryOf(twoDay()), idle({ completed: { seq: 1, operation: 'register', supplementId, origin: null, date: DAY, nutritionTouched: false, operationId } }))} />);
    expect(view.queryByTestId('supplement-notice-refresh')).toBeNull();
  });
  it('a notice without a day (catalogue) is left to the administration screens', () => {
    const view = show(<HomeSupplements surface={surface(entryOf(twoDay()), idle({ notice: { kind: 'error', message: 'Sin día.' } }))} />);
    expect(view.queryByText('Sin día.')).toBeNull();
  });
});

describe('failures are not absence', () => {
  it('an empty reading that could not be refreshed says so in Inicio and Nutrición instead of hiding the block', () => {
    const stale = entryOf(dayOf({ supplements: [] }), { load: 'error' });
    const home = show(<HomeSupplements surface={surface(stale)} />);
    expect(home.getByText(/No pudimos cargar tus suplementos/)).toBeTruthy();
    home.unmount();
    const nutrition = show(<NutritionSupplements onManage={mockManage} surface={surface(stale)} />);
    expect(nutrition.getByTestId('nutrition-supplements-retry')).toBeTruthy();
  });
});

describe('correcting a take whose meal is not available', () => {
  it('does not promise what the server decides: it is tried, and a meal edited in its day is not rescaled from here', () => {
    const gone = { ...created, mealAvailable: false, mealChangedElsewhere: true };
    const view = show(sheet(entryOf(dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ state: 'registered', consumed: 2, remaining: 0, events: [eventOf({ nutrition: gone })] })] })] }))));
    fireEvent.press(view.getByTestId(`supplement-more-${supplementId}-${slotKey}`));
    fireEvent.press(view.getByTestId(`supplement-action-correct-${eventId}`));
    expect(view.getByText(/Probamos corregir el registro: si la comida está en otro día, no se cambia nada/)).toBeTruthy();
    expect(view.queryByText(/se corrige solo el registro/)).toBeNull();
    fireEvent.changeText(view.getByLabelText('Cantidad'), '1');
    fireEvent.press(view.getByTestId('supplement-correct-save'));
    expect(mockController.submit).toHaveBeenCalledTimes(1);
    mockController.submit.mockClear();
    view.unmount();
    const edited = { ...created, mealChangedElsewhere: true };
    const blocked = show(sheet(entryOf(dayOf({ supplements: [daySupplementOf({ occurrences: [occurrenceOf({ state: 'registered', consumed: 2, remaining: 0, events: [eventOf({ nutrition: edited })] })] })] }))));
    fireEvent.press(blocked.getByTestId(`supplement-more-${supplementId}-${slotKey}`));
    fireEvent.press(blocked.getByTestId(`supplement-action-correct-${eventId}`));
    expect(blocked.getByText(/cambió en Nutrición, así que no se puede corregir desde acá/)).toBeTruthy();
    fireEvent.press(blocked.getByTestId('supplement-correct-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
});


describe('visibility edges', () => {
  const PAST_ = '2026-12-08';
  const archivedDay = () => dayOf({ date: PAST_, supplements: [daySupplementOf({ archivedAt: '2026-12-10T00:00:00Z' })], summary: { scheduled: 1, resolved: 0, registered: 0, partialOpen: 0, skipped: 0, unregistered: 1, pendingContext: 0 } });
  it('Nutrición, with only archived supplements and a past day with a pauta in force, opens the retroactive register; Inicio shows no placeholder', () => {
    const entry = entryOf(archivedDay());
    const nutrition = show(<NutritionSupplements onManage={mockManage} surface={{ ...surface(entry), date: PAST_ }} />);
    expect(nutrition.getByTestId('nutrition-supplements-section')).toBeTruthy();
    fireEvent.press(nutrition.getByTestId('nutrition-supplements-register'));
    expect(view_text(nutrition)).toBeTruthy();
    fireEvent.press(nutrition.getByTestId(`supplement-quick-${supplementId}-${slotKey}`));
    expect(mockController.submit.mock.calls[0][0]).toMatchObject({ operation: 'register', date: PAST_ });
    nutrition.unmount();
    expect(show(<HomeSupplements surface={{ ...surface(entry), date: PAST_ }} />).queryByTestId('home-supplements')).toBeNull();
  });
  it('Nutrición, with only archived supplements and no pauta that past day, offers the extra take', () => {
    const day = dayOf({ date: PAST_, supplements: [daySupplementOf({ archivedAt: '2026-12-10T00:00:00Z', version: null, occurrences: [] })] });
    const nutrition = show(<NutritionSupplements onManage={mockManage} surface={{ ...surface(entryOf(day)), date: PAST_ }} />);
    fireEvent.press(nutrition.getByTestId('nutrition-supplements-register'));
    expect(nutrition.getByTestId('supplement-additional')).toBeTruthy();
  });
  it('a dated notice survives an empty confirmed re-read in both surfaces until «Entendido», then they hide', () => {
    const notice = { kind: 'conflict' as const, code: 'SUPPLEMENT_DELETED', message: 'Ese suplemento ya no existe.', date: DAY };
    const empty = entryOf(dayOf({ supplements: [] }));
    for (const ui of [
      (st: SupplementState) => <HomeSupplements surface={surface(empty, st)} />,
      (st: SupplementState) => <NutritionSupplements onManage={mockManage} surface={surface(empty, st)} />,
    ]) {
      const view = show(ui(idle({ notice })));
      expect(view.getByText(/Ese suplemento ya no existe/)).toBeTruthy();
      fireEvent.press(view.getByTestId('supplement-notice-dismiss'));
      expect(mockController.dismissNotice).toHaveBeenCalled();
      mockController.dismissNotice.mockClear();
      view.unmount();
      expect(show(ui(idle())).queryByText(/Ese suplemento ya no existe/)).toBeNull();
    }
    expect(show(<HomeSupplements surface={surface(empty, idle())} />).queryByTestId('home-supplements')).toBeNull();
    expect(show(<NutritionSupplements onManage={mockManage} surface={surface(empty, idle())} />).queryByTestId('nutrition-supplements-section')).toBeNull();
    // A notice without a day (catalogue) does not keep an empty block alive.
    expect(show(<HomeSupplements surface={surface(empty, idle({ notice: { kind: 'error', message: 'x' } }))} />).queryByTestId('home-supplements')).toBeNull();
  });
  it('the selector stays when the only schedule is training and the day comes from a Nutrición mark; manual rest, then back', () => {
    const base = dayOf({
      supplements: [daySupplementOf({ version: { ...version, frequency: 'training' }, occurrences: [occurrenceOf({ eligible: true, conditional: null })] })],
      context: { value: 'training', source: 'nutrition', manual: null, revision: 'c'.repeat(64) },
    });
    const view = show(sheet(entryOf(base)));
    fireEvent.press(view.getByLabelText('Descanso'));
    expect(mockController.submit.mock.calls[0][0]).toEqual({ operation: 'context', date: DAY, context: 'rest', expectedUpdatedAt: null });
    mockController.submit.mockClear();
    view.unmount();
    const manual = { ...base, context: { value: 'rest' as const, source: 'manual' as const, manual: { context: 'rest' as const, updatedAt: '2026-12-15T11:00:00.000001Z' }, revision: 'd'.repeat(64) } };
    const again = show(sheet(entryOf(manual)));
    fireEvent.press(again.getByLabelText('Sin definir'));
    expect(mockController.submit.mock.calls[0][0]).toEqual({ operation: 'context', date: DAY, context: null, expectedUpdatedAt: '2026-12-15T11:00:00.000001Z' });
  });
});
const view_text = (v: { getByTestId: (id: string) => unknown }) => v.getByTestId('supplement-day-sheet');

void act;

describe('an open day sheet that loses authorization', () => {
  it('shows nothing of the day, even if a reading is still retained, and offers to read again', () => {
    const view = show(sheet(entryOf(twoDay())));
    expect(view.getByText('Magnesio')).toBeTruthy();
    view.rerender(wrap(sheet(entryOf(twoDay(), { load: 'denied' }))));
    expect(view.queryByText('Magnesio')).toBeNull();
    expect(view.queryByText('Zinc')).toBeNull();
    expect(view.getByText('Necesitás iniciar sesión de nuevo para ver tus tomas.')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-day-retry'));
    expect(mockController.loadDay).toHaveBeenCalledWith(DAY);
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('a failure that may pass keeps the confirmed day on screen', () => {
    const view = show(sheet(entryOf(twoDay(), { load: 'error' })));
    expect(view.getByText('Magnesio')).toBeTruthy();
    expect(view.queryByText('Necesitás iniciar sesión de nuevo para ver tus tomas.')).toBeNull();
  });
});

describe('integration requests (F2.1)', () => {
  beforeEach(() => { integrationStore.setAuth({ status: 'signed_in', userId: 'owner' }); });
  afterEach(() => { act(() => integrationStore.setAuth({ status: 'signed_out' })); });
  const send = (id: string, ui: React.ReactElement) => {
    const view = show(ui);
    act(() => integrationStore.offer({ action: 'supplement.log', date: DAY, params: { supplement: id } }));
    expect(integrationStore.peek(['supplement.log'])).toBeNull();
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(mockController.recover).not.toHaveBeenCalled();
    return view;
  };
  it('an id present that day opens the sheet scoped to it', () => {
    const view = send(second, <NutritionSupplements onManage={mockManage} surface={surface(entryOf(twoDay()))} />);
    const sheet = within(view.getByTestId('supplement-day-sheet'));
    expect(sheet.getAllByText('Zinc').length).toBeGreaterThan(0);
    expect(sheet.queryByText('Magnesio')).toBeNull();
  });
  it('a foreign id opens the sheet unscoped', () => {
    const view = send('52200000-0000-4000-8000-0000000000ff', <NutritionSupplements onManage={mockManage} surface={surface(entryOf(twoDay()))} />);
    const sheet = within(view.getByTestId('supplement-day-sheet'));
    expect(sheet.getAllByText('Zinc').length).toBeGreaterThan(0);
    expect(sheet.getAllByText('Magnesio').length).toBeGreaterThan(0);
  });
  it('an uncertain write completes without opening', () => {
    const view = send(second, <NutritionSupplements onManage={mockManage} surface={surface(entryOf(twoDay()), idle({ write: 'uncertain' }))} />);
    expect(view.queryByTestId('supplement-day-sheet')).toBeNull();
  });
  it('a denied read completes without opening', () => {
    const view = send(second, <NutritionSupplements onManage={mockManage} surface={surface(entryOf(twoDay(), { load: 'denied' }))} />);
    expect(view.queryByTestId('supplement-day-sheet')).toBeNull();
  });
});
