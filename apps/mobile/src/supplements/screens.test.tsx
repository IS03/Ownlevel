import { act, fireEvent, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { SUPPLEMENT_ICON_KEYS, type SupplementVersion } from '@/api/supplements';
import { OwnlevelThemeProvider } from '@/design-system';
import { iconRows } from './icon-picker';
import type { SupplementState } from './controller';
import { SupplementCreateScreen, SupplementDetailScreen, SupplementEditScreen, SupplementScheduleScreen, SupplementsListScreen } from './screens';
import { catalog, foodId, secondId, supplement, supplementId } from './fixture.test-helper';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockDismissTo = jest.fn();
const mockSetSupplementAlert = jest.fn();
const mockRequestPermission = jest.fn();
let mockSupplementAlerts: Record<string, boolean> = {};
let mockParams: Record<string, string> = {};
let mockState: SupplementState;
const mockController = { submit: jest.fn(), recover: jest.fn(), load: jest.fn(), refresh: jest.fn(), dismissNotice: jest.fn() };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams, useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack, dismissTo: mockDismissTo }),
  useFocusEffect: (callback: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(callback, [callback]),
}));
jest.mock('@/api', () => ({ useMobileApi: () => ({ client: null }) }));
jest.mock('./provider', () => ({ useSupplements: () => ({ controller: mockController, state: mockState }) }));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: { user: { id: 'owner' } } }) }));
jest.mock('@/notices/notice-preferences', () => ({ useNoticePreferences: () => ({ ready: true, preferences: { supplementAlerts: mockSupplementAlerts }, store: { setSupplementAlert: mockSetSupplementAlert } }) }));
jest.mock('@/training/session-rest-alert-option', () => ({ useRestAlertPermission: () => ({ request: mockRequestPermission }) }));
// ExpoUI's native menu renders outside the RN test tree. Expose its choices here so controller paths remain testable.
jest.mock('./choice-menu', () => {
  const { View, Text, Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ChoiceMenu: ({ label, choices, onChange }: { label: string; choices: { value: string; label: string }[]; onChange: (value: string) => void }) =>
    <View testID={`supplement-menu-${label}`}><Text>{label}</Text>{choices.map(choice =>
      <Pressable key={choice.value} testID={`supplement-choice-${label}-${choice.value}`} onPress={() => onChange(choice.value)} accessibilityLabel={`${label}: ${choice.label}`}><Text>{choice.label}</Text></Pressable>)}</View> };
});
jest.mock('./native-date', () => {
  const { TextInput, Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { parseDisplayDate, formatDisplayDate } = jest.requireActual<typeof import('./model')>('./model');
  return { NativeDate: ({ value, onChange, onClose }: { value: string; onChange: (date: string) => void; onClose: () => void }) => <>
    <TextInput accessibilityLabel="Otra fecha" defaultValue={formatDisplayDate(value)} onChangeText={text => onChange(parseDisplayDate(text) ?? '')} />
    <Pressable onPress={onClose}><Text>Elegir fecha</Text></Pressable>
  </> };
});
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  initialWindowMetrics: { frame: { x: 0, y: 0, width: 402, height: 874 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } },
}));

const ready = (patch: Partial<SupplementState> = {}): SupplementState => ({ load: 'ready', catalog, days: {}, write: 'idle', intent: null, notice: null, completed: null, ...patch });
const show = (ui: React.ReactElement) => render(<OwnlevelThemeProvider initialMode="light">{ui}</OwnlevelThemeProvider>);
const second = { ...supplement, id: secondId, name: 'Zinc', sortOrder: 1 };
const archivedOne = { ...supplement, id: '52200000-0000-4000-8000-000000000003', name: 'Vieja', archivedAt: '2026-12-10T00:00:00Z' };

beforeEach(() => { jest.clearAllMocks(); mockParams = { id: supplementId }; mockState = ready(); mockSupplementAlerts = {}; });

