import { fireEvent, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { OwnlevelThemeProvider } from '@/design-system';
import type { SupplementState } from './controller';
import { SupplementCreateScreen, SupplementDetailScreen, SupplementScheduleScreen, SupplementsListScreen } from './screens';
import { catalog, foodId, secondId, supplement, supplementId } from './fixture.test-helper';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
let mockState: SupplementState;
const mockController = { submit: jest.fn(), recover: jest.fn(), load: jest.fn(), dismissNotice: jest.fn() };
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams, useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack }) }));
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: null }) }));
jest.mock('./provider', () => ({ useSupplements: () => ({ controller: mockController, state: mockState }) }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  initialWindowMetrics: { frame: { x: 0, y: 0, width: 402, height: 874 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } },
}));

const ready = (patch: Partial<SupplementState> = {}): SupplementState => ({ load: 'ready', catalog, write: 'idle', intent: null, notice: null, completed: null, ...patch });
const show = (ui: React.ReactElement) => render(<OwnlevelThemeProvider initialMode="light">{ui}</OwnlevelThemeProvider>);
const second = { ...supplement, id: secondId, name: 'Zinc', sortOrder: 1 };
const archivedOne = { ...supplement, id: '52200000-0000-4000-8000-000000000003', name: 'Vieja', archivedAt: '2026-12-10T00:00:00Z' };

beforeEach(() => { jest.clearAllMocks(); mockParams = { id: supplementId }; mockState = ready(); });

describe('Mis suplementos', () => {
  it('shows loading, then unavailable with retry: never the empty state', () => {
    mockState = { ...ready(), load: 'loading', catalog: null };
    const view = show(<SupplementsListScreen />);
    expect(view.getByText('Cargando suplementos')).toBeTruthy();
    view.unmount();
    mockState = { ...ready(), load: 'error', catalog: null };
    const failed = show(<SupplementsListScreen />);
    expect(failed.getByText(/No pudimos cargar tus suplementos/)).toBeTruthy();
    expect(failed.queryByText('Todavía no cargaste suplementos')).toBeNull();
    fireEvent.press(failed.getByText('Reintentar'));
    expect(mockController.load).toHaveBeenCalledTimes(1);
  });
  it('a real empty catalogue offers «Crear suplemento»', () => {
    mockState = ready({ catalog: { ...catalog, supplements: [] } });
    const view = show(<SupplementsListScreen />);
    expect(view.getByText('Todavía no cargaste suplementos')).toBeTruthy();
    fireEvent.press(view.getByText('Crear suplemento'));
    expect(mockPush).toHaveBeenCalledWith('/nutrition/supplements/new');
  });
  it('lists active supplements in order and archived ones apart; rows open the detail', () => {
    mockState = ready({ catalog: { ...catalog, supplements: [second, archivedOne, supplement] } });
    const view = show(<SupplementsListScreen />);
    expect(view.getByText('Activos')).toBeTruthy();
    expect(view.getByText('Archivados')).toBeTruthy();
    const names = view.getAllByText(/^(Magnesio|Zinc|Vieja)$/).map(n => n.props.children);
    expect(names).toEqual(['Magnesio', 'Zinc', 'Vieja']);
    expect(view.getAllByText('Todos los días · 1 toma').length).toBeGreaterThan(0);
    fireEvent.press(view.getByText('Zinc'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/nutrition/supplements/[id]', params: { id: secondId } });
  });
  it('reorders with explicit controls and saves the full order against the current revision', () => {
    mockState = ready({ catalog: { ...catalog, supplements: [supplement, second, archivedOne] } });
    const view = show(<SupplementsListScreen />);
    fireEvent.press(view.getByText('Cambiar el orden'));
    fireEvent.press(view.getByLabelText('Bajar Magnesio'));
    fireEvent.press(view.getByTestId('supplement-save-order'));
    expect(mockController.submit).toHaveBeenCalledWith({ operation: 'reorder', order: [secondId, supplementId, archivedOne.id], expectedOrderRevision: catalog.orderRevision });
  });
  it('an unresolved write shows «Comprobar», which resends through the controller', () => {
    mockState = ready({ write: 'uncertain', notice: { kind: 'info', message: 'No sabemos si se guardó.' } });
    const view = show(<SupplementsListScreen />);
    fireEvent.press(view.getByTestId('supplement-recover'));
    expect(mockController.recover).toHaveBeenCalledTimes(1);
  });
});

describe('Crear suplemento', () => {
  it('does not send an invalid form and explains why', () => {
    const view = show(<SupplementCreateScreen />);
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(view.getByText(/El nombre tiene que tener entre 1 y 80/)).toBeTruthy();
  });
  it('sends one create with the schedule, starting today by default', () => {
    const view = show(<SupplementCreateScreen />);
    fireEvent.changeText(view.getByLabelText('Nombre'), '  Creatina ');
    fireEvent.press(view.getByLabelText('Cápsula'));
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledTimes(1);
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({
      operation: 'create', name: 'Creatina', iconKey: 'capsule', effectiveFrom: '2026-12-15',
      schedule: expect.objectContaining({ frequency: 'daily', unit: 'capsule', nutrition: null, slots: [expect.objectContaining({ slotKey: null, moment: 'morning', dose: 1 })] }),
    }));
  });
  it('can start tomorrow and rejects a bad dose', () => {
    const view = show(<SupplementCreateScreen />);
    fireEvent.changeText(view.getByLabelText('Nombre'), 'Zinc');
    fireEvent.press(view.getAllByText('Mañana')[0]);
    fireEvent.changeText(view.getByLabelText('Cantidad'), '0');
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(view.getByText(/mayor que cero/)).toBeTruthy();
    fireEvent.changeText(view.getByLabelText('Cantidad'), '1,5');
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ effectiveFrom: '2026-12-16' }));
  });
  it('is blocked while a write is in flight', () => {
    mockState = ready({ write: 'pending' });
    const view = show(<SupplementCreateScreen />);
    fireEvent.changeText(view.getByLabelText('Nombre'), 'Zinc');
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
});

