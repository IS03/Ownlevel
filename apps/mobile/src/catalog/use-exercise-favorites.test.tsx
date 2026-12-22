/** F4.2b · Marcar y desmarcar: optimista, con reversión, espacios separados y descarte ante 401/403. */
import { act, renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { useExerciseLibrary } from '@/training/use-exercise-library';
import { isFavorite } from './favorites-state';
import { useExerciseFavorites } from './use-exercise-favorites';

let mockEnabled = true;
jest.mock('./catalog-feature', () => ({ catalogEnabled: () => mockEnabled }));
jest.mock('@/platform/haptics', () => ({ triggerMetricHaptic: jest.fn() }));
const haptic = jest.requireMock<{ triggerMetricHaptic: jest.Mock }>('@/platform/haptics').triggerMetricHaptic;

const id = '22222222-2222-4222-8222-222222222222';
const personal = { kind: 'personal' as const, id }, catalog = { kind: 'catalog' as const, id: 'ol:a' };
type Favorites = { status: 'ok'; data: { personal: string[]; catalog: string[] } } | { status: 'unavailable' };
const reading = (favorites: Favorites) => ({ confirmedAt: 1, data: { favorites } });
const ok = (personalIds: string[], refs: string[]): Favorites => ({ status: 'ok', data: { personal: personalIds, catalog: refs } });
const request = jest.fn<(options: { method: string }) => Promise<unknown>>();
const announce = jest.fn(), changed = jest.fn(async () => undefined);
type Library = ReturnType<typeof useExerciseLibrary>;
const library = (favorites: Favorites, extra: object = {}) => ({ client: { request }, current: reading(favorites), denied: false, stale: false, announce, changed, ...extra }) as unknown as Library;
const meta = (httpStatus: number | null) => ({ durationMs: 1, httpStatus, outcome: 'unavailable' });
const mount = (initial: Library) => renderHook(({ value }: { value: Library }) => useExerciseFavorites(value), { initialProps: { value: initial } });

/** Una respuesta que se resuelve a mano. */
function pending() {
  let resolve: (value: unknown) => void = () => undefined;
  request.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  return (value: unknown) => act(async () => { resolve(value); });
}

beforeEach(() => { mockEnabled = true; request.mockReset(); announce.mockReset(); changed.mockClear(); haptic.mockReset(); });

describe('useExerciseFavorites', () => {
  it('marca al instante, sostiene lo confirmado y la lectura siguiente manda', async () => {
    const answer = pending(), view = mount(library(ok([], ['ol:a'])));
    act(() => { void view.result.current.toggle(personal); });
    expect(isFavorite(view.result.current.state, personal)).toBe(true);
    expect(isFavorite(view.result.current.state, catalog)).toBe(true); // el otro espacio no se toca
    expect(haptic).toHaveBeenCalledTimes(1);
    await answer({ status: 'ok', data: { ...personal, favorite: true } });
    expect(request.mock.calls[0][0]).toMatchObject({ method: 'PUT', body: personal });
    expect(isFavorite(view.result.current.state, personal)).toBe(true);
    expect(changed).toHaveBeenCalledTimes(1);
    view.rerender({ value: library(ok([], ['ol:a'])) }); // otro dispositivo lo sacó
    expect(isFavorite(view.result.current.state, personal)).toBe(false);
    expect(announce).not.toHaveBeenCalled();
  });

  it('desmarca con DELETE y no repite mientras espera', async () => {
    const answer = pending(), view = mount(library(ok([id], [])));
    act(() => { void view.result.current.toggle(personal); void view.result.current.toggle(personal); });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0].method).toBe('DELETE');
    expect(isFavorite(view.result.current.state, personal)).toBe(false);
    await answer({ status: 'ok', data: { ...personal, favorite: false } });
    expect(isFavorite(view.result.current.state, personal)).toBe(false);
  });

  it.each([
    [{ status: 'unavailable', reason: 'network', meta: meta(null) }, 'No pudimos guardarlo en favoritos. Probá de nuevo.'],
    [{ status: 'not_found', message: 'Ejercicio no encontrado.', meta: meta(404) }, 'Ese ejercicio ya no está disponible.'],
  ])('si falla vuelve a como estaba, avisa y relee', async (result, message) => {
    const answer = pending(), view = mount(library(ok([], [])));
    act(() => { void view.result.current.toggle(personal); });
    await answer(result);
    expect(isFavorite(view.result.current.state, personal)).toBe(false);
    expect(announce).toHaveBeenCalledWith(message, { error: true });
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('si falla después de un cambio confirmado sin relectura, vuelve a lo confirmado; con otra lectura, manda ella', async () => {
    const network = { status: 'unavailable', reason: 'network', meta: meta(null) };
    const view = mount(library(ok([], [])));
    request.mockResolvedValueOnce({ status: 'ok', data: { ...personal, favorite: true } }).mockResolvedValueOnce(network);
    await act(async () => { await view.result.current.toggle(personal); });
    await act(async () => { await view.result.current.toggle(personal); });
    expect(request.mock.calls.map(([options]) => options.method)).toEqual(['PUT', 'DELETE']);
    expect(announce).toHaveBeenCalledWith('No pudimos sacarlo de favoritos. Probá de nuevo.', { error: true });
    expect(isFavorite(view.result.current.state, personal)).toBe(true); // el servidor lo sigue teniendo
    const answer = pending();
    act(() => { void view.result.current.toggle(personal); });
    view.rerender({ value: library(ok([], ['ol:b'])) });
    await answer(network);
    expect(isFavorite(view.result.current.state, personal)).toBe(false);
  });

  it.each([{ status: 'unauthorized', meta: meta(401) }, { status: 'unavailable', reason: 'http', meta: meta(403) }])('401/403 al escribir descarta todo, sin aviso', async (result) => {
    const answer = pending(), current = library(ok([id], ['ol:a'])), view = mount(current);
    act(() => { void view.result.current.toggle(catalog); });
    await answer(result);
    expect(view.result.current.state).toEqual({ status: 'unknown' });
    expect(announce).not.toHaveBeenCalled();
    view.rerender({ value: library(ok([id], ['ol:a'])) }); // acceso recuperado con una lectura nueva
    expect(isFavorite(view.result.current.state, catalog)).toBe(true);
  });

  it('una lectura que llega durante la escritura no pisa lo optimista', async () => {
    const answer = pending(), view = mount(library(ok([], [])));
    act(() => { void view.result.current.toggle(personal); });
    view.rerender({ value: library(ok([], ['ol:b'])) });
    expect(isFavorite(view.result.current.state, personal)).toBe(true);
    expect(isFavorite(view.result.current.state, { kind: 'catalog', id: 'ol:b' })).toBe(true);
    await answer({ status: 'ok', data: { ...personal, favorite: true } });
    expect(isFavorite(view.result.current.state, personal)).toBe(true);
  });

  it('sin favoritos en la lectura conserva lo confirmado como viejo; sin ninguna, no se sabe ni se escribe', async () => {
    const view = mount(library(ok([id], [])));
    view.rerender({ value: library({ status: 'unavailable' }) });
    expect(view.result.current.state.status).toBe('stale');
    expect(isFavorite(view.result.current.state, personal)).toBe(true);
    view.rerender({ value: library({ status: 'unavailable' }, { denied: true }) });
    expect(view.result.current.state.status).toBe('unknown');
    const never = mount(library({ status: 'unavailable' }));
    await act(async () => { await never.result.current.toggle(personal); });
    expect(request).not.toHaveBeenCalled();
  });

  it('interruptor apagado: ni estado ni escritura', async () => {
    mockEnabled = false;
    const view = mount(library(ok([id], [])));
    expect(view.result.current.state).toEqual({ status: 'unknown' });
    await act(async () => { await view.result.current.toggle(personal); });
    expect(request).not.toHaveBeenCalled();
  });
});
