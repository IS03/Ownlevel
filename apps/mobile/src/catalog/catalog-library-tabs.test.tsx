/**
 * F4.2 · Biblioteca con el interruptor prendido: Mis ejercicios | Explorar. Cada pestaña conserva su búsqueda y sus
 * filtros; Explorar lista el catálogo sin imágenes, con contador, «En tu biblioteca» solo con vínculo confirmado y la
 * atribución al pie. Fixtures sintéticos: nada del proveedor.
 */
import { fireEvent, render, within } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { MobileCatalogLink } from '@/api/exercise-catalog-links';
import type { MobileTrainingExercise } from '@/api/exercises';
import { OwnlevelThemeProvider } from '@/design-system';
import { ExerciseLibraryScreen } from '@/training/exercise-library-screen';
import type { BundledCatalog, CatalogEntry } from './catalog-types';

let mockCatalog: BundledCatalog;
let mockLibrary: Record<string, unknown>;
const mockPush = jest.fn();
type MockSearchOptions = { placeholder: string; onChangeText: (event: { nativeEvent: { text: string } }) => void };

jest.mock('./catalog-feature', () => ({ catalogEnabled: () => true, CATALOG_ATTRIBUTION: 'Exercise data by RepDB (repdb.co)' }));
jest.mock('./bundled-catalog-source', () => ({ getBundledCatalog: () => mockCatalog }));
jest.mock('@/training/use-exercise-library', () => ({ useExerciseLibrary: () => mockLibrary }));
jest.mock('@/training/exercise-segmented', () => jest.requireActual('@/training/exercise-segmented.tsx'));
jest.mock('./catalog-facet-menu', () => jest.requireActual('./catalog-facet-menu.tsx'));
jest.mock('@/training/routine-form-sheet', () => ({ RoutineFormSheet: ({ children, open }: { children: React.ReactNode; open: boolean }) => (open ? children : null) }));
jest.mock('@/training/routine-context-menu', () => jest.requireActual('@/training/routine-context-menu.tsx'));
jest.mock('@/training/exercise-editor-modal', () => ({ ExerciseEditorModal: () => null }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-glass-effect', () => ({ isGlassEffectAPIAvailable: () => false, isLiquidGlassAvailable: () => false }));
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { __esModule: true, default: ({ children }: { children: React.ReactNode }) => <View>{children}</View> };
});
jest.mock('expo-router', () => {
  const { Pressable, TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  const Toolbar = Object.assign(({ children }: { children: React.ReactNode }) => children, {
    Badge: () => null,
    Button: ({ accessibilityLabel, onPress, disabled }: { accessibilityLabel: string; onPress: () => void; disabled: boolean }) => <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} disabled={disabled} />,
  });
  return { useRouter: () => ({ push: mockPush }), Stack: { Toolbar, Screen: ({ options }: { options: { headerSearchBarOptions?: MockSearchOptions } }) => options.headerSearchBarOptions
    ? <TextInput testID="search" accessibilityLabel={options.headerSearchBarOptions.placeholder} onChangeText={text => options.headerSearchBarOptions!.onChangeText({ nativeEvent: { text } })} /> : null } };
});
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), haptics: { selection: jest.fn() } }));

const idA = '22222222-2222-4222-8222-222222222222';
const idB = '33333333-3333-4333-8333-333333333333';
function entry(overrides: Partial<CatalogEntry> & Pick<CatalogEntry, 'ref' | 'nameEs'>): CatalogEntry {
  return { status: 'active', aliases: [], implement: null, muscleGroup: null, primary: [], secondary: [], pattern: null, images: { start: null, end: null, single: null }, ...overrides };
}
const entries = [
  entry({ ref: 'ol:press-banca-barra', nameEs: 'Press de banca con barra', aliases: ['pecho plano'], implement: 'Barra', muscleGroup: 'pecho', primary: ['pecho'], secondary: ['triceps'] }),
  entry({ ref: 'ol:aperturas-mancuernas', nameEs: 'Aperturas con mancuernas', implement: 'Mancuernas', muscleGroup: 'pecho', primary: ['pecho'] }),
  entry({ ref: 'ol:remo-barra', nameEs: 'Remo con barra', implement: 'Barra', muscleGroup: 'espalda', primary: ['dorsal'], secondary: ['biceps'] }),
  entry({ ref: 'ol:curl-biceps-mancuernas', nameEs: 'Curl de bíceps con mancuernas', implement: 'Mancuernas', muscleGroup: 'bíceps', primary: ['biceps'] }),
  entry({ ref: 'ol:viejo', nameEs: 'Press viejo retirado', status: 'retired', implement: 'Smith', muscleGroup: 'hombros', primary: ['deltoides-anterior'] }),
];
function personal(id: string, name: string, overrides: Partial<MobileTrainingExercise> = {}): MobileTrainingExercise {
  return { id, name, muscleGroup: 'pecho', muscleGroupLabel: null, implement: 'Barra', weightMode: null, suggestedSets: null, suggestedReps: null, suggestedWeight: null,
    suggestedRir: null, suggestedRestMinSeconds: null, suggestedRestMaxSeconds: null, notes: null, isActive: true, routineIds: [], updatedAt: '2026-12-01T10:00:00.000Z', ...overrides };
}
const link = (exerciseId: string, catalogRef: string): MobileCatalogLink => ({ exerciseId, catalogRef, catalogVersion: 1, linkVersion: 1, linkedAt: '2026-12-18T10:00:00.000Z' });

