import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { integrationStore } from '@/integrations/store';
import { ActionSheetIOS, Alert, Dimensions, Modal, AppState, type AppStateStatus, RefreshControl, ScrollView, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import type { MobileApiClient } from '@/api/client';
import type { MobileApiReadResult } from '@/api/results';
import type { MobileNutritionDayResponse } from '@/api/nutrition-day';
import { GlassSurface, OwnlevelThemeProvider, spacing } from '@/design-system';
import { clearConfirmedReads } from '@/api/confirmed-read-cache';
import { NutritionDayScreen } from './day-screen';
import { NutritionConfigurationProvider } from './config-provider';
import { nutritionFixture } from './day-fixture.test-helper';
import { quickOptions, quickPreview, quickReceipt, quickDate, quickId } from './quick-fixture.test-helper';
import { personalFood } from './food-fixture.test-helper';
import { quickPinsStorageKey } from './quick-pins-storage';
import type { QuickSelection } from '@/api/nutrition-quick';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockSetParams = jest.fn();
let mockParams: Record<string, string> = {};
const mockRead = jest.fn<MobileApiClient['read']>();
const mockRequest = jest.fn<MobileApiClient['request']>();
const mockBackgroundRead = jest.fn<MobileApiClient['read']>(async options => ({ status: 'ok', data: nutritionFixture(options.path.split('/').at(-1)!), meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } }) as never);
let mockPlanned: unknown[] = [];
// What is planned has its own route: every other test runs with nothing planned.
const mockPlanRead = jest.fn<MobileApiClient['read']>(async options => ({ status: 'ok', data: { date: options.path.split('/').at(-2)!, today: mockToday, meals: mockPlanned }, meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } }) as never);
const screenClient = () => ({ read: ((options: Parameters<MobileApiClient['read']>[0]) => options.path.endsWith('/planned-meals') ? mockPlanRead(options) : options.background ? mockBackgroundRead(options) : mockRead(options)) as MobileApiClient['read'], request: mockRequest });
let mockClient = screenClient();
let mockUser = 'owner';
let mockToday = '2026-10-02';
jest.mock('./day-format', () => ({
  ...jest.requireActual<typeof import('./day-format')>('./day-format'), nutritionToday: () => mockToday,
}));
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: mockUser } } }) }));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams, useRouter: () => ({ navigate: mockNavigate, push: mockPush, setParams: mockSetParams }),
  // The day screen is the focused tab.
  useFocusEffect: (callback: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(callback, [callback]) }));
