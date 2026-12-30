import { act, fireEvent, render, within } from '@testing-library/react-native';
import { useState, useSyncExternalStore } from 'react';
import { describe, expect, it, jest } from '@jest/globals';
import type { DayOccurrence, SupplementDay, SupplementWriteReceipt } from '@/api/supplements-day';
import { OwnlevelThemeProvider } from '@/design-system';
import { triggerHaptic } from '@/platform/haptics';
import { SupplementController, type SupplementApi } from './controller';
import { DayRegisterSheet } from './day-section';
import { NutritionSupplements } from './nutrition-section';
import { SupplementIntentRepository } from './storage';
import { catalog, DAY, dayOf, daySupplementOf, eventOf, failure, meta, occurrenceOf, operationId, slotKey, supplementId } from './fixture.test-helper';

jest.mock('@/api', () => ({ useMobileApi: () => ({ client: null }) }));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), triggerHaptic: jest.fn(), haptics: { selection: jest.fn() } }));
jest.mock('expo-router', () => ({ ...jest.requireActual<object>('expo-router'), useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]) }));
jest.mock('react-native-safe-area-context', () => ({ ...jest.requireActual<object>('react-native-safe-area-context'), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const ids = [supplementId, '52200000-0000-4000-8000-000000000002', '52200000-0000-4000-8000-000000000003'];
const names = ['Magnesio', 'Zinc', 'Omega'];
const OTHER = '2026-12-14';
type Written = Awaited<ReturnType<SupplementApi['write']>>;

/** The real controller over a day kept in memory: every write waits until the test answers it. */
async function setup(kind: 'sheet' | 'card' = 'sheet') {
  // What the server holds, by day and supplement: each day has its own takes.
  const facts = new Map<string, Partial<DayOccurrence>>();
  const day = (date: string): SupplementDay => {
    const occurrences = ids.map(id => occurrenceOf(facts.get(`${date}:${id}`)));
    const count = (state: DayOccurrence['state']) => occurrences.filter(o => o.state === state).length;
    return dayOf({ date, today: DAY, supplements: ids.map((id, n) => daySupplementOf({ id, name: names[n], sortOrder: n, occurrences: [occurrences[n]!] })),
      summary: { scheduled: 3, resolved: count('registered') + count('skipped') + count('partial_remainder_skipped'), registered: count('registered'), partialOpen: count('partial'), skipped: count('skipped'), unregistered: count('unregistered'), pendingContext: 0 } });
  };
  const map = new Map<string, string>();
  const storage = { getItem: async (k: string) => map.get(k) ?? null, setItem: async (k: string, v: string) => { map.set(k, v); }, removeItem: async (k: string) => { map.delete(k); } };
  const answers: ((result: Written) => void)[] = [];
  const api = {
    read: jest.fn<SupplementApi['read']>().mockResolvedValue({ status: 'ok', data: catalog, meta }),
    readDay: jest.fn<SupplementApi['readDay']>().mockImplementation(async date => ({ status: 'ok', data: day(date), meta })),
    write: jest.fn<SupplementApi['write']>().mockImplementation(() => new Promise(resolve => { answers.push(resolve); })),
  };
  let n = 0;
  const controller = new SupplementController(api, new SupplementIntentRepository(storage, 'owner'), () => `supplement:${++n}`);
  await controller.initialize();
  await controller.loadDay(DAY);
  await controller.loadDay(OTHER);
  let show!: (date: string) => void;
  function Surface() {
    const [date, setDate] = useState(DAY);
    show = setDate;
    const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
    return kind === 'sheet' ? <DayRegisterSheet controller={controller} date={date} entry={state.days[date]} onClose={jest.fn()} state={state} />
      : <NutritionSupplements onManage={jest.fn()} surface={{ controller, state, entry: state.days[date], date }} />;
  }
  jest.mocked(triggerHaptic).mockClear();
  const view = render(<OwnlevelThemeProvider initialMode="light"><Surface /></OwnlevelThemeProvider>);
  const settle = () => act(async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); });
  const button = (i: number) => view.getByTestId(`${kind === 'sheet' ? 'supplement-quick' : 'nutrition-supplement-mark'}-${ids[i]}-${slotKey}`);
  const press = async (i: number) => { fireEvent.press(button(i)); await settle(); };
  const sent = () => api.write.mock.calls.map(([intent]) => intent.operation === 'register' ? intent.items.map(item => item.supplementId) : []);
  const dates = () => api.write.mock.calls.map(([intent]) => 'date' in intent ? intent.date : null);
  const go = (date: string) => { act(() => show(date)); };
  /** Something else changed the take on the server (the sheet, another phone) and the day was read again. */
  const becomes = async (i: number, patch: Partial<DayOccurrence>) => { facts.set(`${DAY}:${ids[i]}`, patch); await act(async () => { await controller.loadDay(DAY, false); }); };
  const answer = async (index: number, result: Written) => { answers[index]!(result); await settle(); };
  const confirm = async (index: number) => {
    const written = sent()[index]!;
    const date = dates()[index]!;
    written.forEach(id => facts.set(`${date}:${id}`, { state: 'registered', consumed: 2, remaining: 0, events: [eventOf({ supplementId: id, quantity: 2, date })] }));
    const receipt: SupplementWriteReceipt = { operation: 'register', operationId, date, events: written.map(id => eventOf({ supplementId: id, quantity: 2 })) };
    await answer(index, { status: 'ok', data: receipt, meta });
  };
  return { view, api, controller, button, press, sent, dates, go, becomes, answer, confirm, settle, row: (i: number) => within(view.getByTestId(`supplement-row-${ids[i]}-${slotKey}`)) };
}
const conflict: Written = { status: 'conflict', code: 'SUPPLEMENT_DAY_CHANGED', message: 'x', meta } as Written;

describe('registering from the take itself', () => {
  it('the pressed button carries the wait, and becomes the check with one haptic only once it is confirmed', async () => {
    const t = await setup();
    await t.press(0);
    expect(t.button(0).props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(t.view.queryByText('Guardando…')).toBeNull();
    expect(triggerHaptic).not.toHaveBeenCalled();
    expect(t.view.getByText(/0 de 3 tomas registradas/)).toBeTruthy();
    await t.confirm(0);
    expect(t.row(0).getByTestId('supplement-take-done', { includeHiddenElements: true })).toBeTruthy();
    expect(t.view.getByText(/1 de 3 tomas registradas/)).toBeTruthy();
    expect(jest.mocked(triggerHaptic).mock.calls).toEqual([['setComplete']]);
  });
  it('pressing the same take again sends nothing more', async () => {
    const t = await setup();
    fireEvent.press(t.button(0)); fireEvent.press(t.button(0));
    await t.settle();
    await t.press(0);
    await t.confirm(0);
    expect(t.sent()).toEqual([[ids[0]]]);
  });
  it('other takes stay available: they wait their turn, one write at a time', async () => {
    const t = await setup();
    await t.press(0);
    expect(t.button(1).props.accessibilityState.disabled).toBe(false);
    await t.press(1);
    expect(t.button(1).props.accessibilityState).toMatchObject({ busy: true });
    expect(t.sent()).toEqual([[ids[0]]]);
    await t.confirm(0);
    expect(t.sent()).toEqual([[ids[0]], [ids[1]]]);
    await t.confirm(1);
    expect(t.view.getByText(/2 de 3 tomas registradas/)).toBeTruthy();
  });
  it('the group leaves out what is already on its way', async () => {
    const t = await setup();
    await t.press(0);
    fireEvent.press(t.view.getByTestId('supplement-group-morning'));
    await t.confirm(0);
    expect(t.sent()).toEqual([[ids[0]], [ids[1], ids[2]]]);
  });
  it('a refused take says so on its own row, what waited behind it is not sent, and it can be tried again', async () => {
    const t = await setup();
    await t.press(0); await t.press(1);
    await t.answer(0, conflict);
    expect(t.sent()).toHaveLength(1);
    expect(t.row(0).getByText(/cambió mientras la registrabas/)).toBeTruthy();
    expect(t.row(1).getByText('No se envió. Tocá Registrar otra vez.')).toBeTruthy();
    expect(t.view.getAllByText(/cambió mientras la registrabas/)).toHaveLength(1);
    expect(triggerHaptic).not.toHaveBeenCalled();
    await t.press(0);
    expect(t.view.queryByText(/cambió mientras la registrabas/)).toBeNull();
    await t.confirm(1);
    expect(t.sent()).toEqual([[ids[0]], [ids[0]]]);
  });
  it('an unknown result is checked from its row with the same key: never a second registration', async () => {
    const t = await setup();
    await t.press(0);
    await t.answer(0, failure as Written);
    expect(t.row(0).getByText(/No sabemos si se guardó/)).toBeTruthy();
    expect(t.view.queryByText('Falta confirmar un cambio')).toBeNull();
    expect(t.button(1).props.accessibilityState.disabled).toBe(true);
    fireEvent.press(t.view.getByTestId('supplement-recover'));
    await t.settle();
    expect(t.button(0).props.accessibilityState).toMatchObject({ busy: true });
    await t.confirm(1);
    const keys = t.api.write.mock.calls.map(([intent]) => intent.idempotencyKey);
    expect(keys).toEqual(['supplement:1', 'supplement:1']);
    expect(t.row(0).getByTestId('supplement-take-done', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('marking from the card of Nutrición', () => {
  it('the take keeps its place with the check, and the card counts it', async () => {
    const t = await setup('card');
    await t.press(0);
    expect(t.view.queryByText('Guardando…')).toBeNull();
    await t.confirm(0);
    expect(t.view.getByLabelText(/^Magnesio, .*registrada$/)).toBeTruthy();
    expect(t.view.getByText(/1 de 3 tomados/)).toBeTruthy();
    expect(t.button(1).props.accessibilityState.disabled).toBe(false);
  });
  it('changing the day while a take is being written leaves the wait, and the check, in its own day', async () => {
    const t = await setup('card');
    await t.press(0);
    t.go(OTHER);
    expect(t.button(0).props.accessibilityState).toMatchObject({ busy: false, disabled: false });
    // The same take of another day is another take: it waits its turn, and goes to its own date.
    await t.press(0);
    expect(t.button(0).props.accessibilityState).toMatchObject({ busy: true });
    await t.confirm(0);
    expect(t.view.queryByLabelText(/^Magnesio, .*registrada$/)).toBeNull();
    expect(t.dates()).toEqual([DAY, OTHER]);
    await t.confirm(1);
    expect(t.view.getByLabelText(/^Magnesio, .*registrada$/)).toBeTruthy();
    t.go(DAY);
    expect(t.view.getByLabelText(/^Magnesio, .*registrada$/)).toBeTruthy();
    expect(t.view.getByText(/1 de 3 tomados/)).toBeTruthy();
  });
  it('a take refused in one day is not told in another, and is still told on coming back', async () => {
    const t = await setup('card');
    await t.press(0); await t.press(1);
    t.go(OTHER);
    await t.answer(0, conflict);
    expect(t.dates()).toEqual([DAY]);
    expect(t.view.queryByText('No se envió. Tocá Registrar otra vez.')).toBeNull();
    expect(t.button(0).props.accessibilityState.disabled).toBe(false);
    t.go(DAY);
    expect(t.view.getAllByText(/cambió mientras la registrabas/)).toHaveLength(1);
    expect(t.view.getByText('No se envió. Tocá Registrar otra vez.')).toBeTruthy();
  });
  it('an unknown result belongs to its day: the other one offers no «Comprobar» on the same take', async () => {
    const t = await setup('card');
    await t.press(0);
    t.go(OTHER);
    await t.answer(0, failure as Written);
    expect(t.view.getByTestId(`nutrition-supplement-mark-${ids[0]}-${slotKey}`).props.accessibilityState.disabled).toBe(true);
    expect(t.view.queryByLabelText('Comprobar Magnesio')).toBeNull();
    t.go(DAY);
    expect(t.view.getByLabelText('Comprobar Magnesio')).toBeTruthy();
  });
  it('a take whose day could not be read again is said as not sent, never dropped in silence', async () => {
    const t = await setup('card');
    await t.press(0); await t.press(1);
    t.api.readDay.mockResolvedValueOnce(failure as never);
    await t.confirm(0);
    expect(t.sent()).toHaveLength(1);
    expect(t.view.getByText(/no están actualizados/)).toBeTruthy();
    expect(t.view.queryByLabelText(/^Magnesio, .*registrada$/)).toBeNull();
  });
  it.each([
    ['omitted', { state: 'skipped', consumed: 0, remaining: 0 }],
    ['corrected to a part, with the rest omitted', { state: 'partial_remainder_skipped', consumed: 1, remaining: 0 }],
  ] as [string, Partial<DayOccurrence>][])('a take marked here and later %s stops showing the check', async (_name, patch) => {
    const t = await setup('card');
    await t.press(0); await t.confirm(0);
    expect(t.view.getByLabelText(/^Magnesio, .*registrada$/)).toBeTruthy();
    await t.becomes(0, patch);
    expect(t.view.queryByLabelText(/^Magnesio, .*registrada$/)).toBeNull();
    expect(t.view.queryByText('Magnesio')).toBeNull();
    expect(t.view.getByText(/0 de 3 tomados/)).toBeTruthy();
  });
  it('a take marked here and later undone, or left partial, can be marked again', async () => {
    const t = await setup('card');
    await t.press(0); await t.confirm(0);
    await t.becomes(0, {});
    expect(t.button(0).props.accessibilityLabel).toMatch(/^Marcar Magnesio/);
    await t.becomes(0, { state: 'partial', consumed: 1, remaining: 1 });
    expect(t.button(0).props.accessibilityLabel).toMatch(/^Completar Magnesio, Faltan 1/);
  });
  it('a registered take corrected to another amount shows what was recorded', async () => {
    const t = await setup('card');
    await t.press(0); await t.confirm(0);
    await t.becomes(0, { state: 'registered', consumed: 3, remaining: 0 });
    expect(t.view.getByLabelText('Magnesio, 3 cápsulas, registrada')).toBeTruthy();
  });
});