describe('Mis suplementos', () => {
  it('shows loading, then unavailable with retry: never the empty state', () => {
    mockState = { ...ready(), load: 'loading', catalog: null };
    const view = show(<SupplementsListScreen />);
    expect(view.getByLabelText('Cargando suplementos')).toBeTruthy();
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
    expect(view.getByText('Tus suplementos')).toBeTruthy();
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
    expect(mockController.submit).toHaveBeenCalledWith({ operation: 'reorder', order: [secondId, supplementId, archivedOne.id], expectedOrderRevision: catalog.orderRevision }, expect.any(String));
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
    expect(view.getByTestId('fixed-form-footer')).toBeTruthy();
    expect(view.queryByLabelText('Cápsula')).toBeNull();
    fireEvent.press(view.getByLabelText('Elegir ícono'));
    expect(view.getByLabelText('Cápsula')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(view.getByText(/El nombre tiene que tener entre 1 y 80/)).toBeTruthy();
  });
  it('sends one create with the schedule, starting today by default', () => {
    const view = show(<SupplementCreateScreen />);
    fireEvent.changeText(view.getByLabelText('Nombre'), '  Creatina ');
    fireEvent.press(view.getByLabelText('Elegir ícono'));
    fireEvent.press(view.getByLabelText('Cápsula'));
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledTimes(1);
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({
      operation: 'create', name: 'Creatina', iconKey: 'capsule', effectiveFrom: '2026-12-15',
      schedule: expect.objectContaining({ frequency: 'daily', unit: 'capsule', nutrition: null, slots: [expect.objectContaining({ slotKey: null, moment: 'morning', dose: 1 })] }),
    }), expect.any(String));
  });
  it('− and + move the dose of their own take, and the total follows', () => {
    const view = show(<SupplementCreateScreen />);
    fireEvent.press(view.getByLabelText('Agregar toma'));
    fireEvent.press(view.getByLabelText('Sumar cantidad de la toma 2'));
    expect(view.getAllByLabelText('Cantidad').map(input => input.props.value)).toEqual(['1', '2']);
    expect(view.getByText('2 tomas · 3 cápsulas en total')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Restar cantidad de la toma 1'));
    expect(view.getAllByLabelText('Cantidad')[0].props.value).toBe('0,01');
    expect(view.getByLabelText('Restar cantidad de la toma 1').props.accessibilityState).toMatchObject({ disabled: true });
  });
  it('can start tomorrow and rejects a bad dose', () => {
    const view = show(<SupplementCreateScreen />);
    fireEvent.changeText(view.getByLabelText('Nombre'), 'Zinc');
    fireEvent.press(view.getByTestId('supplement-choice-Empieza-tomorrow'));
    fireEvent.changeText(view.getByLabelText('Cantidad'), '0');
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(view.getByText(/mayor que cero/)).toBeTruthy();
    fireEvent.changeText(view.getByLabelText('Cantidad'), '1,5');
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ effectiveFrom: '2026-12-16' }), expect.any(String));
  });
  it('is blocked while a write is in flight', () => {
    mockState = ready({ write: 'pending' });
    const view = show(<SupplementCreateScreen />);
    fireEvent.changeText(view.getByLabelText('Nombre'), 'Zinc');
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
});