function library(exercises: MobileTrainingExercise[], links: { status: 'ok'; data: { links: MobileCatalogLink[] } } | { status: 'unavailable' }) {
  return { client: { request: jest.fn(), read: jest.fn() }, state: { status: 'ready' }, current: { confirmedAt: 1, data: { catalog: { status: 'ok', data: { exercises, routines: [] } }, catalogLinks: links } },
    catalog: { exercises, routines: [] }, stale: false, denied: false, exercises, routines: [], pending: false, notice: null,
    refresh: jest.fn(), changed: jest.fn(), announce: jest.fn(), save: jest.fn(), status: jest.fn() };
}
function renderScreen() {
  return render(<SafeAreaProvider initialMetrics={{ frame: { height: 844, width: 390, x: 0, y: 0 }, insets: { bottom: 34, left: 0, right: 0, top: 47 } }}>
    <OwnlevelThemeProvider initialMode="light"><ExerciseLibraryScreen /></OwnlevelThemeProvider>
  </SafeAreaProvider>);
}
/** Marca opciones en el menú de una faceta y lo cierra; se aplican al instante. */
function choose(view: ReturnType<typeof renderScreen>, title: string, labels: string[]) {
  fireEvent.press(view.getByTestId(`catalog-facet-${title}`));
  for (const label of labels) fireEvent.press(within(view.getByTestId(`catalog-facet-menu-${title}`)).getByRole('checkbox', { name: label }));
  fireEvent.press(view.getByRole('button', { name: `Cerrar ${title.toLowerCase()}` }));
}
const rowNames = (view: ReturnType<typeof renderScreen>) => view.queryAllByTestId(/^catalog-row-ol:/).map((row) => row.props.testID.replace('catalog-row-', ''));

beforeEach(() => {
  mockCatalog = { status: 'ready', version: 1, entries };
  mockLibrary = library([personal(idA, 'Press plano'), personal(idB, 'Banca archivada', { isActive: false })], { status: 'ok', data: { links: [link(idA, 'ol:press-banca-barra'), link(idB, 'ol:remo-barra')] } });
  mockPush.mockReset();
});

