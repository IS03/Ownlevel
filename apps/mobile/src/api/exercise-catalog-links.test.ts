import { describe, expect, it, jest } from '@jest/globals';

import { createMobileApiClient, type MobileApiAuthPort } from './client';
import {
  createMobileTrainingExerciseFromCatalog,
  deleteMobileTrainingExerciseCatalogLink,
  parseCatalogLinkStateBody,
  parseCreateFromCatalogResponse,
  parseMobileTrainingExercisesWithLinksResponse,
  putMobileTrainingExerciseCatalogLink,
} from './exercise-catalog-links';
import { fetchMobileTrainingExercisesWithCatalog } from './exercise-favorites';
import {
  fetchMobileTrainingExercises,
  parseMobileTrainingExercisesResponse,
  type MobileTrainingExerciseMutation,
} from './exercises';

const routineId = '11111111-1111-4111-8111-111111111111';
const exerciseId = '22222222-2222-4222-8222-222222222222';
const otherId = '33333333-3333-4333-8333-333333333333';
const exercise = {
  id: exerciseId,
  name: 'Press de banca',
  muscleGroup: 'pecho',
  muscleGroupLabel: null,
  implement: 'Barra',
  weightMode: 'Peso total',
  suggestedSets: 3,
  suggestedReps: 8,
  suggestedWeight: 60,
  suggestedRir: 2,
  suggestedRestMinSeconds: 90,
  suggestedRestMaxSeconds: 120,
  notes: null,
  isActive: true,
  routineIds: [routineId],
  updatedAt: '2026-12-18T10:00:00.000Z',
};
const routine = { id: routineId, name: 'EMPUJE', color: 'violet' };
const catalog = { status: 'ok', data: { exercises: [exercise], routines: [routine] } } as const;
const link = {
  exerciseId,
  catalogRef: 'ol:press-banca-barra',
  catalogVersion: 3,
  linkVersion: 2,
  linkedAt: '2026-12-18T10:00:00.000Z',
};
const otherLink = { ...link, exerciseId: otherId, catalogRef: 'ol:sentadilla-barra', linkVersion: 1 };
const mutation: MobileTrainingExerciseMutation = {
  name: 'Press de banca',
  muscleGroup: 'pecho',
  muscleGroupLabel: null,
  implement: 'Barra',
  weightMode: 'Peso total',
  suggestedSets: null,
  suggestedReps: null,
  suggestedWeight: null,
  suggestedRir: null,
  suggestedRestMinSeconds: null,
  suggestedRestMaxSeconds: null,
  notes: null,
};

