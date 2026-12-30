import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { MobileApiClient } from '@/api/client';
import { confirmedReads, invalidateConfirmedReads, scopedReadKey } from '@/api/confirmed-read-cache';
import { historyReadKey } from '@/api/supplements-history';
import { OwnlevelThemeProvider } from '@/design-system';
import type { SupplementState } from './controller';
import { SupplementHistoryScreen } from './history-screen';
import { catalog, failure, meta, secondId, supplement, supplementId, version } from './fixture.test-helper';
import { dayKinds, historyOf, historyVersion } from './history-fixture.test-helper';

const mockPush = jest.fn();
const mockDismissTo = jest.fn();
let mockParams: Record<string, string> = {};
let mockState: SupplementState;
const mockController = { submit: jest.fn(), recover: jest.fn(), load: jest.fn(), refresh: jest.fn(), dismissNotice: jest.fn(), loadDay: jest.fn(), refreshDay: jest.fn(), watchDay: jest.fn(() => jest.fn()) };
type Answer = { status: string; data?: unknown; meta: object; reason?: string };
const mockRead = jest.fn<(options: { path: string; parse: (raw: unknown) => unknown }) => Promise<Answer>>();
let mockClient: MobileApiClient;
let mockSheet: { date: string; supplementId?: string; onClose: () => void } | null = null;
let mockToday = '2026-12-15';
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 402, height: 874, scale: 3, fontScale: mockFontScale }) }));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams, useRouter: () => ({ push: mockPush, dismissTo: mockDismissTo }),
  useFocusEffect: (callback: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(callback, [callback]),
}));
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: mockClient }) }));
jest.mock('@/nutrition/day-format', () => ({ ...jest.requireActual<object>('@/nutrition/day-format'), nutritionToday: () => mockToday }));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), triggerHaptic: jest.fn(), haptics: { selection: jest.fn() } }));
jest.mock('./provider', () => ({ useSupplements: () => ({ controller: mockController, state: mockState }), useOptionalSupplements: () => ({ controller: mockController, state: mockState }) }));
jest.mock('./day-section', () => ({
  ...jest.requireActual<object>('./day-section'),
  DayRegisterSheet: (props: { date: string; supplementId?: string; onClose: () => void }) => { mockSheet = props; return null; },
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  initialWindowMetrics: { frame: { x: 0, y: 0, width: 402, height: 874 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } },
}));

const ready = (patch: Partial<SupplementState> = {}): SupplementState => ({ load: 'ready', catalog, days: {}, write: 'idle', intent: null, notice: null, completed: null, ...patch });
const ok = (data: unknown): Answer => ({ status: 'ok', data, meta });
const notFound: Answer = { ...failure, meta: { ...failure.meta, httpStatus: 404 } };
const rangeOf = (path: string) => { const query = new URLSearchParams(path.split('?')[1]); return { from: query.get('from')!, to: query.get('to')! }; };
const serve = (make: (range: { from: string; to: string }) => Answer) => mockRead.mockImplementation(async options => make(rangeOf(options.path)));
const month = (range: { from: string; to: string }) => ok(historyOf({ ...range, days: [dayKinds.complete('2026-12-10'), dayKinds.partial('2026-12-11'), dayKinds.skipped('2026-12-12'), dayKinds.additional('2026-12-13')].filter(d => d.date >= range.from && d.date <= range.to) }));
const ui = () => <OwnlevelThemeProvider initialMode="light"><SupplementHistoryScreen /></OwnlevelThemeProvider>;
const paths = () => mockRead.mock.calls.map(call => call[0].path);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  mockToday = '2026-12-15'; mockSheet = null; mockFontScale = 1;
  mockParams = { id: supplementId }; mockState = ready();
  mockClient = { read: mockRead } as unknown as MobileApiClient;
  serve(month);
});
afterEach(() => { jest.restoreAllMocks(); });