describe('guardado en el botón (#806)', () => {
  const press = () => {
    const view = show(<SupplementCreateScreen />);
    fireEvent.changeText(view.getByLabelText('Nombre'), 'Zinc');
    fireEvent.press(view.getByTestId('supplement-save'));
    const origin = mockController.submit.mock.calls[0][1] as string;
    const settle = (patch: Partial<SupplementState>) => {
      mockState = ready(patch);
      view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementCreateScreen /></OwnlevelThemeProvider>);
    };
    return { view, origin, settle };
  };
  it('shows the save running and, only once the server confirmed it, the check', () => {
    const { view, origin, settle } = press();
    settle({ write: 'pending' });
    expect(view.getByLabelText('Guardando').props.accessibilityState.busy).toBe(true);
    settle({ completed: { seq: 1, operation: 'create', supplementId, origin, date: null, nutritionTouched: false, operationId: null } });
    expect(view.getByLabelText('Guardado')).toBeTruthy();
  });
  it('comes back as an error when the save was refused', () => {
    const { view, settle } = press();
    settle({ write: 'pending' });
    settle({ notice: { kind: 'error', message: 'Ya tenés un suplemento con ese nombre.' } });
    expect(view.getByTestId('supplement-save').props.accessibilityHint).toBe('Ya tenés un suplemento con ese nombre.');
  });
  it('an unknown result is neither done nor an error: it keeps «Comprobar»', () => {
    const { view, settle } = press();
    settle({ write: 'pending' });
    settle({ write: 'uncertain', notice: { kind: 'info', message: 'No sabemos si se guardó.' } });
    expect(view.getByTestId('supplement-save').props.accessibilityHint).toBeUndefined();
    expect(view.queryByLabelText('Guardado')).toBeNull();
    expect(view.getByTestId('supplement-recover')).toBeTruthy();
  });
  it('a write of another screen does not move this button', () => {
    mockState = ready({ write: 'pending' });
    const view = show(<SupplementCreateScreen />);
    expect(view.queryByLabelText('Guardando')).toBeNull();
    expect(view.getByTestId('supplement-save').props.accessibilityState.disabled).toBe(true);
  });
});

describe('secciones opcionales del formulario (#801)', () => {
  it('start closed when empty, with their summary on the row, and open on tap', () => {
    const view = show(<SupplementCreateScreen />);
    expect(view.queryByTestId('supplement-equivalence-section')).toBeNull();
    fireEvent.press(view.getByText('Más opciones'));
    expect(view.getByLabelText('Equivalencia, Sin equivalencia').props.accessibilityState.expanded).toBe(false);
    expect(view.getByLabelText('Alimento vinculado, Sin alimento').props.accessibilityState.expanded).toBe(false);
    expect(view.queryByText('Agregar equivalencia')).toBeNull();
    expect(view.queryByText('Elegir alimento')).toBeNull();
    fireEvent.press(view.getByTestId('supplement-equivalence-section'));
    fireEvent.press(view.getByTestId('supplement-nutrition-section'));
    expect(view.getByText('Agregar equivalencia')).toBeTruthy();
    expect(view.getByText('Elegir alimento')).toBeTruthy();
  });
  it('start open when they hold a value; closed again they show it and still send it', () => {
    const view = show(<SupplementScheduleScreen />);
    fireEvent.press(view.getByText('Más opciones'));
    expect(view.getByLabelText('1 cápsula equivale a').props.value).toBe('500');
    fireEvent.press(view.getByTestId('supplement-equivalence-section'));
    expect(view.queryByLabelText('1 cápsula equivale a')).toBeNull();
    expect(view.getByLabelText('Equivalencia, 1 cápsula = 500 mg')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ schedule: expect.objectContaining({ equivalence: { quantity: 500, unit: 'mg' } }) }), expect.any(String));
  });
  it('turning the equivalence off inside the section does not fold it under the user', () => {
    const view = show(<SupplementScheduleScreen />);
    fireEvent.press(view.getByText('Más opciones'));
    fireEvent.press(view.getByText('Agregar equivalencia'));
    expect(view.getByTestId('supplement-equivalence-section').props.accessibilityState.expanded).toBe(true);
  });
  it('a validation error opens a section the user had closed', () => {
    const view = show(<SupplementCreateScreen />);
    fireEvent.changeText(view.getByLabelText('Nombre'), 'Zinc');
    fireEvent.press(view.getByText('Más opciones'));
    fireEvent.press(view.getByTestId('supplement-equivalence-section'));
    fireEvent.press(view.getByText('Agregar equivalencia'));
    fireEvent.press(view.getByTestId('supplement-equivalence-section'));
    expect(view.getByLabelText('Equivalencia, Falta la cantidad')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(view.getByTestId('supplement-equivalence-section').props.accessibilityState.expanded).toBe(true);
    expect(view.getByText(/mayor que cero/)).toBeTruthy();
  });
});

