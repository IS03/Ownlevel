/**
 * F4.2 · Desde Mis ejercicios: un ejercicio vinculado muestra el vínculo y abre su ficha de catálogo. Sin vínculo
 * confirmado, o con el interruptor apagado, no aparece nada. Fixtures sintéticos.
 */
import { fireEvent, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { OwnlevelThemeProvider } from '@/design-system';
import { ExerciseDetailScreen } from '@/training/exercise-detail-screen';
import type { BundledCatalog } from './catalog-types';

let mockEnabled = true;
let mockLinks: unknown;
let mockFavorites: unknown;
const mockPush = jest.fn();
const mockCatalog: BundledCatalog = { status: 'ready', version: 1, entries: [{ ref: 'ol:press-banca-barra', nameEs: 'Press de banca con barra', status: 'active', aliases: [], implement: 'Barra',
  muscleGroup: 'pecho', primary: ['pecho'], secondary: [], pattern: null, images: { start: null, end: null, single: null } }] };
const exercise = { id: 'exercise', name: 'Press plano', muscleGroup: 'pecho', implement: 'Barra', weightMode: null, routineIds: [], isActive: true, notes: null };

jest.mock('./catalog-feature', () => ({ catalogEnabled: () => mockEnabled, CATALOG_ATTRIBUTION: 'Exercise data by RepDB (repdb.co)' }));
jest.mock('./bundled-catalog-source', () => ({ getBundledCatalog: () => mockCatalog }));
jest.mock('@/training/use-exercise-library', () => {
  const actual = jest.requireActual<typeof import('@/training/use-exercise-library')>('@/training/use-exercise-library');
  return { exerciseUnavailable: actual.exerciseUnavailable, useExerciseLibrary: () => ({
    exercises: [exercise], catalog: {}, routines: [], state: { status: 'ready' }, client: {}, refresh: jest.fn(), changed: jest.fn(), announce: jest.fn(), busy: { current: false },
    pending: false, notice: null, stale: false, denied: false, current: { confirmedAt: 1, data: { catalog: { status: 'ok' }, catalogLinks: mockLinks, favorites: mockFavorites } },
  }) };
});
jest.mock('@/api', () => ({ useApiResource: () => ({ state: { status: 'ready', current: { data: { latest: null, sets: [] } } }, refresh: jest.fn() }), useMobileApi: () => ({ client: {} }) }));
jest.mock('@/auth', () => ({ useMobileAuth: () => ({ session: null }) }));
jest.mock('@react-native-async-storage/async-storage', () => jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-glass-effect', () => ({ isGlassEffectAPIAvailable: () => false, isLiquidGlassAvailable: () => false }));
jest.mock('expo-router', () => {
  const Container = ({ children }: { children: React.ReactNode }) => children;
  return { useRouter: () => ({ push: mockPush }), useLocalSearchParams: () => ({ id: 'exercise' }), useFocusEffect: () => undefined,
    Stack: { Screen: () => null, Toolbar: Object.assign(Container, { Menu: Container, MenuAction: () => null }) } };
});

const linked = { status: 'ok', data: { links: [{ exerciseId: 'exercise', catalogRef: 'ol:press-banca-barra', catalogVersion: 1, linkVersion: 1, linkedAt: '2026-12-18T10:00:00.000Z' }] } };
const setup = () => render(<OwnlevelThemeProvider initialMode="light"><ExerciseDetailScreen /></OwnlevelThemeProvider>);

beforeEach(() => { mockEnabled = true; mockLinks = linked; mockFavorites = { status: 'ok', data: { personal: [], catalog: [] } }; mockPush.mockReset(); });

describe('ejercicio propio vinculado (F4.2)', () => {
  it('muestra el vínculo y abre la ficha de catálogo', () => {
    const view = setup();
    expect(view.getByText('Vinculado al catálogo')).toBeTruthy();
    expect(view.getByText('Press de banca con barra')).toBeTruthy();
    fireEvent.press(view.getByTestId('exercise-detail-catalog-link'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/train/exercises/catalog/[slug]', params: { slug: 'press-banca-barra' } });
  });

  it('referencia que esta versión no trae: lo dice sin enlace roto', () => {
    mockLinks = { status: 'ok', data: { links: [{ ...linked.data.links[0], catalogRef: 'ol:otra' }] } };
    const view = setup();
    expect(view.getByText(/que esta versión no trae/)).toBeTruthy();
    expect(view.queryByTestId('exercise-detail-catalog-link')).toBeNull();
  });

  it('sin vínculo, sin lectura de vínculos o con el interruptor apagado: nada', () => {
    mockLinks = { status: 'ok', data: { links: [] } };
    expect(setup().queryByTestId('exercise-detail-catalog')).toBeNull();
    mockLinks = { status: 'unavailable' };
    expect(setup().queryByTestId('exercise-detail-catalog')).toBeNull();
    mockLinks = linked; mockEnabled = false;
    expect(setup().queryByTestId('exercise-detail-catalog')).toBeNull();
  });
});

describe('favorito en la ficha propia (F4.2b)', () => {
  it('muestra el del ejercicio propio, no el de su referencia vinculada', () => {
    mockFavorites = { status: 'ok', data: { personal: [], catalog: ['ol:press-banca-barra'] } };
    const view = setup();
    expect(view.getByRole('button', { name: 'Marcar Press plano como favorito' }).props.accessibilityState.selected).toBe(false);
    view.unmount();
    mockFavorites = { status: 'ok', data: { personal: ['exercise'], catalog: [] } };
    expect(setup().getByRole('button', { name: 'Sacar Press plano de favoritos' }).props.accessibilityState.selected).toBe(true);
  });

  it('interruptor apagado: sin estrella ni lugar reservado en el título', () => {
    mockEnabled = false;
    const view = setup();
    expect(view.queryByTestId('favorite-star')).toBeNull();
    expect(JSON.stringify(view.getByTestId('exercise-full-name').props.style)).not.toContain('paddingRight');
  });
});