describe('ficha de suplemento', () => {
  it('shows identity and current schedule while the history loads, with one read for the current month', async () => {
    mockRead.mockImplementation(() => new Promise(() => undefined));
    const view = render(ui());
    expect(view.getByText('Magnesio')).toBeTruthy();
    expect(view.getByText('Pauta actual')).toBeTruthy();
    expect(view.getByText('Todos los días · 1 toma')).toBeTruthy();
    expect(view.getByTestId('supplement-history-loading')).toBeTruthy();
    expect(view.queryByTestId('supplement-history-summary')).toBeNull();
    await waitFor(() => expect(paths()).toEqual([`/api/mobile/v1/supplements/${supplementId}/history?from=2026-12-01&to=2026-12-31`]));
  });
  it('renders summary, calendar and the dates with records from that single read', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    expect(view.getByText('Constancia registrada')).toBeTruthy();
    expect(view.getByTestId('supplement-calendar')).toBeTruthy();
    expect(view.getByLabelText('Jueves, 10 de diciembre. Registro completo')).toBeTruthy();
    expect(view.getByLabelText('Domingo, 13 de diciembre. Consumo adicional')).toBeTruthy();
    expect(view.getByLabelText('Miércoles, 16 de diciembre. Todavía no llegó')).toBeTruthy();
    for (const date of ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']) expect(view.getByTestId(`supplement-history-date-${date}`)).toBeTruthy();
    expect(view.queryByTestId('supplement-history-date-2026-12-09')).toBeNull();
    expect(paths()).toHaveLength(1);
    expect(mockController.loadDay).not.toHaveBeenCalled();
  });
  it('keeps the coverages behind «Detalles del registro», with their whole explanation', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    const coverages = ['Cobertura de resolución', 'Cobertura de observación', 'Cobertura por días'];
    for (const name of coverages) expect(view.queryByText(name)).toBeNull();
    fireEvent.press(view.getByTestId('supplement-history-details'));
    for (const name of coverages) expect(view.getByText(name)).toBeTruthy();
    expect(view.getByTestId('supplement-detail-takes')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-history-details'));
    for (const name of coverages) expect(view.queryByText(name)).toBeNull();
    expect(paths()).toHaveLength(1);
  });
  it('without records the figures read «sin dato», never zero', async () => {
    serve(range => ok(historyOf({ ...range, days: [] })));
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    for (const key of ['quantity', 'takes', 'days', 'constancy']) expect(view.getByTestId(`supplement-summary-${key}`).props.accessibilityLabel).toContain('sin dato');
  });
  it('draws consumption outside the schedule beside the state of its day', async () => {
    serve(range => ok(historyOf({ ...range, days: [{ ...dayKinds.complete('2026-12-10'), consumedOffSchedule: true }, dayKinds.complete('2026-12-11')] })));
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-calendar')).toBeTruthy());
    expect(view.getAllByTestId('day-mark-extra', { includeHiddenElements: true })).toHaveLength(1);
    expect(view.getByText('Consumo adicional')).toBeTruthy();
  });
  it('Configuración is one control of the header, not a row of the ficha', async () => {
    const view = render(ui());
    expect(view.getByLabelText('Configuración')).toBeTruthy();
    expect(view.queryByText('Configuración')).toBeNull();
    fireEvent.press(view.getByTestId('supplement-history-manage'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/nutrition/supplements/[id]/manage', params: { id: supplementId } });
  });
  it('says each take of the schedule once, with its dose', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    expect(view.getAllByText(/Todos los días/)).toHaveLength(1);
  });
  it('selecting a date shows its facts and the schedule of that date, without reading anything', async () => {
    const older = { ...historyVersion, effectiveTo: '2026-12-11', slots: [{ ...historyVersion.slots[0], dose: 3 }] };
    const newer = { ...historyVersion, id: '52200000-0000-4000-8000-0000000000b2', effectiveFrom: '2026-12-11' };
    serve(range => ok(historyOf({ ...range, versions: [older, newer], days: [dayKinds.complete('2026-12-10'), { ...dayKinds.partial('2026-12-11'), versionId: newer.id }] })));
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-calendar')).toBeTruthy());
    fireEvent.press(view.getByTestId('supplement-day-2026-12-10'));
    expect(view.getByTestId('supplement-history-version').props.children).toContain('3 cápsulas');
    fireEvent.press(view.getByTestId('supplement-day-2026-12-11'));
    expect(view.getByTestId('supplement-history-version').props.children).toContain('2 cápsulas');
    expect(view.getByText('Registrado: 1 cápsula, con tomas sin resolver.')).toBeTruthy();
    expect(paths()).toHaveLength(1);
    expect(mockController.loadDay).not.toHaveBeenCalled();
    expect(mockSheet).toBeNull();
  });
  it('opens the day sheet for the chosen date, scoped to this supplement, and keeps the context on closing', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-calendar')).toBeTruthy());
    fireEvent.press(view.getByTestId('supplement-day-2026-12-11'));
    fireEvent.press(view.getByTestId('supplement-history-open-day'));
    expect(mockSheet).toMatchObject({ date: '2026-12-11', supplementId });
    expect(mockController.watchDay).toHaveBeenCalledWith('2026-12-11');
    act(() => mockSheet!.onClose());
    expect(view.getByTestId('supplement-history-selected')).toBeTruthy();
    expect(view.getByText('Diciembre 2026')).toBeTruthy();
  });
  it('a date of the list opens that date', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-dates')).toBeTruthy());
    fireEvent.press(view.getByTestId('supplement-history-date-2026-12-12'));
    expect(mockSheet).toMatchObject({ date: '2026-12-12', supplementId });
  });
  it('a date after today cannot be selected', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-calendar')).toBeTruthy());
    fireEvent.press(view.getByTestId('supplement-day-2026-12-20'));
    expect(view.queryByTestId('supplement-history-selected')).toBeNull();
  });
  it('navigates months and periods with one read each, and stops at the current month', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    expect(view.getByTestId('supplement-history-next').props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(view.getByTestId('supplement-history-previous'));
    expect(view.getByText('Noviembre 2026')).toBeTruthy();
    await waitFor(() => expect(paths()).toContain(`/api/mobile/v1/supplements/${supplementId}/history?from=2026-11-01&to=2026-11-30`));
    fireEvent.press(view.getByText('12 meses'));
    await waitFor(() => expect(paths()).toContain(`/api/mobile/v1/supplements/${supplementId}/history?from=2025-12-01&to=2026-11-30`));
    expect(paths()).toHaveLength(3);
  });
  it('a late answer for the previous period never paints over the one on screen', async () => {
    let release!: (answer: Answer) => void;
    mockRead.mockImplementation(async options => {
      const range = rangeOf(options.path);
      return range.from === '2026-12-01' ? new Promise<Answer>(resolve => { release = resolve; }) : ok(historyOf({ ...range, days: [] }));
    });
    const view = render(ui());
    await waitFor(() => expect(paths()).toHaveLength(1));
    fireEvent.press(view.getByTestId('supplement-history-previous'));
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    await act(async () => { release(month({ from: '2026-12-01', to: '2026-12-31' })); });
    expect(view.getByText('Noviembre 2026')).toBeTruthy();
    expect(view.queryByTestId('supplement-history-date-2026-12-10')).toBeNull();
    expect(view.getByText('No hay fechas con registros en este período.')).toBeTruthy();
  });
  it('another account (another client) shares nothing with the previous one', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-date-2026-12-10')).toBeTruthy());
    const otherRead = jest.fn(() => new Promise<Answer>(() => undefined));
    mockClient = { read: otherRead } as unknown as MobileApiClient;
    view.rerender(ui());
    expect(view.queryByTestId('supplement-history-summary')).toBeNull();
    expect(view.queryByTestId('supplement-history-date-2026-12-10')).toBeNull();
  });
  it('reads again after a settled supplement write and shows the corrected figures', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-date-2026-12-10')).toBeTruthy());
    serve(range => ok(historyOf({ ...range, days: [dayKinds.complete('2026-12-14')] })));
    act(() => invalidateConfirmedReads(mockClient, '/api/mobile/v1/supplements'));
    await waitFor(() => expect(view.getByTestId('supplement-history-date-2026-12-14')).toBeTruthy());
    expect(view.queryByTestId('supplement-history-date-2026-12-10')).toBeNull();
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('a failed re-read after a write keeps the last figures, says so and retries only the read', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    serve(() => failure);
    act(() => invalidateConfirmedReads(mockClient, '/api/mobile/v1/supplements'));
    await waitFor(() => expect(view.getByText('No pudimos actualizar. Mostramos lo último que cargamos.')).toBeTruthy());
    expect(view.getByTestId('supplement-history-date-2026-12-10')).toBeTruthy();
    serve(month);
    fireEvent.press(view.getByText('Reintentar'));
    await waitFor(() => expect(view.queryByText('No pudimos actualizar. Mostramos lo último que cargamos.')).toBeNull());
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(mockController.recover).not.toHaveBeenCalled();
  });
  it('a first read that fails is unavailable, never an empty history', async () => {
    serve(() => failure);
    const view = render(ui());
    await waitFor(() => expect(view.getByText('No pudimos cargar el historial')).toBeTruthy());
    expect(view.queryByTestId('supplement-history-summary')).toBeNull();
    expect(view.queryByText('No hay fechas con registros en este período.')).toBeNull();
    serve(month);
    fireEvent.press(view.getByTestId('supplement-history-retry'));
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
  });
  it('a denied session shows nothing protected', async () => {
    serve(() => ({ status: 'auth_required', meta: { ...meta, httpStatus: 401, outcome: 'auth_required' } }));
    const view = render(ui());
    await waitFor(() => expect(view.getByText('Necesitás iniciar sesión de nuevo')).toBeTruthy());
    expect(view.queryByTestId('supplement-history-summary')).toBeNull();
  });
  const unauthorized: Answer = { status: 'unauthorized', meta: { ...meta, httpStatus: 401, outcome: 'unauthorized' } };
  const forbidden: Answer = { ...failure, reason: 'server', meta: { ...failure.meta, httpStatus: 403 } };
  it.each([['401', unauthorized], ['403', forbidden]])('a good read followed by %s hides history, identity and schedule', async (_code, denied) => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    serve(() => denied);
    act(() => invalidateConfirmedReads(mockClient, '/api/mobile/v1/supplements'));
    await waitFor(() => expect(view.getByText('Necesitás iniciar sesión de nuevo')).toBeTruthy());
    expect(view.queryByTestId('supplement-history-summary')).toBeNull();
    expect(view.queryByTestId('supplement-history-date-2026-12-10')).toBeNull();
    expect(view.queryByText('Magnesio')).toBeNull();
    expect(view.queryByText('Pauta actual')).toBeNull();
    expect(view.queryByText('Todos los días · 1 toma')).toBeNull();
  });
  it('a denial on one period also hides a period that was read, and still fresh, before it', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-date-2026-12-10')).toBeTruthy());
    serve(() => forbidden);
    fireEvent.press(view.getByTestId('supplement-history-previous'));
    await waitFor(() => expect(view.getByText('Necesitás iniciar sesión de nuevo')).toBeTruthy());
    fireEvent.press(view.getByText('Reintentar'));
    await act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
    expect(confirmedReads(mockClient).get('supplements', scopedReadKey(historyReadKey(supplementId, { from: '2026-12-01', to: '2026-12-31' }), mockToday), async () => forbidden as never).resource.getSnapshot()).not.toHaveProperty('current');
    expect(view.queryByTestId('supplement-history-date-2026-12-10')).toBeNull();
  });
  it('an open day sheet goes away with the authorization', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-calendar')).toBeTruthy());
    fireEvent.press(view.getByTestId('supplement-history-date-2026-12-11'));
    expect(mockSheet).not.toBeNull();
    serve(() => unauthorized);
    act(() => invalidateConfirmedReads(mockClient, '/api/mobile/v1/supplements'));
    await waitFor(() => expect(view.getByText('Necesitás iniciar sesión de nuevo')).toBeTruthy());
    mockSheet = null;
    view.rerender(ui());
    expect(mockSheet).toBeNull();
  });
  it('a catalogue denied by the controller hides a history that was still on screen', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    mockState = ready({ load: 'denied', catalog: null });
    view.rerender(ui());
    expect(view.getByText('Necesitás iniciar sesión de nuevo')).toBeTruthy();
    expect(view.queryByTestId('supplement-history-summary')).toBeNull();
    expect(view.queryByText('Magnesio')).toBeNull();
  });
  it('after signing in again, «Reintentar» reads catalogue and history and shows them', async () => {
    serve(() => unauthorized);
    mockState = ready({ load: 'denied', catalog: null });
    const view = render(ui());
    await waitFor(() => expect(view.getByText('Necesitás iniciar sesión de nuevo')).toBeTruthy());
    serve(month);
    fireEvent.press(view.getByText('Reintentar'));
    expect(mockController.load).toHaveBeenCalledTimes(1);
    mockState = ready();
    view.rerender(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    expect(view.getByText('Magnesio')).toBeTruthy();
  });
  it('an answer of the previous account that arrives after the switch is never painted', async () => {
    let release!: (answer: Answer) => void;
    mockRead.mockImplementation(() => new Promise<Answer>(resolve => { release = resolve; }));
    mockState = ready({ catalog: null, load: 'loading' });
    const view = render(ui());
    await waitFor(() => expect(paths()).toHaveLength(1));
    mockClient = { read: jest.fn(() => new Promise<Answer>(() => undefined)) } as unknown as MobileApiClient;
    view.rerender(ui());
    await act(async () => { release(month({ from: '2026-12-01', to: '2026-12-31' })); });
    expect(view.queryByTestId('supplement-history-summary')).toBeNull();
    expect(view.queryByText('Magnesio')).toBeNull();
  });
  it('a supplement the server no longer has shows no stale history, and leads back to the list', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    serve(() => notFound);
    act(() => invalidateConfirmedReads(mockClient, '/api/mobile/v1/supplements'));
    await waitFor(() => expect(view.getByText('Este suplemento ya no está')).toBeTruthy());
    expect(view.queryByTestId('supplement-history-summary')).toBeNull();
    fireEvent.press(view.getByText('Volver a la lista'));
    expect(mockDismissTo).toHaveBeenCalledWith('/nutrition/supplements');
  });
  it('a supplement deleted from Configuración is gone as soon as the catalogue says so', async () => {
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    mockState = ready({ catalog: { ...catalog, supplements: [{ ...supplement, id: secondId }] } });
    view.rerender(ui());
    expect(view.getByText('Este suplemento ya no está')).toBeTruthy();
  });
  it('an archived supplement keeps its history and its way to Configuración', async () => {
    mockState = ready({ catalog: { ...catalog, supplements: [{ ...supplement, archivedAt: '2026-12-10T00:00:00Z' }] } });
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    expect(view.getByText('Archivado. Su historial sigue acá.')).toBeTruthy();
    expect(view.getByText('Última pauta')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-history-manage'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/nutrition/supplements/[id]/manage', params: { id: supplementId } });
  });
  it('a catalogue that could not load does not hide the history', async () => {
    mockState = ready({ catalog: null, load: 'error' });
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
    expect(view.getByText('Magnesio')).toBeTruthy();
    expect(view.getByText('No pudimos cargar la pauta actual.')).toBeTruthy();
  });
  it('an unresolved write stays visible here and «Comprobar» goes through the controller', async () => {
    mockState = ready({ write: 'uncertain', notice: { kind: 'info', message: 'No sabemos si se guardó.' } });
    const view = render(ui());
    fireEvent.press(view.getByTestId('supplement-recover'));
    expect(mockController.recover).toHaveBeenCalledTimes(1);
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('pages a long list of dates locally', async () => {
    const days = Array.from({ length: 45 }, (_, i) => dayKinds.complete(new Date(Date.UTC(2026, 9, 20 + i)).toISOString().slice(0, 10)));
    serve(range => ok(historyOf({ ...range, days: days.filter(d => d.date >= range.from && d.date <= range.to) })));
    const view = render(ui());
    fireEvent.press(view.getByText('3 meses'));
    await waitFor(() => expect(view.getByTestId('supplement-history-more')).toBeTruthy());
    expect(view.getAllByTestId(/^supplement-history-date-/)).toHaveLength(30);
    const reads = paths().length;
    fireEvent.press(view.getByTestId('supplement-history-more'));
    expect(view.getAllByTestId(/^supplement-history-date-/)).toHaveLength(45);
    expect(paths()).toHaveLength(reads);
  });
  it('takes «hoy» from the server, not from the phone clock', async () => {
    mockState = ready({ catalog: { ...catalog, today: '2026-12-14' } });
    serve(range => ok(historyOf({ ...range, today: '2026-12-14' })));
    const view = render(ui());
    await waitFor(() => expect(view.getByLabelText('Lunes, 14 de diciembre, hoy. Sin registrar')).toBeTruthy());
    expect(view.getByLabelText('Martes, 15 de diciembre. Todavía no llegó')).toBeTruthy();
  });
  describe('pauta', () => {
    const withVersions = (ranges: [string, string | null][], archivedAt: string | null = null) => {
      mockState = ready({ catalog: { ...catalog, supplements: [{ ...supplement, archivedAt, versions: ranges.map(([effectiveFrom, effectiveTo], i) => ({ ...version, id: `52200000-0000-4000-8000-00000000010${i}`, effectiveFrom, effectiveTo })) }] } });
      return render(ui());
    };
    it('alta futura: se llama próxima y dice cuándo empieza, nunca actual', () => {
      const view = withVersions([['2026-12-20', null]]);
      expect(view.getByText('Próxima pauta')).toBeTruthy();
      expect(view.getByText('Empieza el 20/12/2026. Hoy no tiene pauta vigente.')).toBeTruthy();
      expect(view.queryByText('Pauta actual')).toBeNull();
    });
    it('cambio programado: la vigente y la próxima, cada una con su fecha', () => {
      const view = withVersions([['2026-11-01', '2026-12-20'], ['2026-12-20', null]]);
      expect(view.getByText('Pauta actual')).toBeTruthy();
      expect(view.getByText('Rige desde el 01/11/2026 hasta el 19/12/2026 inclusive.')).toBeTruthy();
      expect(view.getByText('Próxima pauta, desde el 20/12/2026')).toBeTruthy();
    });
    it('vencida sin reemplazo: sin pauta vigente', () => {
      const view = withVersions([['2026-11-01', '2026-12-01']]);
      expect(view.getByText('Sin pauta vigente')).toBeTruthy();
      expect(view.getByText('La última rigió del 01/11/2026 al 30/11/2026.')).toBeTruthy();
      expect(view.queryByText('Pauta actual')).toBeNull();
    });
    it('archivado: última pauta, con las fechas en que rigió', () => {
      const view = withVersions([['2026-11-01', '2026-12-10']], '2026-12-10T12:00:00Z');
      expect(view.getByText('Última pauta')).toBeTruthy();
      expect(view.getByText('Rigió del 01/11/2026 al 09/12/2026.')).toBeTruthy();
    });
    it('restaurado para mañana: sigue la vigente y se anuncia la que viene', () => {
      const view = withVersions([['2026-11-01', '2026-12-16'], ['2026-12-16', null]]);
      expect(view.getByText('Pauta actual')).toBeTruthy();
      expect(view.getByText('Próxima pauta, desde el 16/12/2026')).toBeTruthy();
    });
  });
  describe('navegación y hoy', () => {
    it('pasar a 12 meses cerca del límite inferior lee una ventana válida, nunca una anterior a 2000', async () => {
      mockToday = '2000-02-15';
      mockState = ready({ catalog: { ...catalog, today: '2000-02-15' } });
      serve(range => ok(historyOf({ ...range, today: '2000-02-15', versions: [] })));
      const view = render(ui());
      await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
      fireEvent.press(view.getByTestId('supplement-history-previous'));
      expect(view.getByText('Enero 2000')).toBeTruthy();
      expect(view.getByTestId('supplement-history-previous').props.accessibilityState).toMatchObject({ disabled: true });
      fireEvent.press(view.getByText('3 meses'));
      fireEvent.press(view.getByText('12 meses'));
      await waitFor(() => expect(view.getByTestId('supplement-history-period')).toBeTruthy());
      expect(paths().every(path => rangeOf(path).from >= '2000-01-01')).toBe(true);
      expect(view.queryByText('No pudimos cargar el historial')).toBeNull();
    });
    it('cambiar de duración conserva el mes elegido cuando la ventana es válida', async () => {
      const view = render(ui());
      await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
      fireEvent.press(view.getByTestId('supplement-history-previous'));
      fireEvent.press(view.getByText('3 meses'));
      await waitFor(() => expect(paths()).toContain(`/api/mobile/v1/supplements/${supplementId}/history?from=2026-09-01&to=2026-11-30`));
      fireEvent.press(view.getByText('Mes'));
      expect(view.getByText('Noviembre 2026')).toBeTruthy();
    });
    it('con el reloj del teléfono en enero y el servidor en diciembre, termina mostrando diciembre', async () => {
      mockToday = '2027-01-01';
      mockState = ready({ catalog: null, load: 'loading' });
      serve(range => ok(historyOf({ ...range, today: '2026-12-31', days: range.from === '2026-12-01' ? [dayKinds.complete('2026-12-10')] : [] })));
      const view = render(ui());
      await waitFor(() => expect(view.getByTestId('supplement-history-date-2026-12-10')).toBeTruthy());
      expect(view.getByText('Diciembre 2026')).toBeTruthy();
      expect(view.getByLabelText('Jueves, 31 de diciembre, hoy. Sin registrar')).toBeTruthy();
    });
    it('cuando el servidor confirma el mes siguiente, la ficha sin mes elegido pasa a ese mes', async () => {
      const view = render(ui());
      await waitFor(() => expect(view.getByTestId('supplement-history-summary')).toBeTruthy());
      serve(range => ok(historyOf({ ...range, today: '2027-01-02' })));
      mockState = ready({ catalog: { ...catalog, today: '2027-01-02' } });
      view.rerender(ui());
      await waitFor(() => expect(view.getByText('Enero 2027')).toBeTruthy());
      await waitFor(() => expect(paths()).toContain(`/api/mobile/v1/supplements/${supplementId}/history?from=2027-01-01&to=2027-01-31`));
    });
    it('un día que ya llegó y no vino en la lectura no se presenta como futuro', async () => {
      serve(range => ok(historyOf({ ...range, today: '2026-12-14' })));
      const view = render(ui());
      await waitFor(() => expect(view.getByLabelText('Martes, 15 de diciembre, hoy. Sin lectura de ese día')).toBeTruthy());
      expect(view.getByLabelText('Miércoles, 16 de diciembre. Todavía no llegó')).toBeTruthy();
    });
  });
  it('with large text the month is a list of days instead of a grid', async () => {
    mockFontScale = 1.6;
    const view = render(ui());
    await waitFor(() => expect(view.getByTestId('supplement-calendar-list')).toBeTruthy());
    expect(view.queryByTestId('supplement-calendar')).toBeNull();
  });
});