describe('biblioteca con catálogo (F4.2)', () => {
  it('Mis ejercicios es la predeterminada; el vínculo se indica en la fila', () => {
    const view = renderScreen();
    expect(view.getByRole('radio', { name: 'Mis ejercicios' }).props.accessibilityState.checked).toBe(true);
    expect(view.getByText('Press plano')).toBeTruthy();
    expect(view.getByText('Barra · Vinculado al catálogo')).toBeTruthy();
    expect(view.queryByTestId('catalog-explore')).toBeNull();
  });

  it('Explorar: lista sin imágenes, contador igual a resultados, retiradas fuera y atribución al pie', () => {
    const view = renderScreen();
    fireEvent.press(view.getByRole('radio', { name: 'Explorar' }));
    expect(rowNames(view)).toEqual(['ol:aperturas-mancuernas', 'ol:curl-biceps-mancuernas', 'ol:press-banca-barra', 'ol:remo-barra']);
    expect(view.getByTestId('catalog-count')).toHaveTextContent('4 ejercicios');
    expect(view.getByTestId('catalog-attribution')).toHaveTextContent('Exercise data by RepDB (repdb.co)');
    expect(view.UNSAFE_queryAllByType(jest.requireActual<typeof import('react-native')>('react-native').Image)).toHaveLength(0);
    expect(within(view.getByTestId('catalog-row-ol:press-banca-barra')).getByText(/^Pecho · Barra/)).toBeTruthy();
  });

  it('«En tu biblioteca» solo con un vínculo confirmado de un ejercicio activo', () => {
    const view = renderScreen();
    fireEvent.press(view.getByRole('radio', { name: 'Explorar' }));
    expect(within(view.getByTestId('catalog-row-ol:press-banca-barra')).getByTestId('catalog-row-linked')).toBeTruthy();
    expect(within(view.getByTestId('catalog-row-ol:remo-barra')).queryByTestId('catalog-row-linked')).toBeNull(); // archivado
    expect(within(view.getByTestId('catalog-row-ol:aperturas-mancuernas')).queryByTestId('catalog-row-linked')).toBeNull();
  });

  it('sin lectura de vínculos no marca nada (nunca se infiere)', () => {
    mockLibrary = library([personal(idA, 'Press de banca con barra')], { status: 'unavailable' });
    const view = renderScreen();
    fireEvent.press(view.getByRole('radio', { name: 'Explorar' }));
    expect(view.queryAllByTestId('catalog-row-linked')).toHaveLength(0);
  });

  it('cada pestaña conserva su búsqueda y sus filtros al volver', () => {
    const view = renderScreen();
    fireEvent.press(view.getByRole('radio', { name: 'Explorar' }));
    fireEvent.changeText(view.getByLabelText('Buscar en el catálogo'), 'pecho plano');
    expect(rowNames(view)[0]).toBe('ol:press-banca-barra');
    choose(view, 'Grupo', ['Pecho']);
    const explored = rowNames(view);
    fireEvent.press(view.getByRole('radio', { name: 'Mis ejercicios' }));
    expect(view.getByLabelText('Buscar ejercicio o músculo')).toBeTruthy();
    expect(view.getByText('Press plano')).toBeTruthy(); // su búsqueda (vacía) y filtros quedaron intactos
    fireEvent.press(view.getByRole('radio', { name: 'Explorar' }));
    expect(rowNames(view)).toEqual(explored);
    expect(view.getByRole('button', { name: 'Grupo: Pecho' })).toBeTruthy();
  });

  it('filtros: AND entre grupo e implemento, OR dentro; el contador sigue a la lista', () => {
    const view = renderScreen();
    fireEvent.press(view.getByRole('radio', { name: 'Explorar' }));
    choose(view, 'Grupo', ['Pecho', 'Bíceps']);
    expect(rowNames(view)).toEqual(['ol:aperturas-mancuernas', 'ol:curl-biceps-mancuernas', 'ol:press-banca-barra']);
    expect(view.getByText('Pecho +1')).toBeTruthy(); // el valor elegido queda a la vista en el botón
    choose(view, 'Implemento', ['Mancuernas']);
    expect(rowNames(view)).toEqual(['ol:aperturas-mancuernas', 'ol:curl-biceps-mancuernas']);
    expect(view.getByTestId('catalog-count')).toHaveTextContent('2 ejercicios');
    choose(view, 'Grupo', ['Todos']);
    expect(view.getByRole('button', { name: 'Grupo: todos' })).toBeTruthy();
    expect(view.getByRole('button', { name: 'Implemento: Mancuernas' })).toBeTruthy(); // cada faceta se limpia sola
    expect(rowNames(view)).toEqual(['ol:aperturas-mancuernas', 'ol:curl-biceps-mancuernas']);
  });

  it('un menú por faceta, sin hoja de filtros ni botón en la barra; no ofrece lo que solo usa una retirada', () => {
    const view = renderScreen();
    expect(view.getByRole('button', { name: 'Filtros, 0 activos' })).toBeTruthy(); // Mis ejercicios, como siempre
    fireEvent.press(view.getByRole('radio', { name: 'Explorar' }));
    expect(view.queryByRole('button', { name: /^Filtros/ })).toBeNull();
    expect(view.queryByRole('button', { name: 'Nuevo ejercicio' })).toBeNull();
    fireEvent.press(view.getByTestId('catalog-facet-Implemento'));
    expect(within(view.getByTestId('catalog-facet-menu-Implemento')).getAllByRole('checkbox').map((option) => option.props.accessibilityLabel)).toEqual(['Todos', 'Mancuernas', 'Barra']);
  });

  it('sin coincidencias y catálogo ausente tienen estados propios', () => {
    const view = renderScreen();
    fireEvent.press(view.getByRole('radio', { name: 'Explorar' }));
    fireEvent.changeText(view.getByLabelText('Buscar en el catálogo'), 'zzzz');
    expect(view.getByText('Sin coincidencias')).toBeTruthy();
    expect(view.getByTestId('catalog-count')).toHaveTextContent('0 ejercicios');
    view.unmount();
    mockCatalog = { status: 'missing', version: null, entries: [] };
    const missing = renderScreen();
    fireEvent.press(missing.getByRole('radio', { name: 'Explorar' }));
    expect(missing.getByText('Catálogo no disponible')).toBeTruthy();
  });

  it('abre la ficha de catálogo con el slug de la referencia', () => {
    const view = renderScreen();
    fireEvent.press(view.getByRole('radio', { name: 'Explorar' }));
    fireEvent.press(view.getByTestId('catalog-row-ol:remo-barra'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/train/exercises/catalog/[slug]', params: { slug: 'remo-barra' } });
  });
});