describe('grilla de íconos (#801)', () => {
  it.each([[370, [7, 6]], [343, [5, 4, 4]], [0, [7, 6]], [720, [13]]])('at %i pt splits the 13 icons into balanced rows %j', (width, sizes) => {
    const rows = iconRows(SUPPLEMENT_ICON_KEYS, width);
    expect(rows.map(row => row.length)).toEqual(sizes);
    expect(rows.flat()).toEqual([...SUPPLEMENT_ICON_KEYS]);
  });
});

describe('Detalle', () => {
  it('Avisarme is local, off by default, and asks permission only on the first opt-in', () => {
    const view = show(<SupplementDetailScreen />);
    const toggle = view.getByLabelText('Avisarme');
    expect(toggle.props.value).toBe(false);
    fireEvent(toggle, 'valueChange', true);
    expect(mockSetSupplementAlert).toHaveBeenCalledWith(supplementId, true);
    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
    mockSupplementAlerts = { [secondId]: true };
    view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementDetailScreen /></OwnlevelThemeProvider>);
    fireEvent(view.getByLabelText('Avisarme'), 'valueChange', true);
    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
  });
  it('shows the schedule and archives with the revision the user saw', () => {
    const view = show(<SupplementDetailScreen />);
    expect(view.getByText('Magnesio')).toBeTruthy();
    expect(view.getByText('2 cápsulas')).toBeTruthy();
    expect(view.getByText(/1 cápsula = 500 mg/)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-archive'));
    expect(mockController.submit).toHaveBeenCalledWith({ operation: 'archive', supplementId, expectedUpdatedAt: supplement.updatedAt }, expect.any(String));
  });
  it('an archived supplement restores and cannot change its schedule', () => {
    mockState = ready({ catalog: { ...catalog, supplements: [{ ...supplement, archivedAt: '2026-12-10T00:00:00Z' }] } });
    const view = show(<SupplementDetailScreen />);
    expect(view.queryByTestId('supplement-change-schedule')).toBeNull();
    fireEvent.press(view.getByText('Restaurar'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ operation: 'restore', supplementId }), expect.any(String));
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
    expect(mockController.submit).toHaveBeenCalledWith({ operation: 'delete', supplementId, expectedUpdatedAt: supplement.updatedAt, confirmation: 'Magnesio' }, expect.any(String));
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
    }, expect.any(String));
  });
  it('keeping the linked food is offered only with the previous link, and the unit change blocks it', () => {
    const food = { foodId, name: 'Creatina', servingQuantity: 5, servingUnit: 'g', calories: 10, proteinG: null, carbsG: null, fatG: null, precision: null, version: 'b'.repeat(64) };
    const linked = { ...supplement, versions: [{ ...supplement.versions[0], nutrition: { food, quantityPerUnit: 1.5 } }] };
    mockState = ready({ catalog: { ...catalog, supplements: [linked] } });
    const view = show(<SupplementScheduleScreen />);
    fireEvent.press(view.getByText('Más opciones'));
    expect(view.getByText('Conservar')).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ schedule: expect.objectContaining({ nutrition: { keep: true } }) }), expect.any(String));
    mockController.submit.mockClear();
    fireEvent.press(view.getByTestId('supplement-choice-Unidad-tablet'));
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

// ---------------------------------------------------------------- review of #783 (points 3, 4 and 5)

