/**
 * F4.2 · Ficha de catálogo y acciones de vínculo, con el estado real de vínculos (`useCatalogLinks`) y las acciones
 * reales de #825 sobre un cliente falso. La biblioteca es un doble que relee lo que el «servidor» tiene.
 * Fixtures sintéticos: nada del proveedor.
 */
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Dispatch, SetStateAction } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { MobileApiRequestOptions } from '@/api/client';
import type { MobileCatalogLink } from '@/api/exercise-catalog-links';
import type { MobileTrainingExercise } from '@/api/exercises';
import type { MobileApiMutationResult, MobileApiResultMeta } from '@/api/results';
import { OwnlevelThemeProvider } from '@/design-system';
import type { BundledCatalog, CatalogEntry } from './catalog-types';
import { CatalogDetailScreen } from './catalog-detail-screen';

type AnyResult = MobileApiMutationResult<unknown>;
type FakeLibrary = Record<string, unknown> & { current: object | undefined; denied: boolean; exercises: MobileTrainingExercise[] };

let mockEnabled = true;
let mockSlug = 'press-banca-barra';
let mockCatalog: BundledCatalog;
let mockLibraryInit: () => FakeLibrary;
let mockSetLibrary: Dispatch<SetStateAction<FakeLibrary>> | null = null;
const mockPush = jest.fn();