describe('Detalle', () => {
  it('shows the schedule and archives with the revision the user saw', () => {
    const view = show(<SupplementDetailScreen />);
    expect(view.getByText('Magnesio')).toBeTruthy();
    expect(view.getByText('2 cápsulas')).toBeTruthy();
    expect(view.getByText(/1 cápsula = 500 mg/)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-archive'));
    expect(mockController.submit).toHaveBeenCalledWith({ operation: 'archive', supplementId, expectedUpdatedAt: supplement.updatedAt });
  });
  it('an archived supplement restores and cannot change its schedule', () => {
    mockState = ready({ catalog: { ...catalog, supplements: [{ ...supplement, archivedAt: '2026-12-10T00:00:00Z' }] } });
    const view = show(<SupplementDetailScreen />);
    expect(view.queryByTestId('supplement-change-schedule')).toBeNull();
    fireEvent.press(view.getByText('Restaurar'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ operation: 'restore', supplementId }));
  });
  it('permanent delete is separate and needs two explicit confirmations, then sends the name', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const view = show(<SupplementDetailScreen />);
    fireEvent.press(view.getByTestId('supplement-delete'));
    expect(mockController.submit).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId('supplement-delete-confirm'));
    expect(mockController.submit).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2]!;
    buttons.find(b => b.style === 'destructive')!.onPress!();
    expect(mockController.submit).toHaveBeenCalledWith({ operation: 'delete', supplementId, expectedUpdatedAt: supplement.updatedAt, confirmation: 'Magnesio' });
    alert.mockRestore();
  });
  it('a supplement that no longer exists says so (terminal), not «loading»', () => {
    mockParams = { id: secondId };
    const view = show(<SupplementDetailScreen />);
    expect(view.getByText('Este suplemento ya no está')).toBeTruthy();
  });
});

describe('Cambiar pauta', () => {
  it('starts tomorrow, keeps slot keys and sends an explicit nutrition decision', () => {
    const view = show(<SupplementScheduleScreen />);
    fireEvent.changeText(view.getByLabelText('Cantidad'), '3');
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledWith({
      operation: 'schedule', supplementId, expectedUpdatedAt: supplement.updatedAt, effectiveFrom: '2026-12-16',
      schedule: expect.objectContaining({ unit: 'capsule', equivalence: { quantity: 500, unit: 'mg' }, nutrition: null,
        slots: [{ slotKey: supplement.versions[0].slots[0].slotKey, moment: 'morning', localTime: '08:30', dose: 3 }] }),
    });
  });
  it('keeping the linked food is offered only with the previous link, and the unit change blocks it', () => {
    const food = { foodId, name: 'Creatina', servingQuantity: 5, servingUnit: 'g', calories: 10, proteinG: null, carbsG: null, fatG: null, precision: null, version: 'b'.repeat(64) };
    const linked = { ...supplement, versions: [{ ...supplement.versions[0], nutrition: { food, quantityPerUnit: 1.5 } }] };
    mockState = ready({ catalog: { ...catalog, supplements: [linked] } });
    const view = show(<SupplementScheduleScreen />);
    expect(view.getByText('Conservar')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ schedule: expect.objectContaining({ nutrition: { keep: true } }) }));
    mockController.submit.mockClear();
    fireEvent.press(view.getByLabelText('Comprimidos'));
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(view.getByText(/Cambiaste la unidad/)).toBeTruthy();
  });
  it('an archived supplement cannot change its schedule', () => {
    mockState = ready({ catalog: { ...catalog, supplements: [{ ...supplement, archivedAt: '2026-12-10T00:00:00Z' }] } });
    const view = show(<SupplementScheduleScreen />);
    expect(view.getByText('No se puede cambiar la pauta')).toBeTruthy();
  });
});