const show2 = (ui: React.ReactElement) => show(ui);
const food = (name: string, servingUnit = 'g') => ({ foodId, name, servingQuantity: 5, servingUnit, calories: 10, proteinG: null, carbsG: null, fatG: null, precision: null, version: 'b'.repeat(64) });
const futureVersion = (patch: Partial<SupplementVersion> = {}): SupplementVersion => ({
  ...supplement.versions[0], id: '52200000-0000-4000-8000-0000000000b9', effectiveFrom: '2026-12-20', ...patch,
});
const withFuture = (future: SupplementVersion, current: Partial<SupplementVersion> = {}) => ({
  ...supplement, versions: [{ ...supplement.versions[0], effectiveTo: '2026-12-20', ...current }, future],
});

describe('stale data is marked and never written from', () => {
  it('a failed refresh keeps the last catalogue visible, says so, and blocks every write', () => {
    mockState = ready({ load: 'error' });
    const view = show2(<SupplementsListScreen />);
    expect(view.getByText('Magnesio')).toBeTruthy();
    expect(view.getByText(/No pudimos actualizar/)).toBeTruthy();
    expect(view.getByTestId('supplement-create').props.accessibilityState.disabled).toBe(true);
    fireEvent.press(view.getByTestId('supplement-refresh'));
    expect(mockController.load).toHaveBeenCalledTimes(1);
  });
  it('a cached EMPTY catalogue with a failed refresh is marked too, and cannot create', () => {
    mockState = ready({ load: 'error', catalog: { ...catalog, supplements: [] } });
    const view = show2(<SupplementsListScreen />);
    expect(view.getByText(/No pudimos actualizar/)).toBeTruthy();
    expect(view.getByTestId('supplement-create').props.accessibilityState.disabled).toBe(true);
  });
  it('detail actions are blocked on a stale catalogue', () => {
    mockState = ready({ load: 'denied' });
    const view = show2(<SupplementDetailScreen />);
    expect(view.getByText(/iniciar sesión de nuevo/)).toBeTruthy();
    expect(view.getByTestId('supplement-archive').props.accessibilityState.disabled).toBe(true);
    fireEvent.press(view.getByTestId('supplement-archive'));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('revalidates the catalogue when the screen gains focus', () => {
    show2(<SupplementsListScreen />);
    expect(mockController.refresh).toHaveBeenCalled();
  });
});

describe('frozen preconditions: a refresh never silently rebases a draft', () => {
  it('edit: a catalogue that changed after the form opened blocks saving until the user reviews, then saves against the NEW revision', () => {
    const view = show2(<SupplementEditScreen />);
    fireEvent.changeText(view.getByLabelText('Nombre'), 'Mi nombre');
    const changed = { ...supplement, name: 'Cambiado por otro', updatedAt: '2026-12-15T12:00:00.000000Z' };
    mockState = ready({ catalog: { ...catalog, supplements: [changed] } });
    view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementEditScreen /></OwnlevelThemeProvider>);
    expect(view.getByText(/cambió mientras lo editabas/)).toBeTruthy();
    expect(view.getByTestId('supplement-save').props.accessibilityState.disabled).toBe(true);
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId('supplement-review'));
    expect(view.getByLabelText('Nombre').props.value).toBe('Cambiado por otro');
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ operation: 'edit', expectedUpdatedAt: changed.updatedAt, name: 'Cambiado por otro' }), expect.any(String));
  });
  it('edit: after a conflict + reload the old draft is not resent with the new revision', () => {
    const view = show2(<SupplementEditScreen />);
    fireEvent.changeText(view.getByLabelText('Nombre'), 'Borrador');
    mockState = ready({ catalog: { ...catalog, supplements: [{ ...supplement, updatedAt: '2026-12-15T12:00:00.000000Z' }] }, notice: { kind: 'conflict', code: 'SUPPLEMENT_CHANGED', message: 'cambió' } });
    view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementEditScreen /></OwnlevelThemeProvider>);
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('schedule: same blocking, and the draft is discarded only by an explicit review', () => {
    const view = show2(<SupplementScheduleScreen />);
    fireEvent.changeText(view.getByLabelText('Cantidad'), '5');
    mockState = ready({ catalog: { ...catalog, supplements: [{ ...supplement, updatedAt: '2026-12-15T12:00:00.000000Z' }] } });
    view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementScheduleScreen /></OwnlevelThemeProvider>);
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId('supplement-review'));
    expect(view.getByLabelText('Cantidad').props.value).toBe('2');
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ expectedUpdatedAt: '2026-12-15T12:00:00.000000Z' }), expect.any(String));
  });
  it('reorder: the revision and ids are frozen when the user starts; additions or removals block saving', () => {
    mockState = ready({ catalog: { ...catalog, supplements: [supplement, second] } });
    const view = show2(<SupplementsListScreen />);
    fireEvent.press(view.getByText('Cambiar el orden'));
    fireEvent.press(view.getByLabelText('Bajar Magnesio'));
    const third = { ...supplement, id: '52200000-0000-4000-8000-000000000007', name: 'Omega', sortOrder: 2 };
    mockState = ready({ catalog: { ...catalog, orderRevision: 'd'.repeat(64), supplements: [supplement, second, third] } });
    view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementsListScreen /></OwnlevelThemeProvider>);
    expect(view.getByText(/La lista cambió mientras la ordenabas/)).toBeTruthy();
    expect(view.getByTestId('supplement-save-order').props.accessibilityState.disabled).toBe(true);
    fireEvent.press(view.getByTestId('supplement-save-order'));
    expect(mockController.submit).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId('supplement-review-order'));
    expect(view.queryByTestId('supplement-save-order')).toBeNull();
    expect(view.getByText('Omega')).toBeTruthy();
  });
  it('reorder: a removal also blocks (the revision moved), never sending the stale list', () => {
    mockState = ready({ catalog: { ...catalog, supplements: [supplement, second] } });
    const view = show2(<SupplementsListScreen />);
    fireEvent.press(view.getByText('Cambiar el orden'));
    mockState = ready({ catalog: { ...catalog, orderRevision: 'e'.repeat(64), supplements: [supplement] } });
    view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementsListScreen /></OwnlevelThemeProvider>);
    fireEvent.press(view.getByTestId('supplement-save-order'));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
});