jest.mock('./catalog-feature', () => ({ catalogEnabled: () => mockEnabled, CATALOG_ATTRIBUTION: 'Exercise data by RepDB (repdb.co)' }));
jest.mock('./bundled-catalog-source', () => ({ getBundledCatalog: () => mockCatalog }));
jest.mock('@/training/use-exercise-library', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return { useExerciseLibrary: () => {
    const [library, setLibrary] = React.useState<FakeLibrary>(() => mockLibraryInit());
    mockSetLibrary = setLibrary;
    return library;
  } };
});
jest.mock('@/training/routine-editor-sheet', () => ({ RoutineEditorSheet: ({ children, open }: { children: React.ReactNode; open: boolean }) => (open ? children : null) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-glass-effect', () => ({ isGlassEffectAPIAvailable: () => false, isLiquidGlassAvailable: () => false }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useLocalSearchParams: () => ({ slug: mockSlug }), Stack: { Screen: () => null } }));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn(), haptics: { selection: jest.fn(), success: jest.fn(), warning: jest.fn() } }));

const idA = '22222222-2222-4222-8222-222222222222';
const idB = '33333333-3333-4333-8333-333333333333';
const idC = '44444444-4444-4444-8444-444444444444';
const BENCH = 'ol:press-banca-barra';

function entry(overrides: Partial<CatalogEntry> & Pick<CatalogEntry, 'ref' | 'nameEs'>): CatalogEntry {
  return { status: 'active', aliases: [], implement: null, muscleGroup: null, primary: [], secondary: [], pattern: null, images: { start: null, end: null, single: null }, ...overrides };
}
const bench = entry({ ref: BENCH, nameEs: 'Press de banca con barra', implement: 'Barra', muscleGroup: 'pecho', primary: ['pecho'], secondary: ['triceps', 'deltoides-anterior'],
  images: { start: { light: 11, dark: 12 }, end: { light: 13, dark: 14 }, single: null } });
const row = entry({ ref: 'ol:remo-barra', nameEs: 'Remo con barra', implement: 'Barra', muscleGroup: 'espalda', primary: ['dorsal'] });

function personal(id: string, name: string, overrides: Partial<MobileTrainingExercise> = {}): MobileTrainingExercise {
  return { id, name, muscleGroup: 'pecho', muscleGroupLabel: null, implement: 'Barra', weightMode: 'Peso total', suggestedSets: 4, suggestedReps: 8, suggestedWeight: 80,
    suggestedRir: 2, suggestedRestMinSeconds: 120, suggestedRestMaxSeconds: 180, notes: 'Mis notas', isActive: true, routineIds: ['r1'], updatedAt: '2026-12-01T10:00:00.000Z', ...overrides };
}
const link = (exerciseId: string, catalogRef: string, linkVersion: number): MobileCatalogLink => ({ exerciseId, catalogRef, catalogVersion: 1, linkVersion, linkedAt: '2026-12-18T10:00:00.000Z' });
const meta = (httpStatus: number | null, outcome: MobileApiResultMeta['outcome']): MobileApiResultMeta => ({ durationMs: 3, httpStatus, outcome });
const ok = (data: unknown): AnyResult => ({ status: 'ok', data, meta: meta(200, 'ok') });

/** Lo que el servidor tiene: cada relectura de la biblioteca lo devuelve como una lectura nueva. */
let server: { exercises: MobileTrainingExercise[]; links: MobileCatalogLink[]; favorites?: { personal: string[]; catalog: string[] }; denied: boolean };
let queue: AnyResult[] = [];
const request = jest.fn<(options: MobileApiRequestOptions<unknown>) => Promise<AnyResult>>();
const changed = jest.fn<() => Promise<void>>();
const refresh = jest.fn<() => Promise<void>>();

function reading() {
  return { confirmedAt: Date.now(), data: { catalog: { status: 'ok', data: { exercises: server.exercises, routines: [] } }, catalogLinks: { status: 'ok', data: { links: server.links } }, favorites: server.favorites ? { status: 'ok', data: server.favorites } : { status: 'unavailable' } } };
}
function library(): FakeLibrary {
  return {
    client: { request, read: jest.fn() }, state: { status: 'ready' }, current: server.denied ? undefined : reading(), catalog: server.denied ? null : { exercises: server.exercises, routines: [] },
    stale: false, denied: server.denied, exercises: server.denied ? [] : server.exercises, routines: [], pending: false, notice: null,
    refresh, changed, announce: (message: string, options: { error?: boolean } = {}) => mockSetLibrary?.((previous) => ({ ...previous, notice: { message, error: options.error } })),
  };
}

function renderScreen(mode: 'light' | 'dark' = 'light') {
  return render(<SafeAreaProvider initialMetrics={{ frame: { height: 844, width: 390, x: 0, y: 0 }, insets: { bottom: 34, left: 0, right: 0, top: 47 } }}>
    <OwnlevelThemeProvider initialMode={mode}><CatalogDetailScreen /></OwnlevelThemeProvider>
  </SafeAreaProvider>);
}
function sent(index: number) {
  const options = request.mock.calls[index]?.[0];
  if (!options) throw new Error(`no request #${index}`);
  return { method: options.method, path: options.path, body: options.body as Record<string, unknown> | undefined };
}

beforeEach(() => {
  mockEnabled = true; mockSlug = 'press-banca-barra';
  mockCatalog = { status: 'ready', version: 1, entries: [bench, row] };
  server = { exercises: [personal(idA, 'Press plano'), personal(idB, 'Banca inclinada', { muscleGroup: 'pecho' }), personal(idC, 'Remo', { muscleGroup: 'espalda', isActive: false })], links: [], denied: false };
  queue = [];
  request.mockReset(); request.mockImplementation(async () => {
    const next = queue.shift();
    if (!next) throw new Error('unexpected extra request');
    return next;
  });
  changed.mockReset(); changed.mockImplementation(async () => { mockSetLibrary?.((previous) => ({ ...library(), notice: previous.notice })); });
  refresh.mockReset(); refresh.mockResolvedValue(undefined);
  mockLibraryInit = library;
  mockPush.mockReset();
});
afterEach(() => { mockSetLibrary = null; });

describe('ficha de catálogo (F4.2)', () => {
  it('muestra nombre con implemento, músculos e imágenes inicial y final del tema, sin técnica ni rendimiento', () => {
    const view = renderScreen('light');
    expect(view.getByTestId('catalog-detail-name')).toHaveTextContent('Press de banca con barra');
    expect(view.getByText('Pecho · Barra')).toBeTruthy();
    expect(view.getByText('Principales')).toBeTruthy();
    expect(view.getByText('Tríceps, Hombro anterior')).toBeTruthy();
    expect(view.getByTestId('catalog-image-Inicial').props.source).toBe(11);
    expect(view.getByTestId('catalog-image-Final').props.source).toBe(13);
    expect(view.queryByText(/Técnica|Rendimiento|Anatomía/)).toBeNull();
    view.unmount();
    const dark = renderScreen('dark');
    expect(dark.getByTestId('catalog-image-Inicial').props.source).toBe(12);
    expect(dark.getByTestId('catalog-image-Final').props.source).toBe(14);
  });

  it('con el interruptor apagado no muestra nada del catálogo', () => {
    mockEnabled = false;
    const view = renderScreen();
    expect(view.getByTestId('catalog-detail-missing')).toBeTruthy();
    expect(view.queryByText('Press de banca con barra')).toBeNull();
  });

  it('sin vínculo: «Agregar a mis ejercicios» hace un POST con catalogLink y sin objetivos ni series sugeridas', async () => {
    server.exercises = [personal(idB, 'Banca inclinada')];
    const created = personal(idA, 'Press de banca con barra', { suggestedSets: null, suggestedReps: null, suggestedWeight: null, suggestedRir: null, suggestedRestMinSeconds: null, suggestedRestMaxSeconds: null, notes: null, routineIds: [] });
    queue.push(ok({ kind: 'created', exercise: created, catalogLink: link(idA, BENCH, 1) }));
    changed.mockImplementationOnce(async () => { server.exercises = [...server.exercises, created]; server.links = [link(idA, BENCH, 1)]; mockSetLibrary?.((previous) => ({ ...library(), notice: previous.notice })); });
    const view = renderScreen();
    expect(view.getByTestId('catalog-detail-unlinked')).toBeTruthy();
    await act(async () => { fireEvent.press(view.getByTestId('catalog-add')); });
    expect(request).toHaveBeenCalledTimes(1);
    const post = sent(0);
    expect(post.method).toBe('POST');
    expect(post.body).toMatchObject({ routineIds: [], catalogLink: { catalogRef: BENCH, catalogVersion: 1 } });
    const exercise = post.body?.exercise as Record<string, unknown>;
    expect(exercise).toMatchObject({ name: 'Press de banca con barra', implement: 'Barra', muscleGroup: 'pecho' });
    for (const key of ['suggestedSets', 'suggestedReps', 'suggestedWeight', 'suggestedRir', 'suggestedRestMinSeconds', 'suggestedRestMaxSeconds']) expect(exercise[key] ?? null).toBeNull();
    await waitFor(() => expect(view.getByTestId(`catalog-linked-${idA}`)).toBeTruthy());
    expect(view.getByText('Press de banca con barra está en tus ejercicios')).toBeTruthy();
    expect(view.queryByTestId('catalog-add')).toBeNull();
  });

  it('una respuesta ambigua al agregar no se reintenta sola y el reintento usa la misma clave', async () => {
    server.exercises = [];
    queue.push({ status: 'unavailable', reason: 'network', meta: meta(null, 'unavailable') });
    const view = renderScreen();
    await act(async () => { fireEvent.press(view.getByTestId('catalog-add')); });
    expect(request).toHaveBeenCalledTimes(1);
    expect(view.getByText(/no se duplica/)).toBeTruthy();
    queue.push({ status: 'unavailable', reason: 'network', meta: meta(null, 'unavailable') });
    await act(async () => { fireEvent.press(view.getByTestId('catalog-add')); });
    expect(request).toHaveBeenCalledTimes(2);
    expect(sent(1).body?.idempotencyKey).toBe(sent(0).body?.idempotencyKey);
    expect(typeof sent(0).body?.idempotencyKey).toBe('string');
  });

  it('con un propio del mismo nombre, sugiere vincularlo antes de crear (nada se infiere)', async () => {
    server.exercises = [personal(idA, 'Press de banca con barra')];
    const view = renderScreen();
    await act(async () => { fireEvent.press(view.getByTestId('catalog-add')); });
    expect(request).not.toHaveBeenCalled();
    expect(view.getByText('Ya tenés uno parecido')).toBeTruthy();
    expect(view.queryByTestId('catalog-create-anyway')).toBeNull();
  });

  it('vincular: elegís uno propio, ves la comparación y confirmás; el propio no cambia (ID, nombre, notas, rutinas)', async () => {
    const before = structuredClone(server.exercises);
    queue.push(ok({ link: link(idA, BENCH, 1), linkVersion: 1 }));
    changed.mockImplementationOnce(async () => { server.links = [link(idA, BENCH, 1)]; mockSetLibrary?.((previous) => ({ ...library(), notice: previous.notice })); });
    const view = renderScreen();
    fireEvent.press(view.getByTestId('catalog-link-open'));
    const sheet = within(view.getByTestId('catalog-link-sheet'));
    expect(sheet.queryByText('Remo')).toBeNull(); // archivado: no se ofrece para vincular
    fireEvent.press(sheet.getByTestId(`catalog-link-option-${idA}`));
    expect(view.getByTestId('catalog-link-comparison')).toBeTruthy();
    expect(view.getByText(/Tu ejercicio no cambia/)).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(view.getByTestId('catalog-link-confirm')); });
    expect(request).toHaveBeenCalledTimes(1);
    const put = sent(0);
    expect(put.method).toBe('PUT');
    expect(put.path).toContain(idA);
    expect(put.path).toContain('catalog-link');
    expect(put.body).toEqual({ catalogRef: BENCH, catalogVersion: 1, expectedLinkVersion: null });
    await waitFor(() => expect(view.queryByTestId('catalog-link-sheet')).toBeNull());
    expect(view.getByTestId(`catalog-linked-${idA}`)).toBeTruthy();
    expect(view.getByText('Press plano quedó vinculado')).toBeTruthy();
    expect(server.exercises).toEqual(before);
  });

  it('409 CATALOG_LINK_CHANGED: aplica la verdad y reintenta una sola vez', async () => {
    server.links = [link(idA, 'ol:remo-barra', 3)];
    queue.push({ status: 'conflict', code: 'CATALOG_LINK_CHANGED', message: 'Cambió.', data: { link: link(idA, 'ol:remo-barra', 4), linkVersion: 4 }, meta: meta(409, 'conflict') });
    queue.push(ok({ link: link(idA, BENCH, 5), linkVersion: 5 }));
    const view = renderScreen();
    fireEvent.press(view.getByTestId('catalog-link-open'));
    fireEvent.press(view.getByTestId(`catalog-link-option-${idA}`));
    expect(view.getByText(/Hoy está vinculado a «Remo con barra»/)).toBeTruthy();
    await act(async () => { fireEvent.press(view.getByTestId('catalog-link-confirm')); });
    expect(request).toHaveBeenCalledTimes(2);
    expect(sent(0).body).toMatchObject({ expectedLinkVersion: 3 });
    expect(sent(1).body).toMatchObject({ expectedLinkVersion: 4 });
  });

  it('dos 409 seguidos: no hay un tercer intento y la hoja queda abierta con el aviso', async () => {
    queue.push({ status: 'conflict', code: 'CATALOG_LINK_CHANGED', message: 'Cambió.', data: { link: link(idA, 'ol:remo-barra', 4), linkVersion: 4 }, meta: meta(409, 'conflict') });
    queue.push({ status: 'conflict', code: 'CATALOG_LINK_CHANGED', message: 'Cambió.', data: { link: link(idA, 'ol:remo-barra', 5), linkVersion: 5 }, meta: meta(409, 'conflict') });
    const view = renderScreen();
    fireEvent.press(view.getByTestId('catalog-link-open'));
    fireEvent.press(view.getByTestId(`catalog-link-option-${idA}`));
    await act(async () => { fireEvent.press(view.getByTestId('catalog-link-confirm')); });
    expect(request).toHaveBeenCalledTimes(2);
    expect(view.getByTestId('catalog-link-sheet')).toBeTruthy();
    expect(view.getByText(/cambió en otro lado/)).toBeTruthy();
  });

  it('error de red al vincular: un solo intento, aviso sin confirmar, la hoja sigue para reintentar', async () => {
    queue.push({ status: 'unavailable', reason: 'network', meta: meta(null, 'unavailable') });
    const view = renderScreen();
    fireEvent.press(view.getByTestId('catalog-link-open'));
    fireEvent.press(view.getByTestId(`catalog-link-option-${idA}`));
    await act(async () => { fireEvent.press(view.getByTestId('catalog-link-confirm')); });
    expect(request).toHaveBeenCalledTimes(1);
    expect(view.getByText(/No pudimos confirmar el cambio/)).toBeTruthy();
    expect(view.getByTestId('catalog-link-sheet')).toBeTruthy();
  });

  it.each([
    ['401', { status: 'unauthorized', meta: meta(401, 'unauthorized') } as AnyResult],
    ['403', { status: 'unavailable', reason: 'invalid_response', meta: meta(403, 'unavailable') } as AnyResult],
  ])('%s: cierra la hoja, descarta tus ejercicios y muestra iniciar sesión de nuevo', async (_label, denial) => {
    queue.push(denial);
    changed.mockImplementationOnce(async () => { server.denied = true; mockSetLibrary?.(() => library()); });
    const view = renderScreen();
    fireEvent.press(view.getByTestId('catalog-link-open'));
    fireEvent.press(view.getByTestId(`catalog-link-option-${idA}`));
    await act(async () => { fireEvent.press(view.getByTestId('catalog-link-confirm')); });
    expect(request).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(view.queryByTestId('catalog-link-sheet')).toBeNull());
    expect(view.getByText('Necesitás iniciar sesión de nuevo')).toBeTruthy();
    expect(view.queryByText('Press plano')).toBeNull();
    // El catálogo es local: la ficha sigue.
    expect(view.getByTestId('catalog-detail-name')).toBeTruthy();
  });

  it('varios propios vinculados: se muestran todos y para desvincular se elige uno; el elegido no cambia', async () => {
    server.links = [link(idA, BENCH, 2), link(idB, BENCH, 7)];
    const before = structuredClone(server.exercises);
    queue.push(ok({ link: null, linkVersion: 8 }));
    changed.mockImplementationOnce(async () => { server.links = [link(idA, BENCH, 2)]; mockSetLibrary?.((previous) => ({ ...library(), notice: previous.notice })); });
    const view = renderScreen();
    expect(view.getByTestId(`catalog-linked-${idA}`)).toBeTruthy();
    expect(view.getByTestId(`catalog-linked-${idB}`)).toBeTruthy();
    expect(view.queryByTestId('catalog-add')).toBeNull();
    fireEvent.press(view.getByTestId('catalog-unlink-open'));
    expect(view.queryByTestId('catalog-link-confirm')).toBeNull(); // nada se elige solo
    fireEvent.press(view.getByTestId(`catalog-link-option-${idB}`));
    expect(view.getByText(/Tu ejercicio, sus rutinas y su historial quedan igual/)).toBeTruthy();
    await act(async () => { fireEvent.press(view.getByTestId('catalog-link-confirm')); });
    expect(request).toHaveBeenCalledTimes(1);
    expect(sent(0).method).toBe('DELETE');
    expect(sent(0).path).toContain(idB);
    expect(sent(0).body ?? {}).toMatchObject({ expectedLinkVersion: 7 });
    await waitFor(() => expect(view.queryByTestId(`catalog-linked-${idB}`)).toBeNull());
    expect(view.getByTestId(`catalog-linked-${idA}`)).toBeTruthy();
    expect(server.exercises).toEqual(before);
  });

  it('abre el ejercicio propio vinculado desde la ficha', () => {
    server.links = [link(idA, BENCH, 2)];
    const view = renderScreen();
    fireEvent.press(view.getByTestId(`catalog-linked-${idA}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/train/exercises/[id]', params: { id: idA } });
  });

  it('sin lectura de vínculos no ofrece acciones (no escribe a ciegas)', () => {
    mockLibraryInit = () => ({ ...library(), current: { confirmedAt: 1, data: { catalog: { status: 'ok', data: { exercises: server.exercises, routines: [] } }, catalogLinks: { status: 'unavailable' } } } });
    const view = renderScreen();
    expect(view.getByText('No pudimos leer tus vínculos con el catálogo.')).toBeTruthy();
    expect(view.queryByTestId('catalog-add')).toBeNull();
    expect(view.queryByTestId('catalog-link-open')).toBeNull();
  });

  it('referencia inexistente o catálogo ausente: estados propios', () => {
    mockSlug = 'no-existe';
    const missing = renderScreen();
    expect(missing.getByText('No encontramos este ejercicio')).toBeTruthy();
    missing.unmount();
    mockCatalog = { status: 'missing', version: null, entries: [] };
    expect(renderScreen().getByText('Catálogo no disponible')).toBeTruthy();
  });
});

describe('favorito en la ficha de catálogo (F4.2b)', () => {
  it('marca la referencia; con o sin vínculo en la lectura, el favorito no cambia ni se escribe de nuevo', async () => {
    server.favorites = { personal: [idA], catalog: [] };
    const view = renderScreen();
    queue = [ok({ kind: 'catalog', id: BENCH, favorite: true })];
    changed.mockImplementationOnce(async () => { server.favorites = { personal: [idA], catalog: [BENCH] }; mockSetLibrary?.(() => library()); });
    await act(async () => { fireEvent.press(view.getByRole('button', { name: 'Marcar Press de banca con barra como favorito' })); });
    expect(sent(0)).toEqual({ method: 'PUT', path: '/api/mobile/v1/training/exercise-favorites', body: { kind: 'catalog', id: BENCH } });
    for (const links of [[link(idA, BENCH, 1)], []]) {
      server.links = links;
      act(() => { mockSetLibrary?.(() => library()); });
      expect(view.getByRole('button', { name: 'Sacar Press de banca con barra de favoritos' }).props.accessibilityState.selected).toBe(true);
    }
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('sin lectura de favoritos o con la sesión vencida no hay estrella', () => {
    const unread = renderScreen();
    expect(unread.queryByTestId('favorite-star')).toBeNull();
    unread.unmount();
    server.favorites = { personal: [], catalog: [BENCH] }; server.denied = true;
    expect(renderScreen().queryByTestId('favorite-star')).toBeNull();
  });
});