function response(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function realClient(...responses: (Response | Error)[]) {
  const fetcher = jest.fn<typeof fetch>();
  for (const next of responses) {
    if (next instanceof Error) fetcher.mockRejectedValueOnce(next);
    else fetcher.mockResolvedValueOnce(next);
  }
  const auth: MobileApiAuthPort = {
    getAccessToken: jest.fn(async () => ({ status: 'ok', accessToken: 'test-access-token' } as const)),
    revalidateAfterUnauthorized: jest.fn(async () => ({ status: 'invalid' } as const)),
  };
  const client = createMobileApiClient({
    auth,
    config: { appEnv: 'development', baseUrl: 'https://api.test', host: 'api.test', timeoutMs: 1_000 },
    fetchImplementation: fetcher,
    runtime: { appVersion: '1.0.0', build: '1', platform: 'ios' },
    telemetry: { record: () => undefined },
  });
  return { client, fetcher };
}

function sentRequest(fetcher: jest.Mock<typeof fetch>, index = 0) {
  const call = fetcher.mock.calls[index];
  if (!call) throw new Error(`no request #${index}`);
  const [url, init] = call;
  return {
    url: String(url),
    method: init?.method,
    body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body,
  };
}

describe('parseMobileTrainingExercisesWithLinksResponse', () => {
  it('parses the library and its links', () => {
    expect(parseMobileTrainingExercisesWithLinksResponse({
      catalog,
      catalogLinks: { status: 'ok', data: { links: [link] } },
    })).toEqual({ catalog, catalogLinks: { status: 'ok', data: { links: [link] } } });
  });

  it('keeps an empty list as ok with [] (empty is not unavailable)', () => {
    expect(parseMobileTrainingExercisesWithLinksResponse({
      catalog,
      catalogLinks: { status: 'ok', data: { links: [] } },
    })?.catalogLinks).toEqual({ status: 'ok', data: { links: [] } });
  });

  it('treats a missing catalogLinks key (old server) as unavailable while the library still parses', () => {
    expect(parseMobileTrainingExercisesWithLinksResponse({ catalog })).toEqual({
      catalog,
      catalogLinks: { status: 'unavailable' },
    });
  });

  it.each([
    ['malformed link (bad linkedAt)', { status: 'ok', data: { links: [{ ...link, linkedAt: 'ayer' }] } }],
    ['malformed link (linkVersion 0)', { status: 'ok', data: { links: [{ ...link, linkVersion: 0 }] } }],
    ['malformed link (non-uuid exerciseId)', { status: 'ok', data: { links: [{ ...link, exerciseId: 'abc' }] } }],
    ['bad ref (provider style id)', { status: 'ok', data: { links: [{ ...link, catalogRef: '0001' }] } }],
    ['bad ref (uppercase)', { status: 'ok', data: { links: [{ ...link, catalogRef: 'ol:Press' }] } }],
    ['duplicate exerciseId', { status: 'ok', data: { links: [link, { ...link, catalogRef: 'ol:otro', linkVersion: 4 }] } }],
    ['status unavailable', { status: 'unavailable' }],
    ['links not an array', { status: 'ok', data: { links: null } }],
    ['not an object', 'ok'],
  ])('isolates %s as catalogLinks unavailable', (_label, catalogLinks) => {
    expect(parseMobileTrainingExercisesWithLinksResponse({ catalog, catalogLinks })).toEqual({
      catalog,
      catalogLinks: { status: 'unavailable' },
    });
  });

  it('keeps library unavailable distinct with links still parsed', () => {
    expect(parseMobileTrainingExercisesWithLinksResponse({
      catalog: { status: 'unavailable' },
      catalogLinks: { status: 'ok', data: { links: [] } },
    })).toEqual({ catalog: { status: 'unavailable' }, catalogLinks: { status: 'ok', data: { links: [] } } });
  });

  it('rejects the whole response when catalog is invalid', () => {
    const catalogLinks = { status: 'ok', data: { links: [link] } };
    expect(parseMobileTrainingExercisesWithLinksResponse({ catalogLinks })).toBeUndefined();
    expect(parseMobileTrainingExercisesWithLinksResponse({ catalog: { status: 'ok' }, catalogLinks })).toBeUndefined();
    expect(parseMobileTrainingExercisesWithLinksResponse({
      catalog: { status: 'ok', data: { exercises: [{ ...exercise, id: 'x' }], routines: [] } },
      catalogLinks,
    })).toBeUndefined();
    expect(parseMobileTrainingExercisesWithLinksResponse(null)).toBeUndefined();
  });
});

describe('parseCatalogLinkStateBody', () => {
  it('parses a linked state', () => {
    expect(parseCatalogLinkStateBody({ link, linkVersion: 2 })).toEqual({ link, linkVersion: 2 });
  });

  it('parses an unlinked state with a known version', () => {
    expect(parseCatalogLinkStateBody({ link: null, linkVersion: 3 })).toEqual({ link: null, linkVersion: 3 });
  });

  it('parses a never-linked state', () => {
    expect(parseCatalogLinkStateBody({ link: null, linkVersion: null })).toEqual({ link: null, linkVersion: null });
  });

  it('unwraps the 409 { current } wrapper', () => {
    expect(parseCatalogLinkStateBody({
      current: { link, linkVersion: 2 },
      error: 'CATALOG_LINK_CHANGED',
      message: 'El vínculo cambió.',
    })).toEqual({ link, linkVersion: 2 });
    expect(parseCatalogLinkStateBody({ current: { link: null, linkVersion: null } })).toEqual({ link: null, linkVersion: null });
  });

  it('rejects a link whose linkVersion differs from the state linkVersion', () => {
    expect(parseCatalogLinkStateBody({ link, linkVersion: 3 })).toBeUndefined();
    expect(parseCatalogLinkStateBody({ link, linkVersion: null })).toBeUndefined();
  });

  it('rejects malformed states', () => {
    expect(parseCatalogLinkStateBody({ link: null })).toBeUndefined();
    expect(parseCatalogLinkStateBody({ link: null, linkVersion: 0 })).toBeUndefined();
    expect(parseCatalogLinkStateBody({ link: null, linkVersion: 1.5 })).toBeUndefined();
    expect(parseCatalogLinkStateBody({ link: { ...link, catalogRef: 'x' }, linkVersion: 2 })).toBeUndefined();
    expect(parseCatalogLinkStateBody({ current: null })).toBeUndefined();
    expect(parseCatalogLinkStateBody({ error: 'CATALOG_LINK_CHANGED', message: 'x' })).toBeUndefined();
    expect(parseCatalogLinkStateBody(undefined)).toBeUndefined();
  });
});

describe('parseCreateFromCatalogResponse', () => {
  const createdLink = { ...link, linkVersion: 1 };

  it('parses a created exercise with its link', () => {
    expect(parseCreateFromCatalogResponse({ exercise, catalogLink: createdLink })).toEqual({
      kind: 'created',
      exercise,
      catalogLink: createdLink,
    });
    expect(parseCreateFromCatalogResponse({ exercise, catalogLink: createdLink, warning: 'Sin rutina.' })).toEqual({
      kind: 'created',
      exercise,
      catalogLink: createdLink,
      warning: 'Sin rutina.',
    });
  });

  it('rejects a link for a different exercise or a missing link', () => {
    expect(parseCreateFromCatalogResponse({ exercise, catalogLink: { ...createdLink, exerciseId: otherId } })).toBeUndefined();
    expect(parseCreateFromCatalogResponse({ exercise })).toBeUndefined();
    expect(parseCreateFromCatalogResponse({ catalogLink: createdLink })).toBeUndefined();
  });

  it('parses name_taken with an id and with null', () => {
    expect(parseCreateFromCatalogResponse({ existingExerciseId: otherId, error: 'EXERCISE_NAME_TAKEN', message: 'x' }))
      .toEqual({ kind: 'name_taken', existingExerciseId: otherId });
    expect(parseCreateFromCatalogResponse({ existingExerciseId: null, error: 'EXERCISE_NAME_TAKEN', message: 'x' }))
      .toEqual({ kind: 'name_taken', existingExerciseId: null });
    expect(parseCreateFromCatalogResponse({ existingExerciseId: 'no-uuid', error: 'EXERCISE_NAME_TAKEN' })).toBeUndefined();
  });

  // The server (src/lib/mobile-api/exercise-catalog-links.ts, catalogLinkConflict) omits the
  // `existingExerciseId` key when it cannot resolve the existing exercise: it is still a name_taken, without id.
  it('parses name_taken when the server omits existingExerciseId (server never sends null)', () => {
    expect(parseCreateFromCatalogResponse({ error: 'EXERCISE_NAME_TAKEN', message: 'Ya tenés un ejercicio con ese nombre.' }))
      .toEqual({ kind: 'name_taken', existingExerciseId: null });
  });
});

describe('catalog link API through a real client', () => {
  it('requests the opt-in path for links', async () => {
    const { client, fetcher } = realClient(response(200, {
      catalog,
      catalogLinks: { status: 'ok', data: { links: [link] } },
    }));
    const result = await fetchMobileTrainingExercisesWithCatalog(client);
    expect(sentRequest(fetcher)).toEqual({
      url: 'https://api.test/api/mobile/v1/training/exercises?catalogLinks=1&favorites=1',
      method: 'GET',
      body: undefined,
    });
    expect(result).toEqual(expect.objectContaining({
      status: 'ok',
      data: { catalog, catalogLinks: { status: 'ok', data: { links: [link] } }, favorites: { status: 'unavailable' } },
    }));
  });

  it('old clients keep the plain path and exactly the previous shape, even if the server adds catalogLinks', async () => {
    const { client, fetcher } = realClient(response(200, {
      catalog,
      catalogLinks: { status: 'ok', data: { links: [link] } },
    }));
    const result = await fetchMobileTrainingExercises(client);
    const sent = sentRequest(fetcher);
    expect(sent.url).toBe('https://api.test/api/mobile/v1/training/exercises');
    expect(sent.url).not.toContain('?');
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(Object.keys(result.data)).toEqual(['catalog']);
    expect(result.data).toEqual(parseMobileTrainingExercisesResponse({ catalog }));
    expect(result.data).toEqual({ catalog });
  });

  it('PUT sends the target and expected version, with the id URL-encoded', async () => {
    const { client, fetcher } = realClient(response(200, { link, linkVersion: 2 }));
    const result = await putMobileTrainingExerciseCatalogLink(client, 'a/b c', {
      catalogRef: 'ol:press-banca-barra',
      catalogVersion: 3,
      expectedLinkVersion: null,
    });
    expect(sentRequest(fetcher)).toEqual({
      url: 'https://api.test/api/mobile/v1/training/exercises/a%2Fb%20c/catalog-link',
      method: 'PUT',
      body: { catalogRef: 'ol:press-banca-barra', catalogVersion: 3, expectedLinkVersion: null },
    });
    expect(result).toEqual(expect.objectContaining({ status: 'ok', data: { link, linkVersion: 2 } }));
  });

  it('DELETE sends only the expected version', async () => {
    const { client, fetcher } = realClient(response(200, { link: null, linkVersion: 3 }));
    const result = await deleteMobileTrainingExerciseCatalogLink(client, exerciseId, 2);
    expect(sentRequest(fetcher)).toEqual({
      url: `https://api.test/api/mobile/v1/training/exercises/${exerciseId}/catalog-link`,
      method: 'DELETE',
      body: { expectedLinkVersion: 2 },
    });
    expect(result).toEqual(expect.objectContaining({ status: 'ok', data: { link: null, linkVersion: 3 } }));
  });

  it('POST create-from-catalog sends catalogLink with only ref and version', async () => {
    const createdLink = { ...link, linkVersion: 1 };
    const { client, fetcher } = realClient(response(201, { exercise, catalogLink: createdLink }));
    const result = await createMobileTrainingExerciseFromCatalog(client, {
      exercise: mutation,
      routineIds: [],
      idempotencyKey: 'key-1',
      catalogLink: { catalogRef: 'ol:press-banca-barra', catalogVersion: 3 },
    });
    expect(sentRequest(fetcher)).toEqual({
      url: 'https://api.test/api/mobile/v1/training/exercises',
      method: 'POST',
      body: {
        exercise: mutation,
        routineIds: [],
        idempotencyKey: 'key-1',
        catalogLink: { catalogRef: 'ol:press-banca-barra', catalogVersion: 3 },
      },
    });
    expect(result).toEqual(expect.objectContaining({
      status: 'ok',
      data: { kind: 'created', exercise, catalogLink: createdLink },
    }));
  });

  it('409 CATALOG_LINK_CHANGED with readable current is a conflict carrying server truth', async () => {
    const { client } = realClient(response(409, {
      current: { link: otherLink, linkVersion: 1 },
      error: 'CATALOG_LINK_CHANGED',
      message: 'El vínculo cambió en otro lugar.',
    }));
    const result = await putMobileTrainingExerciseCatalogLink(client, otherId, {
      catalogRef: 'ol:press-banca-barra', catalogVersion: 3, expectedLinkVersion: null,
    });
    expect(result).toEqual({
      status: 'conflict',
      code: 'CATALOG_LINK_CHANGED',
      message: 'El vínculo cambió en otro lugar.',
      data: { link: otherLink, linkVersion: 1 },
      meta: expect.objectContaining({ httpStatus: 409, outcome: 'conflict' }),
    });
  });

  it('409 CATALOG_LINK_CHANGED without readable current is unavailable/invalid_response', async () => {
    const { client } = realClient(
      response(409, { error: 'CATALOG_LINK_CHANGED', message: 'El vínculo cambió.' }),
      response(409, { current: { link: { ...link, linkVersion: 9 }, linkVersion: 2 }, error: 'CATALOG_LINK_CHANGED' }),
    );
    for (let i = 0; i < 2; i += 1) {
      const result = await deleteMobileTrainingExerciseCatalogLink(client, exerciseId, 1);
      expect(result).toEqual({
        status: 'unavailable',
        reason: 'invalid_response',
        meta: expect.objectContaining({ httpStatus: 409 }),
      });
    }
  });

  it('409 EXERCISE_ARCHIVED is a conflict without data', async () => {
    const { client } = realClient(response(409, { error: 'EXERCISE_ARCHIVED', message: 'El ejercicio está archivado.' }));
    const result = await putMobileTrainingExerciseCatalogLink(client, exerciseId, {
      catalogRef: 'ol:press-banca-barra', catalogVersion: 3, expectedLinkVersion: 2,
    });
    expect(result).toEqual({
      status: 'conflict',
      code: 'EXERCISE_ARCHIVED',
      message: 'El ejercicio está archivado.',
      meta: expect.objectContaining({ httpStatus: 409 }),
    });
  });

  it('POST 409 EXERCISE_NAME_TAKEN is a conflict with name_taken data', async () => {
    const { client } = realClient(response(409, {
      existingExerciseId: otherId,
      error: 'EXERCISE_NAME_TAKEN',
      message: 'Ya tenés un ejercicio con ese nombre.',
    }));
    const result = await createMobileTrainingExerciseFromCatalog(client, {
      exercise: mutation, routineIds: [], idempotencyKey: 'key-2',
      catalogLink: { catalogRef: 'ol:press-banca-barra', catalogVersion: 3 },
    });
    expect(result.status).toBe('conflict');
    if (result.status !== 'conflict') return;
    expect(result.code).toBe('EXERCISE_NAME_TAKEN');
    expect(result.data).toEqual({ kind: 'name_taken', existingExerciseId: otherId });
    expect(result.data?.kind).toBe('name_taken');
  });

  // Same server body as the parser test above, through the real client.
  it('POST 409 EXERCISE_NAME_TAKEN without existingExerciseId is still a name_taken conflict', async () => {
    const { client } = realClient(response(409, { error: 'EXERCISE_NAME_TAKEN', message: 'Ya tenés un ejercicio con ese nombre.' }));
    const result = await createMobileTrainingExerciseFromCatalog(client, {
      exercise: mutation, routineIds: [], idempotencyKey: 'key-3',
      catalogLink: { catalogRef: 'ol:press-banca-barra', catalogVersion: 3 },
    });
    expect(result).toEqual(expect.objectContaining({
      status: 'conflict',
      code: 'EXERCISE_NAME_TAKEN',
      data: { kind: 'name_taken', existingExerciseId: null },
    }));
  });

  it('maps 400, 404, 401 and 5xx', async () => {
    const { client } = realClient(
      response(400, { error: 'VALIDATION_ERROR', message: 'Referencia inválida.' }),
      response(404, { error: 'NOT_FOUND', message: 'No existe.' }),
      response(401, { error: 'UNAUTHORIZED' }),
      response(503, { error: 'DATA_UNAVAILABLE' }),
      new Error('offline'),
    );
    const put = () => putMobileTrainingExerciseCatalogLink(client, exerciseId, {
      catalogRef: 'ol:press-banca-barra', catalogVersion: 3, expectedLinkVersion: 2,
    });
    expect(await put()).toEqual({ status: 'validation', message: 'Referencia inválida.', meta: expect.objectContaining({ httpStatus: 400 }) });
    expect(await put()).toEqual({ status: 'not_found', message: 'No existe.', meta: expect.objectContaining({ httpStatus: 404 }) });
    expect(await put()).toEqual({ status: 'unauthorized', meta: expect.objectContaining({ httpStatus: 401 }) });
    expect(await put()).toEqual({ status: 'unavailable', reason: 'server', meta: expect.objectContaining({ httpStatus: 503 }) });
    expect(await put()).toEqual({ status: 'unavailable', reason: 'network', meta: expect.objectContaining({ httpStatus: null }) });
  });

  it('a 200 with an unreadable state is invalid_response, never a fake success', async () => {
    const { client } = realClient(response(200, { link, linkVersion: 7 }));
    expect(await deleteMobileTrainingExerciseCatalogLink(client, exerciseId, 2)).toEqual({
      status: 'unavailable',
      reason: 'invalid_response',
      meta: expect.objectContaining({ httpStatus: 200 }),
    });
  });
});