describe('the schedule follows the version in force on the effective date', () => {
  const pickDate = (view: ReturnType<typeof show>, date: string) => {
    fireEvent.press(view.getByTestId('supplement-choice-Empieza-other'));
    fireEvent.changeText(view.getByLabelText('Otra fecha'), date);
    fireEvent.press(view.getByText('Elegir fecha'));
  };
  const linked = (name: string, factor: number, patch: Partial<SupplementVersion> = {}) => ({ nutrition: { food: food(name), quantityPerUnit: factor }, ...patch });

  it('with another version starting later, tomorrow still shows the current link and a later date shows the scheduled one', () => {
    const s = withFuture(futureVersion({ unit: 'scoop', ...linked('Whey', 30) }), linked('Creatina', 1.5));
    mockState = ready({ catalog: { ...catalog, supplements: [s] } });
    const view = show2(<SupplementScheduleScreen />);
    fireEvent.press(view.getByText('Más opciones'));
    expect(view.getByText('Creatina')).toBeTruthy();
    expect(view.getByText(/1,5 g por 1 cápsula|1.5 g por 1 cápsula/)).toBeTruthy();
    pickDate(view, '21/12/2026');
    expect(view.getByText('Whey')).toBeTruthy();
    expect(view.getByText(/30 g por 1 scoop/)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ effectiveFrom: '2026-12-21',
      schedule: expect.objectContaining({ unit: 'scoop', nutrition: { keep: true } }) }), expect.any(String));
  });
  it('a date before the first (future) schedule has no version in force: «Conservar» is not offered and the food is chosen again', () => {
    const only = { ...supplement, versions: [{ ...supplement.versions[0], effectiveFrom: '2026-12-20', effectiveTo: null, ...linked('Creatina', 1.5) }] };
    mockState = ready({ catalog: { ...catalog, supplements: [only] } });
    const view = show2(<SupplementScheduleScreen />);
    fireEvent.press(view.getByText('Más opciones'));
    expect(view.queryByLabelText('Conservar')).toBeNull();
    expect(view.getByText(/todavía no hay una pauta vigente/)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ schedule: expect.objectContaining({ nutrition: null }) }), expect.any(String));
  });
  it('the keep decision refers to the version at the chosen date: a unit change on that date blocks «Conservar»', () => {
    const s = withFuture(futureVersion({ unit: 'scoop', ...linked('Whey', 30) }), linked('Creatina', 1.5));
    mockState = ready({ catalog: { ...catalog, supplements: [s] } });
    const view = show2(<SupplementScheduleScreen />);
    fireEvent.press(view.getByText('Más opciones'));
    fireEvent.press(view.getByTestId('supplement-choice-Unidad-tablet'));
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    expect(view.getByText(/Cambiaste la unidad/)).toBeTruthy();
  });
  it('a later date with unsaved edits asks before discarding them and keeps the draft if refused', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const s = withFuture(futureVersion({ unit: 'scoop', ...linked('Whey', 30) }), linked('Creatina', 1.5));
    mockState = ready({ catalog: { ...catalog, supplements: [s] } });
    const view = show2(<SupplementScheduleScreen />);
    fireEvent.press(view.getByText('Más opciones'));
    fireEvent.changeText(view.getByLabelText('Cantidad'), '7');
    pickDate(view, '22/12/2026');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(view.getByText('Creatina')).toBeTruthy();
    expect(view.getByLabelText('Cantidad').props.value).toBe('7');
    act(() => { alert.mock.calls[0][2]!.find(b => b.style === 'destructive')!.onPress!(); });
    expect(view.getByText('Whey')).toBeTruthy();
    expect(view.getByLabelText('Cantidad').props.value).toBe('2');
    alert.mockRestore();
  });
  it('a date that falls in the SAME version never reinterprets the draft', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const s = withFuture(futureVersion());
    mockState = ready({ catalog: { ...catalog, supplements: [s] } });
    const view = show2(<SupplementScheduleScreen />);
    fireEvent.changeText(view.getByLabelText('Cantidad'), '7');
    pickDate(view, '17/12/2026');
    expect(alert).not.toHaveBeenCalled();
    expect(view.getByLabelText('Cantidad').props.value).toBe('7');
    alert.mockRestore();
  });
  it('replacing a scheduled food is announced; the date is validated (past, invalid) and today needs the server\'s OK', () => {
    const s = withFuture(futureVersion(linked('Whey', 30)));
    mockState = ready({ catalog: { ...catalog, supplements: [s] } });
    const view = show2(<SupplementScheduleScreen />);
    fireEvent.press(view.getByText('Más opciones'));
    // The default start (tomorrow) already replaces the scheduled version: it is announced from the start.
    expect(view.getByText(/La pauta programada desde el 20\/12\/2026 tiene Whey: al guardar la reemplazás/)).toBeTruthy();
    pickDate(view, '14/12/2026');
    expect(view.getByText(/hoy o más adelante/)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    pickDate(view, '31/02/2026');
    expect(view.getByText(/fecha válida/)).toBeTruthy();
    pickDate(view, '21/12/2026');
    expect(view.queryByText(/al guardar la reemplazás/)).toBeNull();
  });
  it('when the server says today has takes, today stays blocked and the date is not moved silently', () => {
    mockState = ready({ notice: { kind: 'conflict', code: 'SUPPLEMENT_SCHEDULE_DAY_OBSERVED', message: 'Hoy ya tiene tomas registradas' } });
    const view = show2(<SupplementScheduleScreen />);
    fireEvent.press(view.getByTestId('supplement-choice-Empieza-today'));
    expect(view.getAllByText(/Hoy ya tiene tomas registradas/).length).toBeGreaterThan(0);
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId('supplement-choice-Empieza-tomorrow'));
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).toHaveBeenCalledWith(expect.objectContaining({ effectiveFrom: '2026-12-16' }), expect.any(String));
  });
  it('the chosen date is absolute: midnight passing does not slide it', () => {
    const view = show2(<SupplementScheduleScreen />);
    fireEvent.press(view.getByTestId('supplement-choice-Empieza-today'));
    mockState = ready({ catalog: { ...catalog, today: '2026-12-16' } });
    view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementScheduleScreen /></OwnlevelThemeProvider>);
    expect(view.getByText(/hoy o más adelante/)).toBeTruthy();
    fireEvent.press(view.getByTestId('supplement-save'));
    expect(mockController.submit).not.toHaveBeenCalled();
  });
  it('does not promise automatic macros: the wording is an optional contribution chosen at registration', () => {
    const s = { ...supplement, versions: [{ ...supplement.versions[0], ...linked('Creatina', 1.5) }] };
    mockState = ready({ catalog: { ...catalog, supplements: [s] } });
    const detail = show2(<SupplementDetailScreen />);
    expect(detail.queryByText(/^Suma /)).toBeNull();
    expect(detail.getByText(/Al registrar una toma elegís si aporta a tu día/)).toBeTruthy();
    const form = show2(<SupplementScheduleScreen />);
    fireEvent.press(form.getByText('Más opciones'));
    expect(form.getByText(/vas a poder elegir si aporta calorías y macros/)).toBeTruthy();
  });
});