jest.mock('@/api/nutrition-report', () => ({
  ...jest.requireActual<typeof import('@/api/nutrition-report')>('@/api/nutrition-report'),
  fetchNutritionReport: (_client: unknown, query: import('@/api/nutrition-report').ReportQuery) => Promise.resolve({
    status: 'ok', data: jest.requireActual<typeof import('./report-fixture.test-helper')>('./report-fixture.test-helper').reportFixture(query), meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' },
  }),
}));
jest.mock('@expo/ui/swift-ui', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Host: View, Picker: View, HStack: View, Spacer: () => null, Text, DatePicker: () => null, Menu: ({ label, children }: { label?: import('react').ReactNode; children: import('react').ReactNode }) => <View>{label}{children}</View>, Image: () => null, Button: ({ label, onPress }: { label: string; onPress?: () => void }) => <Pressable onPress={onPress}><Text>{label}</Text></Pressable> };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
// Supplements (F1.2b): the shared controller is covered in src/supplements; here only how the day wires it.
let mockSupplementSurface: unknown = null;
let mockSupplementSync: (() => void) | null = null;
const mockSupplementDates: string[] = [];
jest.mock('@/supplements/use-day', () => {
  const actual = jest.requireActual<typeof import('@/supplements/use-day')>('@/supplements/use-day');
  return {
    ...actual,
    useSupplementSurface: (date: string) => { mockSupplementDates.push(date); return mockSupplementSurface ?? actual.useSupplementSurface(date); },
    useSupplementNutritionSync: (callback: () => void) => { mockSupplementSync = callback; actual.useSupplementNutritionSync(callback); },
  };
});
// The six seconds of «Deshacer» are real time, and under a full parallel run closing the editor can take longer. The tests that act on
// that notice hold it open (the longer screen-reader window, stretched); its expiry is covered with a fake clock in use-meal-notice.test.
let mockHeldNotice = false;
jest.mock('./use-metric-entry', () => {
  const actual = jest.requireActual<typeof import('./use-metric-entry')>('./use-metric-entry');
  return { ...actual, useScreenReader: () => { const reader = actual.useScreenReader(); return mockHeldNotice || reader; },
    get NOTICE_SCREEN_READER_MS() { return mockHeldNotice ? 600_000 : actual.NOTICE_SCREEN_READER_MS; } };
});
const holdNotice = () => { beforeEach(() => { mockHeldNotice = true; }); afterEach(() => { mockHeldNotice = false; }); };
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const ok = (date: string, data = nutritionFixture(date)): MobileApiReadResult<MobileNutritionDayResponse> => ({
  status: 'ok', data, meta: { durationMs: 10, httpStatus: 200, outcome: 'ok' },
});
const failure: MobileApiReadResult<MobileNutritionDayResponse> = { status: 'unavailable', reason: 'network',
  meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' } };
const element = (bottom = 0) => <SafeAreaInsetsContext.Provider value={{ top: 0, bottom, left: 0, right: 0 }}><OwnlevelThemeProvider initialMode="light"><NutritionConfigurationProvider><NutritionDayScreen /></NutritionConfigurationProvider></OwnlevelThemeProvider></SafeAreaInsetsContext.Provider>;
function finishMonthDismissal(view: ReturnType<typeof render>) {
  const sheet = view.UNSAFE_getAllByType(Modal).find(m => m.props.testID === 'nutrition-month-sheet-modal');
  if (sheet) fireEvent(sheet, 'dismiss');
}
function finishMealDismissal(view: ReturnType<typeof render>) {
  const sheet = view.UNSAFE_getAllByType(Modal).find(m => m.props.testID === 'meal-detail-sheet-modal');
  if (sheet) fireEvent(sheet, 'dismiss');
}
function finishDetailDismissal(view: ReturnType<typeof render>) {
  const sheet = view.UNSAFE_getAllByType(Modal).find(m => m.props.testID === 'nutrition-day-detail-sheet-modal');
  if (sheet) fireEvent(sheet,'dismiss');
}
const appStateListeners: ((state: AppStateStatus) => void)[] = [];
describe('Native Nutrition day', () => {
  beforeEach(async () => {
    mockParams = {}; mockNavigate.mockReset(); mockPlanned = [];
    clearConfirmedReads(mockClient as unknown as MobileApiClient);
    await AsyncStorage.clear(); mockRequest.mockReset();
    mockRead.mockReset(); mockBackgroundRead.mockReset();
    mockBackgroundRead.mockImplementation(async options => ({ status: 'ok', data: nutritionFixture(options.path.split('/').at(-1)!), meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } }) as never);
    mockUser = 'owner'; mockClient = screenClient(); mockToday = '2026-10-02';
    appStateListeners.length = 0;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      appStateListeners.push(listener);
      return { remove: () => { const index = appStateListeners.indexOf(listener); if (index >= 0) appStateListeners.splice(index, 1); } };
    });
  });
  it('opens the exact original day from Progreso and returns through the fixed chart route without a write', async () => {
    mockParams = { date: '2026-09-30', fromProgressNutrition: '1' };
    mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
    const view = render(element());
    await waitFor(() => expect(view.getByTestId('nutrition-day-screen')).toBeTruthy());
    await waitFor(() => expect(mockRead.mock.calls.some(([options]) => options.path === '/api/mobile/v1/nutrition/days/2026-09-30')).toBe(true));
    fireEvent.press(view.getByRole('button', { name: 'Volver al gráfico de Nutrición' }));
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/progress/trends/nutrition');
    expect(mockRequest).not.toHaveBeenCalled();
  });
  it('opens the period food date from Insights and returns to that exact three-month detail across New Year', async () => {
    mockToday = '2027-01-02';
    mockParams = { date: '2026-08-11', insightsReturn: '1', insightsPeriod: 'nutrition', insightsAsOf: '2026-11-07', insightsRevision: 'r1' };
    mockRead.mockImplementation(async options => {
      const date = options.path.split('/').pop()!;
      return ok(date, { ...nutritionFixture(date), today: mockToday }) as never;
    });
    const view = render(element());
    await view.findByRole('button', { name: 'Volver a las comidas del período' });
    await waitFor(() => expect(mockRead.mock.calls.some(([o]) => o.path === '/api/mobile/v1/nutrition/days/2026-08-11')).toBe(true));
    expect(mockRead.mock.calls.some(([o]) => o.path === '/api/mobile/v1/nutrition/days/2027-01-02')).toBe(false);
    fireEvent.press(view.getByRole('button', { name: 'Volver a las comidas del período' }));
    expect(mockNavigate).toHaveBeenLastCalledWith({ pathname: '/(tabs)/train/insights/period-nutrition', params: { asOf: '2026-11-07', revision: 'r1' } });
    expect(mockRequest).not.toHaveBeenCalled();
  });
  describe('Plan del día (#961)', () => {
    holdNotice();
    const row = (patch = {}) => ({ id: '41100000-0000-4000-8000-0000000000d1', updatedAt: '2026-10-01T12:00:00.000000Z', mealLabel: 'dinner', time: '21:00', title: 'Tarta', description: null, quantity: 1, unit: null,
      precision: 'label', calories: 520, proteinG: 30, carbsG: null, fatG: 20, base: { quantity: 1, calories: 520, proteinG: 30, carbsG: null, fatG: 20 }, source: 'same', ...patch });
    const reply = (data: object) => ({ status: 'ok', meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' }, data }) as never;
    beforeEach(() => { mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never); });

    it('shows it muted and named, outside the total, and «Lo comí» is one operation with one «Deshacer»', async () => {
      mockPlanned = [row()];
      const view = render(element()); const planned = await view.findByTestId(`planned-meal-${row().id}`);
      expect(within(planned).getByText(/^Previsto · (21:00 · )?520 kcal$/)).toBeTruthy();
      const day = nutritionFixture('2026-10-02').nutrition; if (day.status !== 'ok' || day.data.dayState !== 'recorded') throw new Error('fixture');
      const eaten = day.data.summary.calories.knownTotal, shown = (n: number) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(n);
      expect(view.getByTestId('nutrition-with-planned')).toHaveTextContent(new RegExp(`^Con lo previsto: ${shown(eaten + 520).replace('.', '\\.')} kcal`));
      expect(view.getByText(new RegExp(`· ${shown(eaten).replace('.', '\\.')} kcal`))).toBeTruthy();
      mockRequest.mockImplementation(async options => { mockPlanned = options.path.endsWith('/undo') ? [row({ updatedAt: '2026-10-02T12:00:00.000000Z' })] : [];
        return reply(options.path.endsWith('/undo') ? { status: 'undone', operationId: '41100000-0000-4000-8000-0000000000d9', date: '2026-10-02' }
          : { status: 'eaten', operationId: '41100000-0000-4000-8000-0000000000d9', date: '2026-10-02', id: row().id, meal: { id: '41100000-0000-4000-8000-0000000000d2', updatedAt: '2026-10-02T12:00:00.000000Z' } }); });
      fireEvent.press(view.getByTestId(`planned-eat-${row().id}`));
      fireEvent.press(await view.findByLabelText('Registrar · 520 kcal'));
      const sheet = () => view.UNSAFE_getAllByType(Modal).find(m => m.props.presentationStyle === 'pageSheet' && m.props.visible === false);
      await waitFor(() => expect(sheet()).toBeTruthy()); fireEvent(sheet()!, 'dismiss');
      expect(await view.findByText('Comida registrada')).toBeTruthy();
      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest.mock.calls[0][0]).toMatchObject({ path: `/api/mobile/v1/nutrition/planned-meals/${row().id}/eat`, body: { updatedAt: row().updatedAt, quantity: 1, mealLabel: 'dinner' } });
      await waitFor(() => expect(view.queryByTestId(`planned-meal-${row().id}`)).toBeNull());
      fireEvent.press(await view.findByLabelText('Deshacer lo previsto'));
      expect(await view.findByTestId(`planned-meal-${row().id}`)).toBeTruthy();
      expect(mockRequest).toHaveBeenCalledTimes(2); expect(mockRequest.mock.calls[1][0].path).toBe('/api/mobile/v1/nutrition/meal-plans/41100000-0000-4000-8000-0000000000d9/undo');
    });
    it('a day ahead offers planning only, never «Lo comí» nor a way to load a meal', async () => {
      mockParams = { date: '2026-10-04' }; mockPlanned = [row()];
      mockRead.mockImplementation(async options => { const date = options.path.split('/').pop()!; return ok(date, { ...nutritionFixture(date), today: '2026-10-02' }) as never; });
      const view = render(element()); await view.findByTestId(`planned-meal-${row().id}`);
      expect(view.getByLabelText('Prever comida')).toBeTruthy(); expect(view.queryByLabelText('Agregar comida')).toBeNull(); expect(view.queryByText('A mano')).toBeNull();
      expect(view.queryByTestId(`planned-eat-${row().id}`)).toBeNull();
    });
    it('failing to read it says so and leaves the day whole', async () => {
      mockPlanRead.mockResolvedValueOnce(failure as never);
      const view = render(element());
      expect(await view.findByText('No pudimos leer lo previsto de este día.')).toBeTruthy(); expect(view.queryByTestId('nutrition-with-planned')).toBeNull(); expect(view.getByText('Comidas')).toBeTruthy();
    });
  });
  it('«Copiar a…» of a moment and of the day: one request for the group and one «Deshacer» for all of it (#954)', async () => {
    mockHeldNotice = true;
    try {
      const day = (date: string) => { const data = nutritionFixture(date); if (data.nutrition.status === 'ok' && data.nutrition.data.dayState === 'recorded') {
        const [first] = data.nutrition.data.meals;
        data.nutrition.data.meals = [{ ...first, mealLabel: 'lunch' }, { ...first, id: '41100000-0000-4000-8000-0000000000c2', mealLabel: 'dinner' }]; } return data; };
      mockRead.mockImplementation(async options => { const date = options.path.split('/').pop()!; return ok(date, day(date)) as never; });
      mockRequest.mockImplementation(async options => ({ status: 'ok', meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' }, data: options.path.endsWith('/undo')
        ? { status: 'undone', operationId: '41100000-0000-4000-8000-0000000000d1', date: '2026-10-02', removedMealIds: [] }
        : { status: 'copied', operationId: '41100000-0000-4000-8000-0000000000d1', sourceDate: '2026-10-02', date: '2026-10-02', meals: (options.body as { meals: { id: string; updatedAt: string }[] }).meals.map(m => ({ id: m.id, updatedAt: m.updatedAt })) } }) as never);
      const view = render(element());
      fireEvent.press(await view.findByLabelText('Copiar Almuerzo a…'));
      expect(await view.findByLabelText('Copiar 1 comida a hoy')).toBeTruthy();
      const sheet = () => view.UNSAFE_getAllByType(Modal).find(m => m.props.presentationStyle === 'pageSheet' && m.props.visible === false);
      fireEvent.press(view.getByLabelText('Cerrar Copiar almuerzo')); fireEvent(sheet()!, 'dismiss');
      expect(view.queryByTestId('meal-copy-sheet')).toBeNull(); expect(mockRequest).not.toHaveBeenCalled();
      fireEvent.press(view.getByText('Copiar día a…'));
      fireEvent.press(await view.findByLabelText('Copiar 2 comidas a hoy'));
      await waitFor(() => expect(sheet()).toBeTruthy()); fireEvent(sheet()!, 'dismiss');
      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest.mock.calls[0][0]).toMatchObject({ path: '/api/mobile/v1/nutrition/days/2026-10-02/meal-copies' });
      expect(await view.findByText('2 comidas copiadas a hoy')).toBeTruthy();
      fireEvent.press(view.getByLabelText('Deshacer copia'));
      expect(await view.findByText('Copia deshecha')).toBeTruthy();
      expect(mockRequest.mock.calls[1][0]).toMatchObject({ path: '/api/mobile/v1/nutrition/meal-copies/41100000-0000-4000-8000-0000000000d1/undo' });
    } finally { mockHeldNotice = false; }
  });
  it('«Guardar como receta…»: one request with the chosen meals, a brief notice and the day untouched (N7, #1004)', async () => {
    mockHeldNotice = true;
    try {
      const day = (date: string) => { const data = nutritionFixture(date); if (data.nutrition.status === 'ok' && data.nutrition.data.dayState === 'recorded') {
        const [first] = data.nutrition.data.meals;
        data.nutrition.data.meals = [{ ...first, title: 'Primera', mealLabel: 'lunch' }, { ...first, title: 'Segunda', id: '41100000-0000-4000-8000-0000000000c2', mealLabel: 'dinner' }]; } return data; };
      mockRead.mockImplementation(async options => { const date = options.path.split('/').pop()!; return ok(date, day(date)) as never; });
      mockRequest.mockImplementation(async () => ({ status: 'ok', meta: { durationMs: 1, httpStatus: 201, outcome: 'ok' }, data: { status: 'confirmed', operation: 'create', id: '41100000-0000-4000-8000-0000000000e1', version: 'a'.repeat(64), updatedAt: '2026-10-02T12:00:00.000000Z' } }) as never);
      const fixture = nutritionFixture('2026-10-02').nutrition;
      if (fixture.status !== 'ok' || fixture.data.dayState !== 'recorded') throw new Error('fixture');
      const nutritionFirstId = fixture.data.meals[0].id;
      const view = render(element());
      fireEvent.press(await view.findByText('Guardar como receta…'));
      expect(await view.findByTestId('meal-recipe-sheet')).toBeTruthy();
      fireEvent.press(view.getByTestId(`meal-recipe-${nutritionFirstId}`)); fireEvent.press(view.getByTestId('meal-recipe-41100000-0000-4000-8000-0000000000c2'));
      fireEvent.changeText(view.getByLabelText('Nombre de la receta'), 'Mi día');
      fireEvent.press(view.getByTestId('meal-recipe-save'));
      await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
      expect(mockRequest.mock.calls[0][0]).toMatchObject({ method: 'POST', path: '/api/mobile/v1/nutrition/saved-meals/from-meals', body: { name: 'Mi día' } });
      const sheet = () => view.UNSAFE_getAllByType(Modal).find(m => m.props.presentationStyle === 'pageSheet' && m.props.visible === false);
      await waitFor(() => expect(sheet()).toBeTruthy()); fireEvent(sheet()!, 'dismiss');
      expect(await view.findByText('Receta guardada en tus comidas')).toBeTruthy();
      expect(view.queryByTestId('meal-recipe-sheet')).toBeNull();
      expect(view.getAllByText('Primera').length).toBeGreaterThan(0);
      expect(mockRequest).toHaveBeenCalledTimes(1);
    } finally { mockHeldNotice = false; }
  });
  it('«Buscar en el historial…»: finds a meal of another day and copies it with its own confirmation (N4, #1004)', async () => {
    jest.useFakeTimers();
    try {
      const fixture = nutritionFixture('2026-10-01').nutrition;
      if (fixture.status !== 'ok' || fixture.data.dayState !== 'recorded') throw new Error('fixture');
      const found = { ...fixture.data.meals[0], title: 'Ñoquis viejos' };
      mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
      mockRequest.mockImplementation(async () => ({ status: 'ok', meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' }, data: { days: [{ date: '2025-03-09', meals: [found] }], nextBefore: null } }) as never);
      const view = render(element());
      fireEvent.press(await view.findByText('Buscar en el historial…'));
      fireEvent.changeText(await view.findByLabelText('Buscar en tus registros'), 'ñoquis');
      await act(async () => { await jest.advanceTimersByTimeAsync(400); });
      fireEvent.press(await view.findByTestId(`history-result-${found.id}`));
      expect(mockRequest).toHaveBeenCalledTimes(1);
      fireEvent.press(view.getByTestId('history-search-copy'));
      const sheet = () => view.UNSAFE_getAllByType(Modal).find(m => m.props.presentationStyle === 'pageSheet' && m.props.visible === false);
      await waitFor(() => expect(sheet()).toBeTruthy()); await act(async () => { fireEvent(sheet()!, 'dismiss'); });
      expect(await view.findByTestId('meal-copy-sheet')).toBeTruthy();
      expect(view.getByLabelText('Copiar 1 comida a hoy')).toBeTruthy();
      // Searching and opening the copy wrote nothing.
      expect(mockRequest).toHaveBeenCalledTimes(1);
    } finally { jest.useRealTimers(); }
  });
  it('the calendar is just the month: no average and no report shortcut', async () => {
    mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
    const view = render(element()); await view.findByText('Hoy');
    expect(view.queryByText('Reporte')).toBeNull();
    fireEvent.press(view.getByLabelText('Elegir fecha')); await view.findByTestId('nutrition-month');
    expect(view.queryByText('Ver reporte')).toBeNull(); expect(view.queryByText('Promedio del mes')).toBeNull();
  });
  it('quick composition survives foreground refresh and registers against the displayed destination', async () => {
    mockToday = quickDate;
    mockRead.mockImplementation(async options => options.path.endsWith('quick-options')
      ? { status: 'ok', data: quickOptions(), meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } } as never
      : ok(options.path.split('/').pop()!, { ...nutritionFixture(options.path.split('/').pop()!), today: quickDate }) as never);
    mockRequest.mockImplementation(async options => {
      if (options.path.endsWith('meal-preview')) return { status: 'ok', data: quickPreview(options.body as QuickSelection), meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } } as never;
      expect((options.body as QuickSelection).date).toBe(quickDate);
      expect(await AsyncStorage.getItem('ownlevel.nutrition.quick.v1.owner')).not.toBeNull();
      return { status: 'ok', data: quickReceipt, meta: { durationMs: 1, httpStatus: 201, outcome: 'ok' } } as never;
    });
    const view = render(element()); await view.findByText('Agregar comida', { includeHiddenElements: true });
    fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); await act(async () => { fireEvent.press(view.getByText('Rápido')); });
    await act(async () => { fireEvent.press(view.getAllByLabelText('Revisar PASTA').at(-1)!); });
    fireEvent.changeText(view.getByLabelText('Cantidad de INGREDIENTE'), '150,25');
    await act(async () => { appStateListeners.forEach(f => f('background')); appStateListeners.forEach(f => f('active')); });
    expect(view.getByLabelText('Cantidad de INGREDIENTE').props.value).toBe('150,25');
    await view.findByTestId('quick-preview');
    await act(async () => { fireEvent.press(view.getByText(/Agregar al día ·/)); });
    await waitFor(() => expect(view.queryByTestId('quick-meal-editor')).toBeNull());
    expect(mockRequest.mock.calls.filter(([o]) => o.path.endsWith('meal-registrations'))).toHaveLength(1);
    expect(await AsyncStorage.getItem('ownlevel.nutrition.quick.v1.owner')).toBeNull();
  });
  it('Alimento uses the captured destination and rereads Nutrition after registration', async () => {
    mockRead.mockImplementation(async options => options.path.includes('/foods')
      ? { status: 'ok', data: { status: 'ok', foods: [personalFood] }, meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } } as never
      : ok(options.path.split('/').pop()!) as never);
    mockRequest.mockImplementation(async options => {
      const selection = options.body as QuickSelection;
      return { status: 'ok', data: options.path.endsWith('meal-preview') ? quickPreview(selection) : { ...quickReceipt, date: selection.date }, meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } } as never;
    });
    const view = render(element()); await view.findByText('Agregar comida', { includeHiddenElements: true });
    fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); await act(async () => { fireEvent.press(view.getByText('Alimento por cantidad')); });
    await act(async () => { fireEvent.press(view.getByLabelText('Usar CAFÉ')); });
    expect(view.getByLabelText('Destino: Hoy')).toBeTruthy();
    fireEvent.changeText(view.getByLabelText('Cantidad de CAFÉ'), '0,375');
    await act(async () => { appStateListeners.forEach(f => f('background')); appStateListeners.forEach(f => f('active')); });
    expect(view.getByLabelText('Cantidad de CAFÉ').props.value).toBe('0,375');
    await view.findByTestId('quick-preview');
    await act(async () => { fireEvent.press(view.getByText(/Agregar al día ·/)); });
    await waitFor(() => expect(view.queryByTestId('quick-meal-editor')).toBeNull());
    expect(mockRequest.mock.calls.filter(([o]) => o.path.endsWith('meal-registrations'))[0][0].body).toMatchObject({ date: mockToday, source: { kind: 'food' } });
    expect(await AsyncStorage.getItem('ownlevel.nutrition.quick.v1.owner')).toBeNull();
  });
  describe('#479 D1: one registration per decision, in each of the three methods', () => {
    const okMeta = { durationMs: 1, httpStatus: 200, outcome: 'ok' as const };
    const registrations = () => mockRequest.mock.calls.filter(([o]) => o.path.endsWith('meal-registrations'));
    const pinRequests = () => [...mockRequest.mock.calls, ...mockRead.mock.calls].filter(([o]) => o.path.includes('quick-pins'));
    const quickRequests = (path: string) => mockRead.mock.calls.filter(([o]) => o.path.endsWith(path));
    async function openAdd(view: ReturnType<typeof render>, method: string) {
      await view.findByText('Agregar comida', { includeHiddenElements: true });
      fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); await act(async () => { fireEvent.press(view.getByText(method)); });
    }
    function quickMocks() {
      mockToday = quickDate;
      mockRead.mockImplementation(async options => options.path.endsWith('quick-options')
        ? { status: 'ok', data: quickOptions(), meta: okMeta } as never
        : options.path.includes('/foods') ? { status: 'ok', data: { status: 'ok', foods: [personalFood] }, meta: okMeta } as never
        : (() => {
          // The re-read day carries the meal the registration created: that is what marks a row as added.
          const day = { ...nutritionFixture(options.path.split('/').pop()!), today: quickDate };
          if (day.nutrition.status === 'ok') day.nutrition.data.meals[0] = { ...day.nutrition.data.meals[0]!, id: quickReceipt.resourceId };
          return ok(options.path.split('/').pop()!, day) as never;
        })());
      mockRequest.mockImplementation(async options => options.path.endsWith('meal-preview')
        ? { status: 'ok', data: quickPreview(options.body as QuickSelection), meta: okMeta } as never
        : { status: 'ok', data: quickReceipt, meta: { ...okMeta, httpStatus: 201 } } as never);
    }
    it('A mano: a double tap on «Agregar al día» is one request', async () => {
      mockRead.mockImplementation(async () => ok(mockToday) as never);
      mockRequest.mockResolvedValue({ status: 'ok', data: { status: 'saved', mealId: '41100000-0000-4000-8000-000000000002', sourceDate: mockToday, destinationDate: mockToday, updatedAt: `${mockToday}T13:00:00Z` }, meta: { ...okMeta, httpStatus: 201 } } as never);
      const view = render(element()); await openAdd(view, 'A mano');
      fireEvent.changeText(view.getByLabelText('Calorías'), '250');
      await act(async () => { const save = view.getByText(/Agregar al día ·/); fireEvent.press(save); fireEvent.press(save); });
      expect(await view.findByTestId('nutrition-meal-notice')).toBeTruthy();
      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(pinRequests()).toHaveLength(0);
    });
    it('Alimento por cantidad: a double tap on «Agregar al día» is one registration', async () => {
      quickMocks();
      const view = render(element()); await openAdd(view, 'Alimento por cantidad');
      await act(async () => { fireEvent.press(view.getByLabelText('Usar CAFÉ')); });
      await view.findByTestId('quick-preview');
      await act(async () => { const save = view.getByText(/Agregar al día ·/); fireEvent.press(save); fireEvent.press(save); });
      await waitFor(() => expect(view.queryByTestId('quick-meal-editor')).toBeNull());
      expect(registrations()).toHaveLength(1); expect(pinRequests()).toHaveLength(0);
    });
    it('Rápido: a double tap on + from the library is one registration, with one options read and no pins request', async () => {
      quickMocks();
      const view = render(element()); await openAdd(view, 'Rápido');
      const add = await view.findByLabelText('Agregar PASTA');
      await act(async () => { fireEvent.press(add); fireEvent.press(add); });
      await waitFor(() => expect(view.getByLabelText('PASTA agregado')).toBeTruthy());
      expect(registrations()).toHaveLength(1);
      expect(mockRequest.mock.calls.filter(([o]) => o.path.endsWith('meal-preview'))).toHaveLength(1);
      expect(quickRequests('quick-options')).toHaveLength(1); expect(pinRequests()).toHaveLength(0);
    });
    it('Rápido: opening the library, searching and the pins controller never send a pins request on their own', async () => {
      quickMocks();
      const view = render(element()); await openAdd(view, 'Rápido');
      await view.findByLabelText('Agregar PASTA');
      fireEvent.changeText(view.getByLabelText('Buscar en tus comidas'), 'pas'); fireEvent.changeText(view.getByLabelText('Buscar en tus comidas'), '');
      await act(async () => { appStateListeners.forEach(f => f('background')); appStateListeners.forEach(f => f('active')); });
      expect(pinRequests()).toHaveLength(0);
      expect(quickRequests('quick-options').length).toBeLessThanOrEqual(2);
    });
    it('an unconfirmed pins change belongs to its account: another account on the device does not see it, and nothing is sent', async () => {
      quickMocks();
      await AsyncStorage.setItem(quickPinsStorageKey('owner'), JSON.stringify({ version: 1, intent: { savedMealIds: [quickId], expectedRevision: 0, idempotencyKey: 'pins-owner-old' }, base: { revision: 0, items: [] } }));
      const view = render(element()); await openAdd(view, 'Rápido');
      expect(await view.findByTestId('quick-pins-uncertain')).toBeTruthy();
      // Another account signs in on this device (a different API client, a different Rápido).
      mockUser = 'second-user'; mockClient = screenClient(); view.rerender(element());
      await openAdd(view, 'Rápido');
      await view.findByLabelText('Agregar PASTA');
      expect(view.queryByTestId('quick-pins-uncertain')).toBeNull();
      expect(pinRequests()).toHaveLength(0);
      // The first account's change is still there, under its own key, for when it returns.
      expect(JSON.parse((await AsyncStorage.getItem(quickPinsStorageKey('owner')))!).intent.idempotencyKey).toBe('pins-owner-old');
      expect(await AsyncStorage.getItem(quickPinsStorageKey('second-user'))).toBeNull();
    });
  });
  it('activity draft survives foreground and confirms only changed canonical values', async () => {
    let latest = nutritionFixture();
    mockRead.mockImplementation(async () => ok(mockToday, latest) as never);
    mockRequest.mockImplementation(async options => {
      const body = options.body as { operation: string; date: string; changes: { value: number | null }[] };
      expect(body.operation).toBe('metrics'); expect(body.changes).toHaveLength(1); expect(body.changes[0].value).toBe(3.5);
      latest = nutritionFixture(); if (latest.activity.status === 'ok') latest.activity.data.metrics[0].value = 3.5;
      return { status: 'ok', data: { status: 'saved', operation: body.operation, date: body.date }, meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } } as never;
    });
    const view = render(element()); await view.findByLabelText(/Agua: 0 L/); fireEvent.press(view.getByLabelText(/Agua: 0 L/));
    fireEvent.changeText(view.getByLabelText('Valor de Agua'), '3,5');
    await act(async () => { appStateListeners.forEach(f => f('active')); });
    expect(view.getByLabelText('Valor de Agua').props.value).toBe('3,5');
    await act(async () => { fireEvent.press(view.getByLabelText('Guardar Agua')); });
    await waitFor(() => expect(view.queryByTestId('nutrition-metric-sheet')).toBeNull(), { timeout: 4000 });
    expect(await view.findByText('3,5 L')).toBeTruthy(); expect(mockRequest).toHaveBeenCalledTimes(1);
  });
  it('a value row opens the editor focused on it; saving and restoring automatic are explicit', async () => {
    let latest = nutritionFixture();
    mockRead.mockImplementation(async () => ok(mockToday, latest) as never);
    mockRequest.mockImplementation(async options => {
      const body = options.body as { operation: string; date: string; changes: { target: { action: string; value?: number } } };
      expect(Object.keys(body.changes)).toEqual(['target']);
      latest = nutritionFixture(); if (latest.nutrition.status === 'ok' && latest.nutrition.data.dayState === 'recorded') {
        latest.nutrition.data.context.targetOverrideKcal = body.changes.target.action === 'clear' ? null : body.changes.target.value!;
        latest.nutrition.data.context.calorieTarget = latest.nutrition.data.context.targetOverrideKcal ?? 1800;
      }
      return { status: 'ok', data: { status: 'saved', operation: body.operation, date: body.date }, meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } } as never;
    });
    const view = render(element()); fireEvent.press(await view.findByText('Detalle'));
    fireEvent.press(await view.findByTestId('day-context-target')); expect(view.queryByTestId('nutrition-context-sheet')).toBeNull(); finishDetailDismissal(view);
    expect(view.getByTestId('nutrition-context-input').props.accessibilityLabel).toBe('Objetivo de este día, en kilocalorías');
    expect(view.getByText('Automático · según tu plan')).toBeTruthy(); expect(mockRequest).not.toHaveBeenCalled();
    fireEvent.changeText(view.getByTestId('nutrition-context-input'), '1.900'); await act(async () => { fireEvent.press(view.getByText('Guardar')); });
    await waitFor(() => expect(view.queryByTestId('nutrition-day-write-editor')).toBeNull());
    expect(mockRequest.mock.calls[0][0].body).toMatchObject({ operation: 'context', changes: { target: { action: 'set', value: 1900 } } });
    fireEvent.press(await view.findByText('Detalle')); expect(await view.findByLabelText('Objetivo, 1.900 kilocalorías, personalizado')).toBeTruthy();
    fireEvent.press(view.getByTestId('day-context-target')); finishDetailDismissal(view);
    expect(view.getByTestId('nutrition-context-input').props.value).toBe('1.900');
    fireEvent.press(view.getByText('Volver al automático')); expect(mockRequest).toHaveBeenCalledTimes(1);
    await act(async () => { fireEvent.press(view.getByText('Guardar')); });
    await waitFor(() => expect(view.queryByTestId('nutrition-day-write-editor')).toBeNull());
    expect(mockRequest.mock.calls[1][0].body).toMatchObject({ operation: 'context', changes: { target: { action: 'clear' } } });
  });
  it('opening the editor on a personal value never clears it or writes', async () => {
    const latest = nutritionFixture();
    if (latest.nutrition.status === 'ok' && latest.nutrition.data.dayState === 'recorded') {
      Object.assign(latest.nutrition.data.context, { targetOverrideKcal: 1900, calorieTarget: 1900, expenditureOverrideKcal: 2300, expenditureKcal: 2300, breakdown: null });
    }
    mockRead.mockImplementation(async () => ok(mockToday, latest) as never);
    const view = render(element()); fireEvent.press(await view.findByText('Detalle'));
    await act(async () => { fireEvent.press(await view.findByTestId('day-context-expenditure')); });
    await act(async () => { finishDetailDismissal(view); });
    expect(view.getByTestId('nutrition-context-input').props.value).toBe('2.300');
    expect(view.getByTestId('nutrition-context-save')).toBeDisabled();
    expect(mockRequest).not.toHaveBeenCalled();
  });
  it('undo from the notice deletes without opening the editor: running, then a brief confirmation', async () => {
    mockRead.mockImplementation(async () => ok(mockToday) as never);
    const saved = { status: 'ok', data: { status: 'saved', mealId: '41100000-0000-4000-8000-000000000002', sourceDate: mockToday, destinationDate: mockToday, updatedAt: `${mockToday}T13:00:00Z` }, meta: { durationMs: 1, httpStatus: 201, outcome: 'ok' } };
    let finishDelete!: (r: unknown) => void;
    mockRequest.mockResolvedValueOnce(saved as never).mockImplementationOnce(() => new Promise(resolve => { finishDelete = resolve as (r: unknown) => void; }));
    const view = render(element()); await view.findByText('Agregar comida', { includeHiddenElements: true });
    fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); fireEvent.press(view.getByText('A mano'));
    fireEvent.changeText(view.getByLabelText('Calorías'), '250');
    await act(async () => { fireEvent.press(view.getByText(/Agregar al día ·/)); });
    expect(await view.findByTestId('nutrition-meal-notice')).toBeTruthy();
    expect(view.queryByText('Comida guardada.')).toBeNull();
    await act(async () => { fireEvent.press(view.getByLabelText('Deshacer comida agregada')); });
    expect(view.getByText('Deshaciendo…')).toBeTruthy();
    expect(view.queryByTestId('manual-meal-editor')).toBeNull();
    await act(async () => { finishDelete({ ...saved, data: { ...saved.data, status: 'deleted' } }); });
    expect(await view.findByText('Deshecho')).toBeTruthy();
    expect(view.queryByTestId('manual-meal-editor')).toBeNull(); expect(view.queryByText('Comida eliminada.')).toBeNull();
    expect((mockRequest.mock.calls[1][0].body as { operation: string }).operation).toBe('delete');
  });
  describe('#1038: saving goes on without its sheet', () => {
    holdNotice();
    const saved = { status: 'ok', data: { status: 'saved', mealId: '41100000-0000-4000-8000-000000000002', sourceDate: '2026-10-02', destinationDate: '2026-10-02', updatedAt: '2026-10-02T13:00:00Z' }, meta: { durationMs: 1, httpStatus: 201, outcome: 'ok' } };
    /** Sends a meal whose answer waits, and returns it. */
    const send = async (view: ReturnType<typeof render>) => {
      let answer!: (r: unknown) => void;
      mockRequest.mockImplementationOnce(() => new Promise(resolve => { answer = resolve as (r: unknown) => void; }));
      await view.findByText('Agregar comida', { includeHiddenElements: true });
      fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); fireEvent.press(view.getByText('A mano'));
      fireEvent.changeText(view.getByLabelText('Título'), 'Milanesa'); fireEvent.changeText(view.getByLabelText('Calorías'), '640');
      await act(async () => { fireEvent.press(view.getByText(/Agregar al día ·/)); });
      return (r: unknown) => act(async () => { answer(r); });
    };
    beforeEach(() => { jest.spyOn(AsyncStorage, 'setItem').mockImplementation((key, value) => AsyncStorage.multiSet([[key, value]])); mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never); });

    it('closes at once, says it is saving, and turns into the confirmation with «Deshacer» only when it answers', async () => {
      const view = render(element()), answer = await send(view);
      expect(view.queryByTestId('manual-meal-editor')).toBeNull(); expect(view.getByLabelText('Guardando comida…. MILANESA · 640 kcal')).toBeTruthy();
      expect(view.queryByText('Comida registrada')).toBeNull(); expect(view.queryByLabelText('Deshacer comida agregada')).toBeNull();
      await answer(saved);
      expect(await view.findByText('Comida registrada')).toBeTruthy(); expect(view.getByLabelText('Deshacer comida agregada')).toBeTruthy(); expect(view.queryByText('Guardando comida…')).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(1);
    });
    it('meanwhile a metric can be saved too: two records in one capsule, and each keeps its own answer', async () => {
      const view = render(element()), answer = await send(view);
      fireEvent.press(await view.findByLabelText(/^Agua: 0 L/)); fireEvent.changeText(view.getByLabelText('Valor de Agua'), '3');
      let metric!: (r: unknown) => void; mockRequest.mockImplementationOnce(() => new Promise(resolve => { metric = resolve as (r: unknown) => void; }));
      await act(async () => { fireEvent.press(view.getByLabelText('Guardar Agua')); });
      expect(view.getByText('Guardando 2 registros…')).toBeTruthy(); expect(mockRequest).toHaveBeenCalledTimes(2);
      // The last one answers first.
      await act(async () => { metric({ status: 'ok', data: { status: 'saved', operation: 'metrics', date: mockToday }, meta: saved.meta }); });
      expect(await view.findByText('Guardando comida…')).toBeTruthy(); expect(view.getByRole('button', { name: 'Ver 1 registro más' })).toBeTruthy();
      await answer(saved); expect(await view.findByText('Comida registrada')).toBeTruthy();
    });
    it('a refused metric names itself and never holds a meal back', async () => {
      const view = render(element());
      fireEvent.press(await view.findByLabelText(/^Agua: 0 L/)); fireEvent.changeText(view.getByLabelText('Valor de Agua'), '3');
      mockRequest.mockResolvedValueOnce({ status: 'conflict', code: 'METRICS_CHANGED', message: 'Cambió.', meta: { durationMs: 1, httpStatus: 409, outcome: 'conflict' } });
      await act(async () => { fireEvent.press(view.getByLabelText('Guardar Agua')); });
      expect(await view.findByText('Cambió en otro lado. No se guardó')).toBeTruthy(); expect(view.getByText('Agua: 3 L')).toBeTruthy();
      const answer = await send(view); await answer(saved);
      expect(view.getByText('Cambió en otro lado. No se guardó')).toBeTruthy(); expect(view.getByRole('button', { name: 'Ver 1 registro más' })).toBeTruthy();
    });
    it('another day on screen: it still says when it is saved, naming the day, and «Deshacer» waits there', async () => {
      const view = render(element()), answer = await send(view);
      fireEvent.press(view.getByTestId('nutrition-week-2026-10-01')); await view.findByText('Comida 2026-10-01');
      expect(view.getByText('Guardando comida…')).toBeTruthy(); await answer(saved);
      expect(await view.findByText(/^Comida registrada · /)).toBeTruthy(); expect(view.queryByLabelText('Deshacer comida agregada')).toBeNull();
      fireEvent.press(view.getByTestId('nutrition-week-2026-10-02')); expect(await view.findByLabelText('Deshacer comida agregada')).toBeTruthy();
    });
    it('a refusal never disappears: «Revisar» brings the sheet back with what was typed, and sends nothing', async () => {
      const view = render(element()), answer = await send(view);
      await answer({ status: 'validation', code: 'INVALID', message: 'Revisá los datos.', meta: { ...saved.meta, outcome: 'validation' } });
      expect(await view.findByText('No se guardó')).toBeTruthy(); expect(view.queryByTestId('manual-meal-editor')).toBeNull();
      await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Revisar lo que no se guardó' })); });
      expect(view.getByLabelText('Título').props.value).toBe('Milanesa'); expect(view.getByLabelText('Calorías').props.value).toBe('640'); expect(mockRequest).toHaveBeenCalledTimes(1);
    });
    it('another account never sees it, nor its late answer', async () => {
      const view = render(element()), answer = await send(view);
      mockUser = 'other'; mockClient = screenClient(); view.rerender(element());
      await waitFor(() => expect(view.queryByText('Guardando comida…')).toBeNull()); await answer(saved);
      expect(view.queryByText(/registrada/)).toBeNull();
    });
    it('closed mid-way, the app comes back saying it does not know, and checks only when asked', async () => {
      const first = render(element()); await send(first); first.unmount();
      const view = render(element()); expect(await view.findByText('Comprobar intento guardado')).toBeTruthy(); expect(view.queryByText('Guardando comida…')).toBeNull(); expect(mockRequest).toHaveBeenCalledTimes(1);
    });
  });
  it('swiping the meal notice only hides it (#472): the meal stays, no delete is sent and the undo is gone', async () => {
    mockRead.mockImplementation(async () => ok(mockToday) as never);
    const saved = { status: 'ok', data: { status: 'saved', mealId: '41100000-0000-4000-8000-000000000002', sourceDate: mockToday, destinationDate: mockToday, updatedAt: `${mockToday}T13:00:00Z` }, meta: { durationMs: 1, httpStatus: 201, outcome: 'ok' } };
    mockRequest.mockResolvedValueOnce(saved as never);
    const view = render(element()); await view.findByText('Agregar comida', { includeHiddenElements: true });
    fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); fireEvent.press(view.getByText('A mano'));
    fireEvent.changeText(view.getByLabelText('Calorías'), '250');
    await act(async () => { fireEvent.press(view.getByText(/Agregar al día ·/)); });
    expect(await view.findByTestId('nutrition-meal-notice')).toBeTruthy();
    expect(view.queryByRole('button', { name: 'Cerrar aviso de comida' })).toBeNull();
    act(() => fireGestureHandler(getByGestureTestId('transient-notice-dismiss'), [{ state: State.BEGAN, translationX: 0, translationY: 0 }, { state: State.ACTIVE, translationX: 0, translationY: 80 }, { state: State.END, translationX: 0, translationY: 80 }]));
    expect(view.queryByTestId('nutrition-meal-notice')).toBeNull(); expect(view.queryByLabelText('Deshacer comida agregada')).toBeNull();
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });
  it('the edit form has no delete button: deleting lives in the detail trash', async () => {
    mockRead.mockImplementation(async () => ok(mockToday) as never);
    const alert = jest.spyOn(Alert, 'alert');
    const view = render(element()); await view.findByText('Comida 2026-10-02');
    fireEvent.press(view.getByText('Comida 2026-10-02'));
    fireEvent.press(await view.findByText('Editar')); finishMealDismissal(view);
    expect(await view.findByTestId('manual-meal-editor')).toBeTruthy();
    expect(view.queryByText('Eliminar comida')).toBeNull();
    alert.mockRestore();
  });
  it('the detail trash still deletes the meal after one confirmation', async () => {
    mockRead.mockImplementation(async () => ok(mockToday) as never);
    const alert = jest.spyOn(Alert, 'alert');
    const view = render(element()); await view.findByText('Comida 2026-10-02');
    mockRequest.mockResolvedValueOnce({ status: 'ok', data: { status: 'deleted', mealId: '41100000-0000-4000-8000-000000000001', sourceDate: mockToday, destinationDate: mockToday, updatedAt: `${mockToday}T13:00:00Z` }, meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } } as never);
    fireEvent.press(view.getByText('Comida 2026-10-02'));
    fireEvent.press(within(await view.findByTestId('meal-detail-sheet')).getByLabelText('Eliminar comida'));
    expect(alert).toHaveBeenCalledWith('¿Eliminar esta comida?', expect.any(String), expect.any(Array));
    const confirm = (alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[]).find(b => b.text === 'Eliminar')!;
    act(() => confirm.onPress!());
    await act(async () => { finishMealDismissal(view); });
    await waitFor(() => expect((mockRequest.mock.calls[0][0].body as { operation: string }).operation).toBe('delete'));
    alert.mockRestore();
  });
  it('keeps a form draft through refresh and fences the pre-write response after confirmed create', async () => {
    let latest = nutritionFixture();
    mockRead.mockImplementation(async () => ({ status: 'ok', data: latest, meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } }) as never);
    const view = render(element()); await view.findByText('Agregar comida', { includeHiddenElements: true });
    fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); fireEvent.press(view.getByText('A mano'));
    fireEvent.changeText(view.getByLabelText('Título'), 'My draft');
    fireEvent.changeText(view.getByLabelText('Calorías'), '350');
    let finishOld!: (r: unknown) => void;
    mockRead.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve as (r: unknown) => void; }));
    await act(async () => { view.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
    expect(view.getByLabelText('Título').props.value).toBe('My draft');
    mockRequest.mockImplementation(async options => {
      const body = options.body as { idempotencyKey: string };
      expect(await AsyncStorage.getItem('ownlevel.nutrition.meal.v1.owner')).toContain(body.idempotencyKey);
      latest = nutritionFixture();
      if (latest.nutrition.status === 'ok' && latest.nutrition.data.dayState === 'recorded') {
        latest.nutrition.data.meals[0].title = 'MY DRAFT'; latest.nutrition.data.meals[0].calories = 350;
        latest.nutrition.data.summary.calories.knownTotal = 350;
      }
      return { status: 'ok', data: { status: 'saved', mealId: '41100000-0000-4000-8000-000000000002', sourceDate: mockToday, destinationDate: mockToday, updatedAt: `${mockToday}T13:00:00Z` }, meta: { durationMs: 1, httpStatus: 201, outcome: 'ok' } } as never;
    });
    await act(async () => { fireEvent.press(view.getByText(/Agregar al día ·/)); });
    await view.findByText('MY DRAFT');
    await act(async () => { finishOld(ok(mockToday)); });
    expect(view.getByText('MY DRAFT')).toBeTruthy(); expect(view.queryByText('Comida 2026-10-02')).toBeNull();
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });
  it('uncertain save may return to the day and is only replayed by explicit recovery', async () => {
    mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
    mockRequest.mockResolvedValueOnce(failure as never).mockResolvedValueOnce({ status: 'ok',
      data: { status: 'saved', mealId: '41100000-0000-4000-8000-000000000002', sourceDate: mockToday, destinationDate: mockToday, updatedAt: `${mockToday}T13:00:00Z` },
      meta: { durationMs: 1, httpStatus: 201, outcome: 'ok' } } as never);
    const view = render(element()); await view.findByText('Agregar comida', { includeHiddenElements: true }); fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); fireEvent.press(view.getByText('A mano'));
    fireEvent.changeText(view.getByLabelText('Calorías'), '250'); fireEvent.press(view.getByText(/Agregar al día ·/));
    // #1038: the sheet left with the write; the capsule keeps saying it is not known, and never checks by itself.
    await view.findByText('No sabemos si se guardó'); expect(view.queryByTestId('manual-meal-editor')).toBeNull();
    await act(async () => { appStateListeners.forEach(f => f('background')); appStateListeners.forEach(f => f('active')); });
    expect(mockRequest).toHaveBeenCalledTimes(1);
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Comprobar si se guardó' })); }); expect(await view.findByTestId('nutrition-meal-notice')).toBeTruthy(); expect(view.queryByText('Comida guardada.')).toBeNull();
    expect(mockRequest).toHaveBeenCalledTimes(2);
    expect(mockRequest.mock.calls[1][0].body).toEqual(mockRequest.mock.calls[0][0].body);
  });
  it('keeps the last meal clear of the measured Today control, without changing native insets (#348)', async () => {
    mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
    const view = render(element()); await view.findByText('Comida 2026-10-02');
    const scroll = () => view.getByTestId('nutrition-day-screen').findByType(ScrollView);
    const padding = () => { const style = StyleSheet.flatten(scroll().props.contentContainerStyle); return style.paddingBottom ?? style.padding; };
    const normalPadding = padding();
    fireEvent.press(view.getByTestId('nutrition-week-2026-10-01')); await view.findByText('Comida 2026-10-01');
    const controlHeight = StyleSheet.flatten(within(view.getByTestId('nutrition-today-dock')).UNSAFE_getByType(GlassSurface).props.style).minHeight;
    expect(padding()).toBe(normalPadding + controlHeight + spacing.sm);
    // Measured height, rather than assuming the minimum touch target (Dynamic Type can make it taller).
    fireEvent(view.getByTestId('nutrition-today-dock'), 'layout', { nativeEvent: { layout: { height: 72 } } });
    expect(padding()).toBe(normalPadding + 72 + spacing.sm);
    expect(scroll().props.contentInsetAdjustmentBehavior).toBe('automatic');
    expect(scroll().props.contentInset).toBeUndefined();
    const backing = view.getByTestId('nutrition-today-backing', { includeHiddenElements: true });
    expect(backing.props).toMatchObject({ pointerEvents: 'none', accessibilityElementsHidden: true });
    expect(StyleSheet.flatten(backing.props.style).backgroundColor).toBeTruthy();
    fireEvent.press(view.getByTestId('nutrition-today-pill')); await view.findByText('Comida 2026-10-02');
    expect(padding()).toBe(normalPadding);
    expect(view.queryByTestId('nutrition-today-dock')).toBeNull();
  });
  it('leaves the area under the tab bar to the native Liquid Glass bar, as every other tab (#348)', async () => {
    mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
    // Inside a tab the bottom inset counts the floating bar (34 + 49).
    const view = render(element(83)); await view.findByText('Comida 2026-10-02');
    expect(view.queryByTestId('scroll-bottom-backdrop', { includeHiddenElements: true })).toBeNull();
  });
  it('loads today, distinguishes target/balance and navigates to date and back', async () => {
    mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
    const view = render(element());
    await view.findByText('Comida 2026-10-02');
    fireEvent.press(view.getByText('Detalle')); expect(view.getByText('Comiste')).toBeTruthy();
    expect(view.getByText('Balance del día')).toBeTruthy();
    expect(view.queryByText('Editar actividad')).toBeNull(); fireEvent.press(view.getByLabelText('Cerrar Detalle del día')); finishDetailDismissal(view);
    fireEvent.press(view.getByTestId('nutrition-week-2026-10-01'));
    await view.findByText('Comida 2026-10-01');
    expect(view.queryByText('Comida 2026-10-02')).toBeNull();
    fireEvent.press(view.getByTestId('nutrition-today-pill'));
    await view.findByText('Comida 2026-10-02');
    // A far date: the month title opens the month/year picker, then the day.
    fireEvent.press(view.getByLabelText('Elegir fecha')); fireEvent.press(await view.findByTestId('nutrition-month-title'));
    fireEvent(view.UNSAFE_getByProps({ label: 'Mes' }), 'selectionChange', 9); fireEvent.press(view.getByTestId('nutrition-month-title'));
    await act(async () => { fireEvent.press(await view.findByTestId('nutrition-month-2026-09-20')); });
    await act(async () => { finishMonthDismissal(view); });
    await view.findByText('Comida 2026-09-20');
    const tiny = nutritionFixture('2026-09-20');
    if (tiny.activity.status === 'ok') tiny.activity.data.metrics[0].value = 0.0001;
    mockRead.mockResolvedValueOnce(ok('2026-09-20', tiny) as never);
    await act(async () => { view.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
    expect(view.getByText('0,0001 L')).toBeTruthy();
  });
  it('loads correctly when effects are replayed in Strict Mode', async () => {
    mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
    const view = render(<StrictMode>{element()}</StrictMode>);
    await view.findByText('Comida 2026-10-02');
  });
  describe('from one day to another the screen stays (#1047)', () => {
    const day = (date: string, calories: number) => { const data = nutritionFixture(date); if (data.nutrition.status === 'ok' && data.nutrition.data.dayState === 'recorded') data.nutrition.data.summary.calories = { knownTotal: calories, missingCount: 0 }; return data; };
    const waiting = () => { const pending: { date: string; resolve: (r: unknown) => void }[] = [];
      mockBackgroundRead.mockImplementation(() => new Promise(() => {}) as never);
      mockRead.mockImplementation(options => { const date = options.path.split('/').pop()!; return date === '2026-10-02' ? Promise.resolve(ok(date, day(date, 1111)) as never) : new Promise(resolve => pending.push({ date, resolve: resolve as never })); });
      return pending; };
    const open = async () => { const view = render(element()); await waitFor(() => expect(view.getByTestId('nutrition-calorie-value')).toBeTruthy()); return view; };
    it('while the next day is read nothing of the previous one can be read as its own, then it takes the place in the same screen', async () => {
      const pending = waiting(), view = await open();
      const strip = view.getByTestId('nutrition-week-selection', { includeHiddenElements: true });
      const before = StyleSheet.flatten(strip.props.style).left;
      fireEvent.press(view.getByTestId('nutrition-week-2026-10-01'));
      await waitFor(() => expect(pending.some(p => p.date === '2026-10-01')).toBe(true));
      expect(view.queryByTestId('nutrition-day-skeleton')).toBeNull();
      expect(view.getByTestId('nutrition-summary').props.accessibilityLabel).toBe('Cargando el día elegido');
      expect(view.queryByLabelText(/1\.111 kcal/)).toBeNull();
      expect(view.queryAllByTestId(/^nutrition-meal-/)).toHaveLength(0);
      expect(view.queryByTestId('protein-day-open')).toBeNull();
      expect(StyleSheet.flatten(view.getByTestId('nutrition-week-selection', { includeHiddenElements: true }).props.style).left).not.toBe(before);
      await act(async () => { pending.filter(p => p.date === '2026-10-01').forEach(p => p.resolve(ok(p.date, day(p.date, 2222)))); });
      await waitFor(() => expect(view.getByTestId('nutrition-summary').props.accessibilityLabel).toMatch(/^Llevás\. Calorías: 2\.222 kcal/));
      expect(view.queryAllByTestId('pending-value')).toHaveLength(0);
    });
    it.each([['a failure', failure], ['a denial', { status: 'unauthorized', meta: { durationMs: 1, httpStatus: 401, outcome: 'unauthorized' } }]])('%s of the next day lets go of the previous one', async (_name, result) => {
      const pending = waiting(), view = await open();
      fireEvent.press(view.getByTestId('nutrition-week-2026-10-01'));
      await waitFor(() => expect(pending.some(p => p.date === '2026-10-01')).toBe(true));
      await act(async () => { pending.filter(p => p.date === '2026-10-01').forEach(p => p.resolve(result)); });
      await waitFor(() => expect(view.getByText('No pudimos cargar este día')).toBeTruthy());
      expect(view.queryByTestId('nutrition-summary')).toBeNull();
    });
    it('quick taps end on the last day, whatever order the answers come in', async () => {
      const pending = waiting(), view = await open();
      for (const date of ['2026-10-01', '2026-09-30', '2026-09-29']) { fireEvent.press(view.getByTestId(`nutrition-week-${date}`)); await act(async () => {}); }
      await waitFor(() => expect(pending.some(p => p.date === '2026-09-29')).toBe(true));
      await act(async () => { pending.filter(p => p.date === '2026-09-29').forEach(p => p.resolve(ok(p.date, day(p.date, 2929)))); });
      await act(async () => { pending.filter(p => p.date !== '2026-09-29').forEach(p => p.resolve(ok(p.date, day(p.date, 1001)))); });
      await waitFor(() => expect(view.getByTestId('nutrition-summary').props.accessibilityLabel).toMatch(/2\.929 kcal/));
    });
  });
  it('aborts the old date and ignores a late response after fast changes', async () => {
    const pending: { signal?: AbortSignal; resolve: (r: unknown) => void; date: string }[] = [];
    mockRead.mockImplementation(options => new Promise(resolve => pending.push({ signal: options.signal,
      date: options.path.split('/').pop()!, resolve: resolve as (r: unknown) => void })));
    const view = render(element());
    expect(view.getByTestId('nutrition-day-skeleton')).toBeTruthy();
    fireEvent.press(view.getByTestId('nutrition-week-2026-10-01'));
    fireEvent.press(view.getByTestId('nutrition-week-2026-09-30'));
    await act(async () => {});
    expect(pending[0].signal?.aborted).toBe(true);
    expect(pending[1].signal?.aborted).toBe(true);
    await act(async () => { pending[2].resolve(ok(pending[2].date)); });
    await act(async () => { pending[0].resolve(ok(pending[0].date)); pending[1].resolve(ok(pending[1].date)); });
    expect(view.getByText('Comida 2026-09-30')).toBeTruthy();
    expect(view.queryByText('Comida 2026-10-02')).toBeNull();
  });
  it('shows the server automatic moment in list and detail, alongside the approximate time (#308)', async () => {
    const day = nutritionFixture('2026-10-02'), data = day.nutrition.status === 'ok' && day.nutrition.data.dayState === 'recorded' ? day.nutrition.data : undefined;
    const registered = { ...data!.meals[0], timeKnown: false, timeSource: 'registration' as const, automaticMealLabel: 'breakfast' as const, sourceType: 'chatgpt' as const };
    mockRead.mockResolvedValue(ok('2026-10-02', { ...day, nutrition: { status: 'ok', data: { ...data!, meals: [registered] } } }) as never);
    const view = render(element()); await view.findByText('Comida 2026-10-02');
    expect(view.getByText(/^09:00 · P /)).toBeTruthy();
    expect(view.getByText('Desayuno')).toBeTruthy();
    expect(view.queryByText(/^Sin hora/)).toBeNull();
    fireEvent.press(view.getByText('Comida 2026-10-02'));
    expect(await view.findByText('Desayuno · 09:00')).toBeTruthy();
  });
  it('keeps older servers compatible without inferring a moment on the phone (#308)', async () => {
    const day = nutritionFixture('2026-10-02'), data = day.nutrition.status === 'ok' && day.nutrition.data.dayState === 'recorded' ? day.nutrition.data : undefined;
    const registered = { ...data!.meals[0], timeKnown: false, timeSource: 'registration' as const, sourceType: 'chatgpt' as const };
    mockRead.mockResolvedValue(ok('2026-10-02', { ...day, nutrition: { status: 'ok', data: { ...data!, meals: [registered] } } }) as never);
    const view = render(element()); await view.findByText('Comida 2026-10-02');
    expect(view.queryByText(/automática|sugerido/)).toBeNull();
    expect(view.getByText(/^09:00 · P /)).toBeTruthy();
  });
  it('keeps confirmed automatic timing visible in the editor without promoting it on a title-only save (#308)', async () => {
    const day = nutritionFixture('2026-10-02');
    if (day.nutrition.status !== 'ok' || day.nutrition.data.dayState !== 'recorded') throw new Error('fixture');
    const data = day.nutrition.data;
    const registered = { ...data.meals[0], mealLabel: null, timeKnown: false, timeSource: 'registration' as const,
      automaticMealLabel: 'breakfast' as const, sourceType: 'chatgpt' as const };
    mockRead.mockResolvedValue(ok('2026-10-02', { ...day, nutrition: { status: 'ok', data: { ...data, meals: [registered] } } }) as never);
    const view = render(element());
    await view.findByText('Comida 2026-10-02');
    fireEvent.press(view.getByText('Comida 2026-10-02'));
    fireEvent.press(await view.findByText('Editar')); finishMealDismissal(view);
    await view.findByTestId('manual-meal-editor');
    expect(view.getByLabelText('Cambiar hora 09:00')).toBeTruthy();
    expect(within(view.getByTestId('manual-meal-editor')).getAllByText('Desayuno')).toHaveLength(2);
    fireEvent.changeText(view.getByLabelText('Título'), 'Otro título');
    mockRequest.mockImplementation(async options => {
      expect((options.body as { fields: object }).fields).toMatchObject({ mealLabel: null });
      expect((options.body as { fields: object }).fields).not.toHaveProperty('consumedAt');
      return { status: 'unavailable', reason: 'network', meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' } } as never;
    });
    fireEvent.press(view.getByText('Guardar cambios'));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
  });
  it('edits a meal whose time comes from the database with microseconds (saved-meal loads)', async () => {
    const day = nutritionFixture('2026-10-02');
    if (day.nutrition.status !== 'ok' || day.nutrition.data.dayState !== 'recorded') throw new Error('fixture');
    const data = day.nutrition.data;
    // Postgres timestamptz as PostgREST returns it: six fractional digits.
    const meal = { ...data.meals[0], mealLabel: 'dinner' as const, timeKnown: true, timeSource: 'registration' as const, sourceType: 'manual' as const,
      consumedAt: '2026-10-02T23:09:12.345678+00:00' };
    mockRead.mockResolvedValue(ok('2026-10-02', { ...day, nutrition: { status: 'ok', data: { ...data, meals: [meal] } } }) as never);
    const view = render(element());
    await view.findByText('Comida 2026-10-02');
    fireEvent.press(view.getByText('Comida 2026-10-02'));
    fireEvent.press(await view.findByText('Editar')); finishMealDismissal(view);
    await view.findByTestId('manual-meal-editor');
    const save = () => view.getByRole('button', { name: 'Guardar cambios' });
    expect(save()).toBeDisabled();
    fireEvent.changeText(view.getByLabelText('Título'), 'Otro título');
    expect(save()).toBeEnabled();
    mockRequest.mockImplementation(async options => {
      expect((options.body as { fields: object }).fields).toMatchObject({ mealLabel: 'dinner', consumedAt: '2026-10-02T23:09:12.345Z' });
      return { status: 'unavailable', reason: 'network', meta: { durationMs: 1, httpStatus: null, outcome: 'unavailable' } } as never;
    });
    fireEvent.press(save());
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
  });
  it('lists each moment by time, with the time in its own column and a quiet line for the share of the target (L3)', async () => {
    const original = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    Dimensions.set({ window: { ...original.window, fontScale: 1 }, screen: original.screen });
    try {
      const day = nutritionFixture('2026-10-02');
      if (day.nutrition.status !== 'ok' || day.nutrition.data.dayState !== 'recorded') throw new Error('fixture');
      const data = day.nutrition.data, base = data.meals[0];
      const at = (hhmm: string) => `2026-10-02T${String(Number(hhmm.slice(0, 2)) + 3).padStart(2, '0')}:${hhmm.slice(3)}:00Z`;
      const meals = [
        { ...base, id: `${base.id.slice(0, -1)}1`, title: 'TERCERA', calories: 900, consumedAt: at('13:01'), mealLabel: 'lunch' as const },
        { ...base, id: `${base.id.slice(0, -1)}2`, title: 'SEGUNDA', calories: 450, consumedAt: at('12:56'), mealLabel: 'lunch' as const },
        { ...base, id: `${base.id.slice(0, -1)}3`, title: 'PRIMERA', calories: null, consumedAt: at('11:11'), mealLabel: 'lunch' as const },
      ];
      mockRead.mockResolvedValue(ok('2026-10-02', { ...day, nutrition: { status: 'ok', data: { ...data, meals } } }) as never);
      const view = render(element()); await view.findByText('TERCERA');
      const order = view.getAllByText(/^(PRIMERA|SEGUNDA|TERCERA)$/).map(node => node.props.children);
      expect(order).toEqual(['PRIMERA', 'SEGUNDA', 'TERCERA']);
      expect(view.getAllByTestId('nutrition-meal-time').map(node => node.props.children)).toEqual(['11:11', '12:56', '13:01']);
      // The time is not repeated in the detail line, and no row repeats «kcal» (the section total carries the unit).
      expect(view.queryByText(/^\d{2}:\d{2} · P /)).toBeNull();
      expect(view.getByText('450')).toBeTruthy(); expect(view.getByText('—')).toBeTruthy();
      // 450 of 1800 kcal is a quarter; 900 is half; a meal without calories draws no line.
      const widths = view.getAllByTestId('nutrition-meal-share').map(node => `${node.props.children.props.fraction * 100}%`);
      expect(widths).toEqual(['25%', '50%']);
      expect(view.getByLabelText(/^SEGUNDA, 450 kcal\. 12:56/)).toBeTruthy();
    } finally { Dimensions.set(original); }
  });
  it('keeps a meal without a time as Sin hora (#308)', async () => {
    const day = nutritionFixture('2026-10-02'), data = day.nutrition.status === 'ok' && day.nutrition.data.dayState === 'recorded' ? day.nutrition.data : undefined;
    const unknown = { ...data!.meals[0], timeKnown: false, timeSource: 'unknown' as const, sourceType: 'chatgpt' as const };
    mockRead.mockResolvedValue(ok('2026-10-02', { ...day, nutrition: { status: 'ok', data: { ...data!, meals: [unknown] } } }) as never);
    const view = render(element()); await view.findByText('Comida 2026-10-02');
    expect(view.getByText(/^Sin hora · P /)).toBeTruthy();
  });
  it('refreshes the selected date and keeps its last reading explicitly stale', async () => {
    mockRead.mockResolvedValueOnce(ok('2026-10-02') as never).mockResolvedValueOnce(failure as never);
    const view = render(element()); await view.findByText('Comida 2026-10-02');
    await act(async () => { view.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
    expect(view.getByText('Comida 2026-10-02')).toBeTruthy();
    expect(view.getByText('No pudimos actualizar. Mostramos la última lectura de esta fecha.')).toBeTruthy();
    expect(mockRead.mock.calls.every(([options]) => options.path.endsWith('2026-10-02'))).toBe(true);
  });
  describe('#466: no reading line on a normal day', () => {
    const line = /Lectura de|lectura de las|Datos confirmados|Actualizando ·/;
    it('a normal day carries none, not even while it revalidates or right after', async () => {
      let release!: (result: never) => void;
      mockRead.mockResolvedValueOnce(ok('2026-10-02') as never).mockImplementationOnce((() => new Promise(resolve => { release = resolve as never; })) as never);
      const view = render(element()); await view.findByText('Comida 2026-10-02');
      expect(view.queryByText(line)).toBeNull();
      act(() => { view.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
      expect(view.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(true);
      expect(view.queryByText(line)).toBeNull(); expect(view.getByText('Comida 2026-10-02')).toBeTruthy();
      await act(async () => { release(ok('2026-10-02') as never); });
      expect(view.queryByText(line)).toBeNull(); expect(view.queryByTestId('nutrition-stale-reading')).toBeNull();
    });
    it('says only that the refresh failed, never a reading time, and drops the notice with the next good reading', async () => {
      mockRead.mockResolvedValueOnce(ok('2026-10-02') as never).mockResolvedValueOnce(failure as never).mockResolvedValueOnce(ok('2026-10-02') as never);
      const view = render(element()); await view.findByText('Comida 2026-10-02');
      await act(async () => { view.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
      expect(view.getByText('No pudimos actualizar. Mostramos la última lectura de esta fecha.')).toBeTruthy();
      expect(view.queryByTestId('nutrition-stale-reading')).toBeNull(); expect(view.queryByText(line)).toBeNull();
      expect(view.getByText('Reintentar')).toBeTruthy(); expect(view.getByText('Comida 2026-10-02')).toBeTruthy();
      await act(async () => { view.UNSAFE_getByType(RefreshControl).props.onRefresh(); });
      expect(view.queryByTestId('nutrition-stale-reading')).toBeNull(); expect(view.queryByText(/No pudimos actualizar/)).toBeNull();
    });
    it('with nothing confirmed to show it says the day is unavailable, without an age', async () => {
      mockRead.mockResolvedValue(failure as never);
      const view = render(element()); await view.findByText('No pudimos cargar este día');
      expect(view.queryByText(line)).toBeNull(); expect(view.queryByTestId('nutrition-stale-reading')).toBeNull();
    });
  });
  it('#467: the Alimento list reads with a regular name, quiet macros and strong calories, with no + disc', async () => {
    mockRead.mockImplementation(async options => options.path.includes('/foods')
      ? { status: 'ok', data: { status: 'ok', foods: [personalFood] }, meta: { durationMs: 1, httpStatus: 200, outcome: 'ok' } } as never
      : ok(options.path.split('/').pop()!) as never);
    const view = render(element()); await view.findByText('Agregar comida', { includeHiddenElements: true });
    fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); await act(async () => { fireEvent.press(view.getByText('Alimento por cantidad')); });
    const flat = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
    const row = within(view.getByLabelText('Usar CAFÉ'));
    expect(flat(row.getByText('CAFÉ'))).toMatchObject({ fontSize: 17, fontWeight: '400' });
    expect(flat(row.getByText(/^[\d,.]+ .* · P .* · C .* · G /))).toMatchObject({ fontSize: 13, fontWeight: '400' });
    // #1016: the calories are the one figure that stands out in the row.
    expect(flat(row.getByText(/^[\d,.]+ kcal$/))).toMatchObject({ fontSize: 15, fontWeight: '600' });
    expect(view.queryByTestId('quick-add-disc')).toBeNull();
  });
  it('refreshes on foreground and follows Cordoba midnight when viewing today', async () => {
    mockRead.mockImplementation(async options => {
      const date = options.path.split('/').pop()!;
      return ok(date, { ...nutritionFixture(date), today: date }) as never;
    });
    const view = render(element()); await view.findByText('Comida 2026-10-02');
    act(() => { appStateListeners.slice().forEach(listener => listener('background')); });
    await act(async () => { appStateListeners.slice().forEach(listener => listener('active')); });
    expect(mockRead.mock.calls.length).toBeGreaterThanOrEqual(2);
    mockToday = '2026-10-03';
    await act(async () => { appStateListeners.slice().forEach(listener => listener('background')); appStateListeners.slice().forEach(listener => listener('active')); });
    await view.findByText('Comida 2026-10-03');
  });
  it('isolates previous private data when the authenticated user changes', async () => {
    mockRead.mockResolvedValueOnce(ok('2026-10-02') as never).mockResolvedValue(failure as never);
    const view = render(element()); await view.findByText('Comida 2026-10-02');
    // A different account always gets a different API client (MobileApiProvider): nothing retained crosses over.
    mockUser = 'second-user'; mockClient = screenClient(); view.rerender(element());
    await view.findByText('No pudimos cargar este día');
    expect(view.queryByText('Comida 2026-10-02')).toBeNull();
  });
  it('distinguishes missing day, no meals, partial sections and total failure', async () => {
    const missing = nutritionFixture();
    missing.nutrition = { status: 'ok', data: { dayState: 'missing', summary: null, context: null, meals: [] } };
    const empty = nutritionFixture('2026-10-01');
    if (empty.nutrition.status === 'ok' && empty.nutrition.data.dayState === 'recorded') {
      empty.nutrition.data.meals = [];
      empty.nutrition.data.summary = { entryCount: 0, mealCount: 0,
        calories: { knownTotal: 0, missingCount: 0 }, proteinG: { knownTotal: 0, missingCount: 0 },
        carbsG: { knownTotal: 0, missingCount: 0 }, fatG: { knownTotal: 0, missingCount: 0 } };
      empty.nutrition.data.context.deltaVsTargetKcal = -1800;
      empty.nutrition.data.context.energyBalanceKcal = -2200;
    }
    empty.activity = { status: 'unavailable' };
    const answer = (options: Parameters<MobileApiClient['read']>[0]) => Promise.resolve((options.path.endsWith('2026-10-02') ? ok('2026-10-02', missing) : options.path.endsWith('2026-10-01') ? ok('2026-10-01', empty) : failure) as never);
    mockRead.mockImplementation(answer); mockBackgroundRead.mockImplementation(answer);
    const view = render(element()); await view.findByText('Sin comidas registradas');
    expect(view.queryByText('Sin día registrado')).toBeNull();
    expect(view.getByTestId('nutrition-summary').props.accessibilityLabel).toContain('Calorías: 0 kcal');
    fireEvent.press(view.getByTestId('nutrition-week-2026-10-01'));
    await view.findByText('Las métricas de esta fecha no están disponibles. Deslizá para reintentar.');
    // #894: nothing eaten on record is not a 2.200 kcal deficit.
    expect(view.getByRole('button', { name: /^Balance: Sin dato\./ })).toBeTruthy();
    expect(view.queryByText(/↘/)).toBeNull();
    fireEvent.press(view.getByTestId('nutrition-week-2026-09-30'));
    await waitFor(() => expect(view.getByText('No pudimos cargar este día')).toBeTruthy());
    expect(view.queryByText('Sin comidas registradas')).toBeNull();
  });
  it('keeps the initial shell until a confirmed empty day arrives', async () => {
    const missing = nutritionFixture('2026-10-02');
    missing.nutrition = { status: 'ok', data: { dayState: 'missing', summary: null, context: null, meals: [] } };
    let resolveDay!: (value: ReturnType<typeof ok>) => void;
    mockRead.mockImplementation(options => options.path.endsWith('2026-10-02')
      ? new Promise(resolve => { resolveDay = resolve as typeof resolveDay; }) as never
      : Promise.resolve(failure as never));
    const view = render(element());
    expect(view.getByTestId('nutrition-day-skeleton')).toBeTruthy();
    expect(view.queryByText('Sin comidas registradas')).toBeNull();
    expect(view.queryByText('Sin día registrado')).toBeNull();
    await act(async () => { resolveDay(ok('2026-10-02', missing)); });
    expect(view.getByText('Sin comidas registradas')).toBeTruthy();
    expect(view.queryByText('Sin día registrado')).toBeNull();
  });
  describe('#635: one meal confirmation, the latest', () => {
    holdNotice();
    const idA = '41100000-0000-4000-8000-0000000000a1', idB = '41100000-0000-4000-8000-0000000000a2';
    const meta = (httpStatus = 201) => ({ durationMs: 1, httpStatus, outcome: 'ok' as const });
    const receipt = (mealId: string, version: string, status: 'saved' | 'deleted' = 'saved') => ({ status: 'ok', data: { status, mealId, sourceDate: mockToday, destinationDate: mockToday, updatedAt: `${mockToday}T${version}Z` }, meta: meta(status === 'saved' ? 201 : 200) });
    const swipeAway = () => act(() => fireGestureHandler(getByGestureTestId('transient-notice-dismiss'), [{ state: State.BEGAN, translationX: 0, translationY: 0 }, { state: State.ACTIVE, translationX: 0, translationY: 80 }, { state: State.END, translationX: 0, translationY: 80 }]));
    const bodies = () => mockRequest.mock.calls.map(([o]) => o.body as { operation: string; mealId: string | null; expectedUpdatedAt: string | null });
    async function addManual(view: ReturnType<typeof render>, title: string) {
      await view.findByText('Agregar comida', { includeHiddenElements: true });
      fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); fireEvent.press(view.getByText('A mano'));
      fireEvent.changeText(view.getByLabelText('Título'), title); fireEvent.changeText(view.getByLabelText('Calorías'), '250');
      await act(async () => { fireEvent.press(view.getByText(/Agregar al día ·/)); });
      await view.findByLabelText(`Comida registrada. ${title} · 250 kcal`);
      // The editor's close animation runs on real timers: slow under a full parallel run, never a logic wait.
      await waitFor(() => expect(view.queryByTestId('manual-meal-editor')).toBeNull(), { timeout: 10000 });
    }
    const twoMeals = async () => {
      mockRead.mockImplementation(async () => ok(mockToday) as never);
      mockRequest.mockResolvedValueOnce(receipt(idA, '13:00:00') as never).mockResolvedValueOnce(receipt(idB, '13:05:00') as never);
      const view = render(element()); await addManual(view, 'PRIMERA'); await addManual(view, 'SEGUNDA'); return view;
    };
    it('a second confirmed meal replaces the first: no way back to it, and the result never revives it', async () => {
      const view = await twoMeals();
      expect(view.getByLabelText('Comida registrada. SEGUNDA · 250 kcal')).toBeTruthy(); expect(view.queryByLabelText('Comida registrada. PRIMERA · 250 kcal')).toBeNull();
      expect(view.queryByRole('button', { name: /anterior/i })).toBeNull();
      mockRequest.mockResolvedValueOnce(receipt(idB, '13:10:00', 'deleted') as never);
      await act(async () => { fireEvent.press(view.getByLabelText('Deshacer comida agregada')); });
      expect(await view.findByText('Deshecho')).toBeTruthy();
      await waitFor(() => expect(view.queryByText('Deshecho')).toBeNull(), { timeout: 3000 });
      expect(view.queryByLabelText('Comida registrada. PRIMERA · 250 kcal')).toBeNull(); expect(view.queryByTestId('nutrition-meal-notice')).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(3);
    }, 40000);
    it('the visible Deshacer undoes the second meal, not the first', async () => {
      const view = await twoMeals();
      mockRequest.mockResolvedValueOnce(receipt(idB, '13:10:00', 'deleted') as never);
      await act(async () => { fireEvent.press(view.getByLabelText('Deshacer comida agregada')); });
      expect(await view.findByText('Deshecho')).toBeTruthy();
      expect(bodies()[2]).toMatchObject({ operation: 'delete', mealId: idB, expectedUpdatedAt: `${mockToday}T13:05:00Z` });
    }, 40000);
    it('swiping the notice away hides it, sends nothing and reveals no older one', async () => {
      const view = await twoMeals();
      swipeAway();
      expect(view.queryByLabelText('Comida registrada. PRIMERA · 250 kcal')).toBeNull(); expect(view.queryByTestId('nutrition-meal-notice')).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(2);
    }, 40000);
    it('a pending save does not hide an uncertain intent: the recovery stays reachable and the shown Deshacer waits, disabled', async () => {
      mockRead.mockImplementation(async () => ok(mockToday) as never);
      mockRequest.mockResolvedValueOnce(receipt(idA, '13:00:00') as never).mockResolvedValueOnce(failure as never).mockResolvedValueOnce(receipt(idB, '13:05:00') as never);
      const view = render(element()); await addManual(view, 'PRIMERA');
      await view.findByText('Agregar comida', { includeHiddenElements: true });
      fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); fireEvent.press(view.getByText('A mano'));
      fireEvent.changeText(view.getByLabelText('Calorías'), '300'); fireEvent.press(view.getByText(/Agregar al día ·/));
      // One capsule: what is not known leads, and the older confirmation gives way without its Deshacer being reachable.
      await view.findByText('No sabemos si se guardó');
      expect(view.queryByRole('button', { name: 'Deshacer comida agregada' })).toBeNull(); expect(view.queryByLabelText('Comida registrada. PRIMERA · 250 kcal')).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(2);
      // The explicit recovery confirms the second meal: it replaces the first.
      await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Comprobar si se guardó' })); });
      await waitFor(() => expect(view.getByLabelText('Comida registrada. Comida · 300 kcal')).toBeTruthy()); expect(view.queryByLabelText('Comida registrada. PRIMERA · 250 kcal')).toBeNull();
      expect(view.getByRole('button', { name: 'Deshacer comida agregada' }).props.accessibilityState).toMatchObject({ disabled: false });
    }, 40000);
    it('an undo that ends in a conflict sends nothing else: the controller stays in charge (its editor locks Deshacer)', async () => {
      const view = await twoMeals();
      mockRequest.mockResolvedValueOnce({ status: 'conflict', code: 'MEAL_CHANGED', message: 'changed', data: { error: 'MEAL_CHANGED', message: 'changed', currentDate: mockToday }, meta: { ...meta(409), outcome: 'conflict' } } as never);
      await act(async () => { fireEvent.press(view.getByLabelText('Deshacer comida agregada')); });
      await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(3));
      expect(bodies()[2]).toMatchObject({ operation: 'delete', mealId: idB });
      expect(view.queryByText('Deshecho')).toBeNull();
      const undo = view.getByRole('button', { name: 'Deshacer comida agregada' }); expect(undo.props.accessibilityState).toMatchObject({ disabled: true });
      fireEvent.press(undo); expect(view.queryByRole('button', { name: /anterior/i })).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(3);
    }, 40000);
    it('a blocked local intent store on a new save keeps its sheet and message on screen, locks the queued Deshacer and keeps the entry', async () => {
      mockRead.mockImplementation(async () => ok(mockToday) as never);
      mockRequest.mockResolvedValueOnce(receipt(idA, '13:00:00') as never);
      const view = render(element()); await addManual(view, 'PRIMERA');
      fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); fireEvent.press(view.getByText('A mano'));
      fireEvent.changeText(view.getByLabelText('Calorías'), '300');
      const failing = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValue(new Error('disk'));
      await act(async () => { fireEvent.press(view.getByText(/Agregar al día ·/)); });
      failing.mockRestore();
      expect(await view.findByText(/No pudimos guardar el intento local/)).toBeTruthy(); expect(view.getByTestId('manual-meal-editor')).toBeTruthy();
      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(view.getByLabelText('Comida registrada. PRIMERA · 250 kcal')).toBeTruthy();
      expect(view.getByRole('button', { name: 'Deshacer comida agregada' }).props.accessibilityState).toMatchObject({ disabled: true });
    }, 40000);
  });
  describe('#499: a delete from the day that is not confirmed always shows its state and a way out', () => {
    holdNotice();
    // The #472 test above restores the storage mock's setItem to an empty function (jest 29 mockRestore); these tests need real persistence.
    beforeEach(() => { jest.spyOn(AsyncStorage, 'setItem').mockImplementation((key, value) => AsyncStorage.multiSet([[key, value]])); });
    const idA = '41100000-0000-4000-8000-0000000000a1', idB = '41100000-0000-4000-8000-0000000000a2', storeKey = 'ownlevel.nutrition.meal.v1.owner';
    const meta = (httpStatus = 201) => ({ durationMs: 1, httpStatus, outcome: 'ok' as const });
    const receipt = (mealId: string, version: string, status: 'saved' | 'deleted' = 'saved') => ({ status: 'ok', data: { status, mealId, sourceDate: mockToday, destinationDate: mockToday, updatedAt: `${mockToday}T${version}Z` }, meta: meta(status === 'saved' ? 201 : 200) });
    const conflictResult = (code: string, data?: object) => ({ status: 'conflict', code, message: code === 'MEAL_CHANGED' ? 'La comida fue editada.' : 'La comida ya no está disponible.', ...(data ? { data } : {}), meta: { ...meta(409), outcome: 'conflict' as const } });
    const changed = () => conflictResult('MEAL_CHANGED', { error: 'MEAL_CHANGED', message: 'changed', currentDate: mockToday });
    const dayWith = (mealId: string, title: string, calories: number) => {
      const data = nutritionFixture(mockToday);
      if (data.nutrition.status === 'ok' && data.nutrition.data.dayState === 'recorded') data.nutrition.data.meals = [{ ...data.nutrition.data.meals[0], id: mealId, title, calories, updatedAt: `${mockToday}T14:00:00Z` }];
      return data;
    };
    const bodies = () => mockRequest.mock.calls.map(([o]) => o.body as { operation: string; mealId: string | null; expectedUpdatedAt: string | null; idempotencyKey: string });
    const deletes = () => bodies().filter(b => b.operation === 'delete');
    const panel = (view: ReturnType<typeof render>) => view.queryByTestId('meal-recovery-panel');
    const undoButton = (view: ReturnType<typeof render>) => view.getByRole('button', { name: 'Deshacer comida agregada' });
    const tapUndo = async (view: ReturnType<typeof render>) => { await act(async () => { fireEvent.press(undoButton(view)); }); };
    const tap = async (view: ReturnType<typeof render>, name: string) => { await act(async () => { fireEvent.press(view.getByRole('button', { name })); }); };
    async function addManual(view: ReturnType<typeof render>, title: string) {
      await view.findByText('Agregar comida', { includeHiddenElements: true });
      fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); fireEvent.press(view.getByText('A mano'));
      fireEvent.changeText(view.getByLabelText('Título'), title); fireEvent.changeText(view.getByLabelText('Calorías'), '250');
      await act(async () => { fireEvent.press(view.getByText(/Agregar al día ·/)); });
      await view.findByLabelText(`Comida registrada. ${title} · 250 kcal`);
      // The editor's close animation runs on real timers: slow under a full parallel run, never a logic wait.
      await waitFor(() => expect(view.queryByTestId('manual-meal-editor')).toBeNull(), { timeout: 10000 });
    }
    /** PRIMERA (A) and SEGUNDA (B) confirmed: two creates sent; the next request is whatever the test queues for the delete. */
    const twoMeals = async () => {
      mockRead.mockImplementation(async () => ok(mockToday) as never);
      mockRequest.mockResolvedValueOnce(receipt(idA, '13:00:00') as never).mockResolvedValueOnce(receipt(idB, '13:05:00') as never);
      const view = render(element()); await addManual(view, 'PRIMERA'); await addManual(view, 'SEGUNDA'); return view;
    };
    const deleteB = (view: ReturnType<typeof render>, outcome: unknown) => { mockRequest.mockResolvedValueOnce(outcome as never); return tapUndo(view); };
    const lockedUndo = (view: ReturnType<typeof render>, disabled: boolean) => expect(undoButton(view).props.accessibilityState).toMatchObject({ disabled });

    it('(a) success shows no panel: "Deshecho" comes from the confirmed delete and the replaced meal never comes back', async () => {
      const view = await twoMeals();
      await deleteB(view, receipt(idB, '13:10:00', 'deleted'));
      expect(await view.findByText('Deshecho')).toBeTruthy(); expect(panel(view)).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(3); expect(deletes()).toHaveLength(1);
      await waitFor(() => expect(view.queryByText('Deshecho')).toBeNull(), { timeout: 3000 }); expect(view.queryByLabelText('Comida registrada. PRIMERA · 250 kcal')).toBeNull();
    }, 40000);
    it('(b)(j) uncertain: no panel while it runs; then the state and "Comprobar intento guardado" replay the same intent, once, even with a double tap', async () => {
      const view = await twoMeals(); let finish!: (r: unknown) => void;
      mockRequest.mockImplementationOnce(() => new Promise(resolve => { finish = resolve as (r: unknown) => void; }));
      await tapUndo(view);
      expect(view.getByText('Deshaciendo…')).toBeTruthy(); expect(panel(view)).toBeNull(); expect(view.queryByRole('button', { name: 'Comprobar intento guardado' })).toBeNull();
      await act(async () => { finish(failure); });
      expect(await view.findByText('Comprobar intento guardado')).toBeTruthy(); expect(view.getByText(/No sabemos si se guardó/)).toBeTruthy();
      expect(view.queryByText('Deshaciendo…')).toBeNull(); expect(view.queryByText('Deshecho')).toBeNull();
      lockedUndo(view, true); expect(view.queryByRole('button', { name: /anterior/i })).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(3);
      mockRequest.mockImplementationOnce(() => new Promise(resolve => { finish = resolve as (r: unknown) => void; }));
      const check = view.getByRole('button', { name: 'Comprobar intento guardado' });
      await act(async () => { fireEvent.press(check); fireEvent.press(check); });
      expect(mockRequest).toHaveBeenCalledTimes(4); expect(view.getByText('Comprobando…')).toBeTruthy();
      expect(bodies()[3]).toBe(bodies()[2]); expect(bodies()[3].idempotencyKey).toBe(bodies()[2].idempotencyKey);
      await act(async () => { finish(receipt(idB, '13:10:00', 'deleted')); });
      expect(await view.findByText('Deshecho')).toBeTruthy(); expect(panel(view)).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(4); expect(deletes()).toHaveLength(2); expect(new Set(deletes().map(b => b.idempotencyKey)).size).toBe(1);
      expect(await AsyncStorage.getItem(storeKey)).toBeNull();
      await waitFor(() => expect(view.queryByText('Deshecho')).toBeNull(), { timeout: 3000 }); expect(view.queryByLabelText('Comida registrada. PRIMERA · 250 kcal')).toBeNull();
    }, 40000);
    it('(c) a second failure keeps the panel and the stored intent', async () => {
      const view = await twoMeals();
      await deleteB(view, failure); await view.findByText('Comprobar intento guardado'); const stored = await AsyncStorage.getItem(storeKey);
      mockRequest.mockResolvedValueOnce(failure as never); await tap(view, 'Comprobar intento guardado');
      expect(await view.findByText('Comprobar intento guardado')).toBeTruthy(); expect(panel(view)).not.toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(4); expect(await AsyncStorage.getItem(storeKey)).toBe(stored); expect(bodies()[3]).toBe(bodies()[2]);
    }, 40000);
    it('(d) a confirmed delete whose re-read failed: "Actualizar días confirmados" only reads', async () => {
      const view = await twoMeals(); mockRead.mockImplementation(async () => failure as never);
      await deleteB(view, receipt(idB, '13:10:00', 'deleted'));
      expect(await view.findByText('Actualizar días confirmados')).toBeTruthy(); expect(view.getByText(/No vuelvas a guardar/)).toBeTruthy();
      expect(view.queryByText('Deshecho')).toBeNull(); expect(mockRequest).toHaveBeenCalledTimes(3);
      mockRead.mockImplementation(async () => ok(mockToday) as never); const reads = mockRead.mock.calls.length;
      await tap(view, 'Actualizar días confirmados');
      expect(await view.findByText('Deshecho')).toBeTruthy(); expect(panel(view)).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(3); expect(mockRead.mock.calls.length).toBeGreaterThan(reads); expect(deletes()).toHaveLength(1);
    }, 40000);
    it('(e) blocked by a failed local write: nothing is sent, "Comprobar almacenamiento" is visible and nothing lingers once the storage works', async () => {
      const view = await twoMeals(); jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
      await tapUndo(view);
      expect(await view.findByText(/No pudimos guardar el intento local/)).toBeTruthy(); expect(view.getByText('Comprobar almacenamiento')).toBeTruthy();
      expect(view.queryByRole('button', { name: 'Cerrar' })).toBeNull(); expect(mockRequest).toHaveBeenCalledTimes(2); lockedUndo(view, true);
      await tap(view, 'Comprobar almacenamiento');
      await waitFor(() => expect(panel(view)).toBeNull()); lockedUndo(view, false);
      expect(mockRequest).toHaveBeenCalledTimes(2); expect(await AsyncStorage.getItem(storeKey)).toBeNull();
    }, 40000);
    it('(e) blocked by an unreadable local store stays visible, then clears when the storage is readable', async () => {
      const view = await twoMeals(); jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
      await tapUndo(view); await view.findByText('Comprobar almacenamiento');
      await AsyncStorage.setItem(storeKey, 'invalid-json'); await tap(view, 'Comprobar almacenamiento');
      expect(await view.findByText(/No pudimos leer el intento local/)).toBeTruthy(); expect(view.getByText('Comprobar almacenamiento')).toBeTruthy(); lockedUndo(view, true);
      await AsyncStorage.removeItem(storeKey); await tap(view, 'Comprobar almacenamiento');
      await waitFor(() => expect(panel(view)).toBeNull()); lockedUndo(view, false); expect(mockRequest).toHaveBeenCalledTimes(2);
    }, 40000);
    it('(f) MEAL_CHANGED with the server version: says so, shows it, and Cerrar unlocks without sending or adopting anything', async () => {
      const view = await twoMeals(); mockRead.mockImplementation(async () => ok(mockToday, dayWith(idB, 'SEGUNDA editada', 300)) as never);
      await deleteB(view, changed());
      expect(await view.findByText('La comida cambió. No la eliminamos.')).toBeTruthy(); expect(await view.findByText('Ahora: SEGUNDA editada · 300 kcal')).toBeTruthy();
      expect(view.queryByText('Revisar mis cambios sobre esta versión')).toBeNull(); lockedUndo(view, true);
      await tap(view, 'Cerrar');
      await waitFor(() => expect(panel(view)).toBeNull()); lockedUndo(view, false);
      expect(mockRequest).toHaveBeenCalledTimes(3); expect(deletes()).toHaveLength(1); expect(deletes()[0].expectedUpdatedAt).toBe(`${mockToday}T13:05:00Z`);
      expect(await AsyncStorage.getItem(storeKey)).toBeNull(); expect(view.queryByText('Deshecho')).toBeNull();
    }, 40000);
    it('(f) MEAL_CHANGED with only the day: Actualizar is a read; Cerrar still unlocks; the meal is never deleted', async () => {
      const view = await twoMeals(); await deleteB(view, changed());
      expect(await view.findByText('La comida cambió. No la eliminamos.')).toBeTruthy(); expect(view.queryByText(/^Ahora:/)).toBeNull();
      mockRead.mockImplementation(async () => ok(mockToday, dayWith(idB, 'SEGUNDA editada', 300)) as never); const reads = mockRead.mock.calls.length;
      await tap(view, 'Actualizar'); expect(await view.findByText('Ahora: SEGUNDA editada · 300 kcal')).toBeTruthy();
      expect(mockRead.mock.calls.length).toBeGreaterThan(reads); expect(mockRequest).toHaveBeenCalledTimes(3);
      await tap(view, 'Cerrar'); await waitFor(() => expect(panel(view)).toBeNull()); lockedUndo(view, false);
      expect(mockRequest).toHaveBeenCalledTimes(3); expect(deletes()).toHaveLength(1);
    }, 40000);
    it('(f) a conflict with no day to refresh (the meal is unavailable): the real message and only Cerrar', async () => {
      const view = await twoMeals(); await deleteB(view, conflictResult('MEAL_UNAVAILABLE'));
      expect(await view.findByText('La comida ya no está disponible.')).toBeTruthy(); expect(view.queryByRole('button', { name: 'Actualizar' })).toBeNull();
      await tap(view, 'Cerrar'); await waitFor(() => expect(panel(view)).toBeNull()); lockedUndo(view, false); expect(mockRequest).toHaveBeenCalledTimes(3);
    }, 40000);
    it.each([
      ['not_found', { status: 'not_found', message: 'No encontramos la comida.', meta: { ...meta(404), outcome: 'not_found' as const } }],
      ['validation', { status: 'validation', message: 'La comida no se puede eliminar.', meta: { ...meta(422), outcome: 'validation' as const } }],
    ])('(g) %s shows the real message with Cerrar, no phantom banner and no lasting lock', async (_name, result) => {
      const view = await twoMeals(); await deleteB(view, result);
      expect(await view.findByText((result as { message: string }).message)).toBeTruthy(); expect(view.getAllByText((result as { message: string }).message)).toHaveLength(1);
      expect(view.queryByText('Revisar intento guardado')).toBeNull();
      await tap(view, 'Cerrar'); await waitFor(() => expect(panel(view)).toBeNull()); expect(view.queryByText((result as { message: string }).message)).toBeNull(); lockedUndo(view, false);
      expect(mockRequest).toHaveBeenCalledTimes(3); expect(deletes()).toHaveLength(1);
    }, 40000);
    it('(h) a stored uncertain intent comes back as the editor\'s own recovery, once, with no panel on top', async () => {
      const first = await twoMeals(); await deleteB(first, failure); await first.findByText('Comprobar intento guardado'); first.unmount();
      mockRead.mockImplementation(async () => ok(mockToday) as never);
      const view = render(element()); await view.findByTestId('manual-meal-editor');
      expect(view.getAllByText('Comprobar intento guardado')).toHaveLength(1); expect(panel(view)).toBeNull(); expect(mockRequest).toHaveBeenCalledTimes(3);
      mockRequest.mockResolvedValueOnce(receipt(idB, '13:10:00', 'deleted') as never); await tap(view, 'Comprobar intento guardado');
      // The receipt settles at once; the sheet closes after its exit animation and the day's re-render (~1.7 s here, like addManual).
      // The editor's close animation runs on real timers: slow under a full parallel run, never a logic wait.
      await waitFor(() => expect(view.queryByTestId('manual-meal-editor')).toBeNull(), { timeout: 10000 });
      expect(mockRequest).toHaveBeenCalledTimes(4); expect(bodies()[3]).toEqual(bodies()[2]); expect(await AsyncStorage.getItem(storeKey)).toBeNull();
    }, 40000);
    it('(h) a stored confirmed intent offers only the re-read, with no panel on top', async () => {
      const first = await twoMeals(); mockRead.mockImplementation(async () => failure as never);
      await deleteB(first, receipt(idB, '13:10:00', 'deleted')); await first.findByText('Actualizar días confirmados'); first.unmount();
      const view = render(element()); await view.findByTestId('manual-meal-editor');
      expect(view.getAllByText('Actualizar días confirmados')).toHaveLength(1); expect(panel(view)).toBeNull();
      mockRead.mockImplementation(async () => ok(mockToday) as never); await tap(view, 'Actualizar días confirmados');
      await waitFor(() => expect(view.queryByTestId('manual-meal-editor')).toBeNull(), { timeout: 10000 }); expect(mockRequest).toHaveBeenCalledTimes(3); expect(await AsyncStorage.getItem(storeKey)).toBeNull();
    }, 40000);
    it('(i) another account never sees the previous controller\'s panel; coming back restores the intent through the editor', async () => {
      const view = await twoMeals(); await deleteB(view, failure); await view.findByText('Comprobar intento guardado');
      mockUser = 'second'; view.rerender(element());
      await waitFor(() => expect(view.queryByText('Comprobar intento guardado')).toBeNull()); expect(panel(view)).toBeNull(); expect(view.queryByText(/No sabemos si se guardó/)).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(3);
      mockUser = 'owner'; view.rerender(element()); await view.findByTestId('manual-meal-editor');
      expect(view.getAllByText('Comprobar intento guardado')).toHaveLength(1); expect(panel(view)).toBeNull(); expect(mockRequest).toHaveBeenCalledTimes(3);
    }, 40000);
    it('(k) a failed undo keeps its notice: Deshacer waits while the recovery is open and works again after Cerrar, with nothing sent on its own', async () => {
      const view = await twoMeals(); await deleteB(view, conflictResult('MEAL_UNAVAILABLE')); await view.findByText('La comida ya no está disponible.');
      lockedUndo(view, true); fireEvent.press(undoButton(view)); expect(mockRequest).toHaveBeenCalledTimes(3); expect(view.getByLabelText('Comida registrada. SEGUNDA · 250 kcal')).toBeTruthy();
      await tap(view, 'Cerrar'); await waitFor(() => expect(panel(view)).toBeNull()); lockedUndo(view, false);
      expect(view.queryByRole('button', { name: /anterior/i })).toBeNull(); expect(view.queryByLabelText('Comida registrada. PRIMERA · 250 kcal')).toBeNull();
      expect(deletes().map(b => [b.mealId, b.expectedUpdatedAt])).toEqual([[idB, `${mockToday}T13:05:00Z`]]); expect(mockRequest).toHaveBeenCalledTimes(3);
    }, 40000);
  });

  describe('integration requests (F2.1)', () => {
    let choices: jest.Spied<typeof ActionSheetIOS.showActionSheetWithOptions>;
    beforeEach(() => {
      mockSetParams.mockClear();
      choices = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => undefined);
      choices.mockClear();
      mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
      integrationStore.setAuth({ status: 'signed_in', userId: 'owner' });
    });
    afterEach(() => { act(() => integrationStore.setAuth({ status: 'signed_out' })); choices.mockRestore(); });
    const food = (saved?: string) => act(() => integrationStore.offer({ action: 'food.log', date: mockToday, params: saved ? { saved } : {} }));
    const completed = () => waitFor(() => expect(integrationStore.peek(['food.log', 'nutrition.show'])).toBeNull());
    async function ready() {
      const view = render(element());
      await view.findByText('Hoy');
      await view.findByText('Agregar comida', { includeHiddenElements: true });
      return view;
    }
    it('nutrition.show with a past date reads that date', async () => {
      const view = await ready();
      act(() => integrationStore.offer({ action: 'nutrition.show', date: '2026-09-28', params: {} }));
      await waitFor(() => expect(mockRead.mock.calls.some(([o]) => o.path === '/api/mobile/v1/nutrition/days/2026-09-28')).toBe(true));
      await completed();
      expect(mockRequest).not.toHaveBeenCalled();
      view.unmount();
    });
    it('food.log without saved opens the five-method menu, then Buscar on today', async () => {
      mockParams = { date: '2026-09-28' };
      const view = render(element());
      await waitFor(() => expect(mockRead.mock.calls.some(([o]) => o.path === '/api/mobile/v1/nutrition/days/2026-09-28')).toBe(true));
      food();
      await waitFor(() => expect(choices).toHaveBeenCalledTimes(1));
      expect(choices.mock.calls[0]?.[0].options).toEqual(['Buscar', 'A mano', 'Rápido', 'Alimento por cantidad', 'Plato', 'Cancelar']);
      act(() => { choices.mock.calls[0]?.[1](0); });
      const sheet = await view.findByTestId('add-search');
      await completed();
      expect(within(sheet).getByLabelText('Destino: Hoy')).toBeTruthy();
      expect(within(sheet).queryByText('A mano')).toBeNull();
      expect(mockRequest).not.toHaveBeenCalled();
    });
    it('food.log from a shortcut is consumed after closing its sheet and returning to Nutrition', async () => {
      const view = await ready();
      food();
      await waitFor(() => expect(choices).toHaveBeenCalledTimes(1));
      act(() => { choices.mock.calls[0]?.[1](0); });
      const sheet = await view.findByTestId('add-search');
      await completed();
      fireEvent.press(within(sheet).getByRole('button', { name: 'Cerrar Agregar' }));
      await waitFor(() => expect(view.queryByTestId('add-search')).toBeNull());
      view.unmount();
      const returned = await ready();
      expect(returned.queryByTestId('add-search')).toBeNull();
      expect(choices).toHaveBeenCalledTimes(1);
      returned.unmount();
    });
    it('food.log with saved routes to the quick list with that meal', async () => {
      await ready();
      food(quickId);
      await completed();
      expect(mockSetParams).toHaveBeenCalledWith({ quick: `saved:${quickId}`, entry: expect.any(String) });
      expect(choices).not.toHaveBeenCalled();
      expect(mockRequest).not.toHaveBeenCalled();
    });
    it('food.log with an open editor completes without opening anything', async () => {
      const view = await ready();
      fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); choices.mockClear();
      act(() => choices.mockImplementationOnce((_options, pick) => pick(1)));
      fireEvent.press(view.getByText('A mano'));
      fireEvent.changeText(view.getByLabelText('Calorías'), '123');
      food(quickId);
      await completed();
      expect(mockSetParams).not.toHaveBeenCalled();
      expect(choices).not.toHaveBeenCalled();
      expect(view.getByLabelText('Calorías').props.value).toBe('123');
      expect(mockRequest).not.toHaveBeenCalled();
    });
    it('supplement.log waiting for its day does not take back a day the person picked meanwhile', async () => {
      const view = await ready();
      act(() => integrationStore.offer({ action: 'supplement.log', date: '2026-09-28', params: {} }));
      await waitFor(() => expect(mockSupplementDates.at(-1)).toBe('2026-09-28'));
      mockParams = { date: '2026-09-30' };
      view.rerender(element());
      await waitFor(() => expect(integrationStore.peek(['supplement.log'])).toBeNull());
      expect(mockSupplementDates.at(-1)).toBe('2026-09-30');
    });
    it('food.log waiting for the controllers does not jump to today after the person picked another day', async () => {
      let release: () => void = () => {};
      const gate = new Promise<void>(resolve => { release = resolve; });
      const getItem = jest.mocked(AsyncStorage.getItem), original = getItem.getMockImplementation()!;
      getItem.mockImplementation(async () => { await gate; return null; });
      try {
        mockParams = { date: '2026-09-28' };
        const view = render(element());
        await waitFor(() => expect(mockSupplementDates.at(-1)).toBe('2026-09-28'));
        food();
        expect(integrationStore.peek(['food.log'])).not.toBeNull();
        mockParams = { date: '2026-09-30' };
        view.rerender(element());
        await waitFor(() => expect(mockSupplementDates.at(-1)).toBe('2026-09-30'));
        await act(async () => { release(); });
        await completed();
        expect(choices).not.toHaveBeenCalled();
        expect(mockSupplementDates.at(-1)).toBe('2026-09-30');
      } finally { release(); getItem.mockImplementation(original); }
    });
    it('food.log with a pending persisted intent completes without opening anything', async () => {
      mockRequest.mockResolvedValueOnce(failure as never);
      const view = await ready();
      fireEvent.press(view.getByText('Agregar comida', { includeHiddenElements: true })); fireEvent.press(view.getByText('A mano'));
      fireEvent.changeText(view.getByLabelText('Calorías'), '250'); fireEvent.press(view.getByText(/Agregar al día ·/));
      await view.findByText('No sabemos si se guardó');
      choices.mockClear();
      food();
      await completed();
      food(quickId);
      await completed();
      expect(mockSetParams).not.toHaveBeenCalled();
      expect(choices).not.toHaveBeenCalled();
      expect(mockRequest).toHaveBeenCalledTimes(1); // only the original attempt
    });
  });

  describe('supplements section (F1.2b)', () => {
    const day = (date: string) => ({ date, today: date, context: { value: null, source: null, manual: null, revision: 'c'.repeat(64) },
      supplements: [{ id: 's1', name: 'Magnesio', archivedAt: null, additional: [], occurrences: [] }],
      summary: { scheduled: 2, resolved: 1, registered: 1, partialOpen: 0, skipped: 0, unregistered: 1, pendingContext: 0 } });
    beforeEach(() => { mockSupplementSurface = null; mockSupplementSync = null; mockSupplementDates.length = 0; });
    it('is one card with the selected day\'s status and the way into the administration', async () => {
      mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
      mockSupplementSurface = { controller: { loadDay: jest.fn(), recover: jest.fn(), submit: jest.fn() }, state: { write: 'idle', notice: null, completed: null, days: {} },
        entry: { load: 'ready', outdated: false, day: day('2026-10-02') }, date: '2026-10-02' };
      const view = render(element());
      await view.findByTestId('nutrition-supplements-section');
      expect(view.getByText('1 de 2 tomados')).toBeTruthy();
      expect(view.getByTestId('nutrition-supplements-pill').props.accessibilityLabel).toBe('Suplementos, 1 de 2 tomas registradas');
      expect(view.getByTestId('nutrition-supplements-manage')).toBeTruthy();
      expect(view.queryByTestId('nutrition-supplements-link')).toBeNull();
      expect(mockSupplementDates).toContain('2026-10-02');
    });
    it('without a supplement the card is only the way in, and the day asks for no supplement read of its own', async () => {
      mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
      const view = render(element());
      await view.findByTestId('nutrition-supplements-link');
      expect(view.queryByTestId('nutrition-supplements-section')).toBeNull();
      expect(mockRead.mock.calls.some(([options]) => String(options.path).includes('/supplements'))).toBe(false);
    });
    it('the pill follows the date picked in Nutrition', async () => {
      const selected = '2026-09-28';
      mockParams = { date: selected };
      mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
      mockSupplementSurface = { controller: { loadDay: jest.fn(), watchDay: jest.fn(() => jest.fn()) }, state: { write: 'idle', notice: null, completed: null, days: {} },
        entry: { load: 'ready', outdated: false, day: day(selected) }, date: selected };
      const view = render(element());
      await view.findByTestId('nutrition-supplements-pill');
      expect(view.getByTestId('nutrition-supplements-pill').props.accessibilityLabel).toBe('Suplementos, 1 de 2 tomas registradas');
      expect(mockSupplementDates).toContain(selected);
      expect(mockRead.mock.calls.some(([options]) => String(options.path).includes('/supplements'))).toBe(false);
    });
    it('a write of Suplementos that touched a meal makes this day read again', async () => {
      mockRead.mockImplementation(async options => ok(options.path.split('/').pop()!) as never);
      const view = render(element());
      await view.findByTestId('nutrition-day-screen');
      await waitFor(() => expect(mockSupplementSync).not.toBeNull());
      const reads = () => mockRead.mock.calls.filter(([options]) => options.path === '/api/mobile/v1/nutrition/days/2026-10-02').length;
      await waitFor(() => expect(reads()).toBeGreaterThan(0));
      const before = reads();
      act(() => { mockSupplementSync?.(); });
      await waitFor(() => expect(reads()).toBeGreaterThan(before));
    });
  });
});
