import { describe, expect, it, jest } from '@jest/globals';
import type { MobileApiClient } from './client';
import { fetchMobileTrainingExercisesWithCatalog, parseMobileTrainingExercisesWithCatalogResponse, writeMobileExerciseFavorite } from './exercise-favorites';

const id = '22222222-2222-4222-8222-222222222222';
const base = { catalog: { status: 'ok', data: { exercises: [], routines: [] } }, catalogLinks: { status: 'ok', data: { links: [] } } };
const favorites = (value: unknown) => parseMobileTrainingExercisesWithCatalogResponse({ ...base, favorites: value })?.favorites;
const ok = (personal: unknown, catalog: unknown) => ({ status: 'ok', data: { personal, catalog } });

describe('API de favoritos', () => {
  it('vacío ≠ no disponible; mal formado o ausente no rompe la biblioteca', () => {
    expect(favorites(ok([], []))).toEqual(ok([], []));
    expect(favorites(ok([id], ['ol:a']))).toEqual(ok([id], ['ol:a']));
    for (const bad of [undefined, { status: 'unavailable' }, ok(['x'], []), ok([], [id]), ok([id, id], []), ok([], undefined)]) expect(favorites(bad)).toEqual({ status: 'unavailable' });
    expect(parseMobileTrainingExercisesWithCatalogResponse(base)?.catalog.status).toBe('ok');
    expect(parseMobileTrainingExercisesWithCatalogResponse({})).toBeUndefined();
  });

  it('lee vínculos y favoritos en un solo pedido opt-in', async () => {
    const read = jest.fn(async () => ({ status: 'ok' }));
    await fetchMobileTrainingExercisesWithCatalog({ read } as unknown as MobileApiClient);
    expect(read).toHaveBeenCalledWith(expect.objectContaining({ path: '/api/mobile/v1/training/exercises?catalogLinks=1&favorites=1' }));
  });

  it('PUT marca y DELETE saca, y solo acepta la confirmación de lo pedido', async () => {
    const request = jest.fn<(options: { method: string; path: string; body: unknown; parse: (value: unknown) => unknown }) => Promise<unknown>>(async () => ({ status: 'ok' }));
    const client = { request } as unknown as MobileApiClient, target = { kind: 'catalog' as const, id: 'ol:a' };
    await writeMobileExerciseFavorite(client, target, true);
    await writeMobileExerciseFavorite(client, target, false);
    const [mark, unmark] = request.mock.calls.map(([options]) => options);
    expect([mark.method, unmark.method]).toEqual(['PUT', 'DELETE']);
    expect(mark).toMatchObject({ path: '/api/mobile/v1/training/exercise-favorites', body: target });
    expect(mark.parse({ ...target, favorite: true })).toEqual({ ...target, favorite: true });
    for (const other of [{ ...target, favorite: false }, { ...target, id: 'ol:b', favorite: true }, { kind: 'personal', id: 'ol:a', favorite: true }, null]) expect(mark.parse(other)).toBeUndefined();
  });
});