describe('a confirmation only moves the screen that asked for it', () => {
  it('another origin, another operation or another supplement never navigates', () => {
    const view = show2(<SupplementCreateScreen />);
    fireEvent.changeText(view.getByLabelText('Nombre'), 'Zinc');
    fireEvent.press(view.getByTestId('supplement-save'));
    const origin = mockController.submit.mock.calls[0][1] as string;
    for (const completed of [
      { seq: 1, operation: 'create' as const, supplementId, origin: 'someone-else', date: null, nutritionTouched: false, operationId: null },
      { seq: 2, operation: 'archive' as const, supplementId, origin, date: null, nutritionTouched: false, operationId: null },
      { seq: 3, operation: 'create' as const, supplementId, origin: null, date: null, nutritionTouched: false, operationId: null },
    ]) {
      mockState = ready({ completed });
      view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementCreateScreen /></OwnlevelThemeProvider>);
    }
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
    mockState = ready({ completed: { seq: 4, operation: 'create', supplementId: secondId, origin, date: null, nutritionTouched: false, operationId: null } });
    view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementCreateScreen /></OwnlevelThemeProvider>);
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/nutrition/supplements/[id]', params: { id: secondId } });
  });
  it('a delete confirmed for another supplement does not close this detail', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const view = show2(<SupplementDetailScreen />);
    fireEvent.press(view.getByTestId('supplement-delete'));
    fireEvent.press(view.getByTestId('supplement-delete-confirm'));
    alert.mock.calls[0][2]!.find(b => b.style === 'destructive')!.onPress!();
    const origin = mockController.submit.mock.calls[0][1] as string;
    mockState = ready({ completed: { seq: 1, operation: 'delete', supplementId: secondId, origin, date: null, nutritionTouched: false, operationId: null } });
    view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementDetailScreen /></OwnlevelThemeProvider>);
    expect(mockDismissTo).not.toHaveBeenCalled();
    mockState = ready({ completed: { seq: 2, operation: 'delete', supplementId, origin, date: null, nutritionTouched: false, operationId: null } });
    view.rerender(<OwnlevelThemeProvider initialMode="light"><SupplementDetailScreen /></OwnlevelThemeProvider>);
    expect(mockDismissTo).toHaveBeenCalledWith('/nutrition/supplements');
    expect(mockReplace).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});
