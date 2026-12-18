import { describe, expect, it, jest } from '@jest/globals';

import type { MobileApiClient, MobileApiRequestOptions } from '@/api/client';
import type { MobileCatalogLink, MobileCatalogLinkState } from '@/api/exercise-catalog-links';
import type { MobileTrainingExercise } from '@/api/exercises';
import type { MobileApiMutationResult, MobileApiResultMeta } from '@/api/results';
import { MISSING_CATALOG } from './bundled-catalog';
import {
  clearCatalogLink,
  createFromCatalog,
  personalMutationFromCatalog,
  planCreateFromCatalog,
  setCatalogLink,
} from './catalog-link-actions';
import { UNKNOWN_CATALOG_LINKS, expectedLinkVersion, linkFor, type CatalogLinksState } from './catalog-link-state';
import type { BundledCatalog, CatalogEntry } from './catalog-types';

type AnyResult = MobileApiMutationResult<unknown>;

const idA = '22222222-2222-4222-8222-222222222222';
const idB = '33333333-3333-4333-8333-333333333333';
const idC = '44444444-4444-4444-8444-444444444444';
const idD = '55555555-5555-4555-8555-555555555555';
const BENCH_REF = 'ol:press-banca-barra';
const INCLINE_REF = 'ol:press-inclinado-barra';

function meta(httpStatus: number | null, outcome: MobileApiResultMeta['outcome']): MobileApiResultMeta {
  return { durationMs: 5, httpStatus, outcome };
}
const ok = (data: unknown): AnyResult => ({ status: 'ok', data, meta: meta(200, 'ok') });
const linkChanged = (current: MobileCatalogLinkState): AnyResult => ({
  status: 'conflict', code: 'CATALOG_LINK_CHANGED', message: 'El vínculo cambió.', data: current, meta: meta(409, 'conflict'),
});
const archived: AnyResult = { status: 'conflict', code: 'EXERCISE_ARCHIVED', message: 'Archivado.', meta: meta(409, 'conflict') };
const notFound: AnyResult = { status: 'not_found', message: 'No existe.', meta: meta(404, 'not_found') };
const validation: AnyResult = { status: 'validation', message: 'Referencia inválida.', meta: meta(400, 'validation') };
const network: AnyResult = { status: 'unavailable', reason: 'network', meta: meta(null, 'unavailable') };
const server: AnyResult = { status: 'unavailable', reason: 'server', meta: meta(503, 'unavailable') };
const denials: [string, AnyResult][] = [
  ['unauthorized', { status: 'unauthorized', meta: meta(401, 'unauthorized') }],
  ['auth_required', { status: 'auth_required', meta: meta(null, 'auth_required') }],
  ['unavailable 403', { status: 'unavailable', reason: 'invalid_response', meta: meta(403, 'unavailable') }],
];

function fakeClient(...results: AnyResult[]) {
  const queue = [...results];
  const request = jest.fn<(options: MobileApiRequestOptions<unknown>) => Promise<AnyResult>>(async () => {
    const next = queue.shift();
    if (!next) throw new Error('unexpected extra request');
    return next;
  });
  const client = { read: jest.fn(), request } as unknown as MobileApiClient;
  return { client, request };
}

function sent(request: ReturnType<typeof fakeClient>['request'], index: number) {
  const options = request.mock.calls[index]?.[0];
  if (!options) throw new Error(`no request #${index}`);
  return { method: options.method, path: options.path, body: options.body };
}

function link(exerciseId: string, catalogRef: string, linkVersion: number, catalogVersion = 7): MobileCatalogLink {
  return { exerciseId, catalogRef, catalogVersion, linkVersion, linkedAt: '2026-12-18T10:00:00.000Z' };
}

function entry(overrides: Partial<CatalogEntry> & Pick<CatalogEntry, 'ref' | 'nameEs'>): CatalogEntry {
  return {
    status: 'active', aliases: [], implement: null, muscleGroup: null, primary: [], secondary: [], pattern: null,
    images: { start: null, end: null, single: null }, ...overrides,
  };
}

const bench = entry({
  ref: BENCH_REF, nameEs: 'Press de banca', aliases: ['Press banca plano', 'Banca plana'], implement: 'Barra',
  muscleGroup: 'pecho', primary: ['pecho'], secondary: ['triceps', 'deltoides-anterior'], pattern: 'empuje-horizontal',
});
const catalog: BundledCatalog = { status: 'ready', version: 7, entries: [bench] };

function personal(id: string, name: string, isActive = true): MobileTrainingExercise {
  return {
    id, name, isActive, muscleGroup: 'pecho', muscleGroupLabel: null, implement: 'Barra', weightMode: 'Peso total',
    suggestedSets: null, suggestedReps: null, suggestedWeight: null, suggestedRir: null, suggestedRestMinSeconds: null,
    suggestedRestMaxSeconds: null, notes: null, routineIds: [], updatedAt: '2026-12-18T10:00:00.000Z',
  };
}

const readyEmpty: CatalogLinksState = { status: 'ready', byExercise: {} };
const linkedToIncline: CatalogLinksState = {
  status: 'ready',
  byExercise: { [idA]: { link: link(idA, INCLINE_REF, 2), linkVersion: 2 } },
};

describe('setCatalogLink', () => {
  const input = { exerciseId: idA, entry: bench, catalogVersion: 7 };

  it('links with the expected version (null without a row) and applies the server state', async () => {
    const target = { link: link(idA, BENCH_REF, 1), linkVersion: 1 };
    const { client, request } = fakeClient(ok(target));
    const result = await setCatalogLink(client, readyEmpty, input);
    expect(result).toEqual({ kind: 'done', current: target, state: { status: 'ready', byExercise: { [idA]: target } } });
    expect(request).toHaveBeenCalledTimes(1);
    expect(sent(request, 0)).toEqual({
      method: 'PUT',
      path: `/api/mobile/v1/training/exercises/${idA}/catalog-link`,
      body: { catalogRef: BENCH_REF, catalogVersion: 7, expectedLinkVersion: null },
    });
  });

  it('needs a read when links are unknown, and makes no request', async () => {
    const { client, request } = fakeClient();
    expect(await setCatalogLink(client, UNKNOWN_CATALOG_LINKS, input)).toEqual({ kind: 'needs_read', state: { status: 'unknown' } });
    expect(request).not.toHaveBeenCalled();
  });

  it('on 409 applies the truth and retries exactly once with current.linkVersion', async () => {
    const truth = { link: link(idA, 'ol:remo-barra', 3), linkVersion: 3 };
    const target = { link: link(idA, BENCH_REF, 4), linkVersion: 4 };
    const { client, request } = fakeClient(linkChanged(truth), ok(target));
    const result = await setCatalogLink(client, linkedToIncline, input);
    expect(result).toEqual({ kind: 'done', current: target, state: { status: 'ready', byExercise: { [idA]: target } } });
    expect(request).toHaveBeenCalledTimes(2);
    expect(sent(request, 0).body).toEqual({ catalogRef: BENCH_REF, catalogVersion: 7, expectedLinkVersion: 2 });
    expect(sent(request, 1).body).toEqual({ catalogRef: BENCH_REF, catalogVersion: 7, expectedLinkVersion: 3 });
  });

  it('on 409 with a never-linked truth retries with expectedLinkVersion null', async () => {
    const target = { link: link(idA, BENCH_REF, 1), linkVersion: 1 };
    const { client, request } = fakeClient(linkChanged({ link: null, linkVersion: null }), ok(target));
    expect((await setCatalogLink(client, linkedToIncline, input)).kind).toBe('done');
    expect(sent(request, 1).body).toEqual(expect.objectContaining({ expectedLinkVersion: null }));
  });

  it('a 409 whose current already equals the target is done with one request', async () => {
    const truth = { link: link(idA, BENCH_REF, 5), linkVersion: 5 };
    const { client, request } = fakeClient(linkChanged(truth));
    const result = await setCatalogLink(client, linkedToIncline, input);
    expect(result).toEqual({ kind: 'done', current: truth, state: { status: 'ready', byExercise: { [idA]: truth } } });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('a 409 with the same ref but another catalogVersion is not the target and retries', async () => {
    const truth = { link: link(idA, BENCH_REF, 5, 6), linkVersion: 5 };
    const target = { link: link(idA, BENCH_REF, 6), linkVersion: 6 };
    const { client, request } = fakeClient(linkChanged(truth), ok(target));
    expect((await setCatalogLink(client, linkedToIncline, input)).kind).toBe('done');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('two 409s return conflict with the latest truth applied, never a third request', async () => {
    const first = { link: link(idA, 'ol:remo-barra', 3), linkVersion: 3 };
    const second = { link: link(idA, 'ol:sentadilla-barra', 4), linkVersion: 4 };
    const { client, request } = fakeClient(linkChanged(first), linkChanged(second), ok({ link: link(idA, BENCH_REF, 5), linkVersion: 5 }));
    const result = await setCatalogLink(client, linkedToIncline, input);
    expect(result).toEqual({ kind: 'conflict', current: second, state: { status: 'ready', byExercise: { [idA]: second } } });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('archived, not_found and validation keep the state', async () => {
    const a = fakeClient(archived);
    expect(await setCatalogLink(a.client, linkedToIncline, input)).toEqual({ kind: 'archived', state: linkedToIncline });
    const n = fakeClient(notFound);
    expect(await setCatalogLink(n.client, linkedToIncline, input)).toEqual({ kind: 'not_found', state: linkedToIncline });
    const v = fakeClient(validation);
    expect(await setCatalogLink(v.client, linkedToIncline, input))
      .toEqual({ kind: 'validation', state: linkedToIncline, message: 'Referencia inválida.' });
    expect(a.request).toHaveBeenCalledTimes(1);
    expect(n.request).toHaveBeenCalledTimes(1);
    expect(v.request).toHaveBeenCalledTimes(1);
  });

  it.each(denials)('denial via %s returns denied and discards the state', async (_label, denial) => {
    const { client, request } = fakeClient(denial);
    expect(await setCatalogLink(client, linkedToIncline, input)).toEqual({ kind: 'denied', state: { status: 'unknown' } });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('a denial on the retry after a 409 also discards the state', async () => {
    const { client, request } = fakeClient(linkChanged({ link: null, linkVersion: 3 }), denials[0]![1]);
    expect(await setCatalogLink(client, linkedToIncline, input)).toEqual({ kind: 'denied', state: { status: 'unknown' } });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('an auth outage without HTTP answer is not a denial: ambiguous', async () => {
    const { client } = fakeClient({ status: 'unavailable', reason: 'auth', meta: meta(null, 'unavailable') });
    expect((await setCatalogLink(client, linkedToIncline, input)).kind).toBe('ambiguous');
  });

  it.each([['network', network], ['server', server]])('%s failure is ambiguous, no retry, state stale', async (_label, failure) => {
    const { client, request } = fakeClient(failure, ok({ link: link(idA, BENCH_REF, 3), linkVersion: 3 }));
    const result = await setCatalogLink(client, linkedToIncline, input);
    expect(result).toEqual({ kind: 'ambiguous', state: { status: 'stale', byExercise: linkedToIncline.status === 'ready' ? linkedToIncline.byExercise : {} } });
    expect(request).toHaveBeenCalledTimes(1);
    expect(linkFor(result.state, idA)?.catalogRef).toBe(INCLINE_REF);
  });

  it('a retired entry returns retired without a request', async () => {
    const { client, request } = fakeClient();
    const retired = { ...bench, status: 'retired' as const };
    expect(await setCatalogLink(client, readyEmpty, { ...input, entry: retired })).toEqual({ kind: 'retired', state: readyEmpty });
    expect(await setCatalogLink(client, UNKNOWN_CATALOG_LINKS, { ...input, entry: retired })).toEqual({ kind: 'retired', state: UNKNOWN_CATALOG_LINKS });
    expect(request).not.toHaveBeenCalled();
  });
});

describe('clearCatalogLink', () => {
  it('unlinks with DELETE and keeps the returned version for the next CAS', async () => {
    const { client, request } = fakeClient(ok({ link: null, linkVersion: 3 }));
    const result = await clearCatalogLink(client, linkedToIncline, idA);
    expect(result).toEqual({
      kind: 'done', current: { link: null, linkVersion: 3 },
      state: { status: 'ready', byExercise: { [idA]: { link: null, linkVersion: 3 } } },
    });
    expect(sent(request, 0)).toEqual({
      method: 'DELETE', path: `/api/mobile/v1/training/exercises/${idA}/catalog-link`, body: { expectedLinkVersion: 2 },
    });
    expect(linkFor(result.state, idA)).toBeNull();
    expect(expectedLinkVersion(result.state, idA)).toBe(3);
  });

  it('a 409 whose current is already unlinked is done with one request', async () => {
    const { client, request } = fakeClient(linkChanged({ link: null, linkVersion: 4 }));
    const result = await clearCatalogLink(client, linkedToIncline, idA);
    expect(result).toEqual({
      kind: 'done', current: { link: null, linkVersion: 4 },
      state: { status: 'ready', byExercise: { [idA]: { link: null, linkVersion: 4 } } },
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('retries once with the new version after a 409 still linked', async () => {
    const truth = { link: link(idA, 'ol:remo-barra', 4), linkVersion: 4 };
    const { client, request } = fakeClient(linkChanged(truth), ok({ link: null, linkVersion: 5 }));
    expect((await clearCatalogLink(client, linkedToIncline, idA)).kind).toBe('done');
    expect(request).toHaveBeenCalledTimes(2);
    expect(sent(request, 1).body).toEqual({ expectedLinkVersion: 4 });
  });

  it('two 409s still linked return conflict after exactly 2 requests', async () => {
    const first = { link: link(idA, 'ol:remo-barra', 4), linkVersion: 4 };
    const second = { link: link(idA, 'ol:remo-barra', 5), linkVersion: 5 };
    const { client, request } = fakeClient(linkChanged(first), linkChanged(second), ok({ link: null, linkVersion: 6 }));
    expect(await clearCatalogLink(client, linkedToIncline, idA))
      .toEqual({ kind: 'conflict', current: second, state: { status: 'ready', byExercise: { [idA]: second } } });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('needs a read when unknown', async () => {
    const { client, request } = fakeClient();
    expect((await clearCatalogLink(client, UNKNOWN_CATALOG_LINKS, idA)).kind).toBe('needs_read');
    expect(request).not.toHaveBeenCalled();
  });
});

describe('planCreateFromCatalog', () => {
  it('retired entries are never offered', () => {
    expect(planCreateFromCatalog({ ...bench, status: 'retired' }, [], readyEmpty)).toEqual({ kind: 'retired' });
  });

  it('opens the active personal already linked to this ref instead of duplicating', () => {
    const mine = personal(idA, 'Mi press');
    const links: CatalogLinksState = { status: 'ready', byExercise: { [idA]: { link: link(idA, BENCH_REF, 1), linkVersion: 1 } } };
    expect(planCreateFromCatalog(bench, [mine], links)).toEqual({ kind: 'already-linked', personal: mine });
  });

  it('an archived personal linked to the ref does not count as already linked', () => {
    const archivedMine = personal(idA, 'Mi press viejo', false);
    const links: CatalogLinksState = { status: 'ready', byExercise: { [idA]: { link: link(idA, BENCH_REF, 1), linkVersion: 1 } } };
    expect(planCreateFromCatalog(bench, [archivedMine], links).kind).toBe('create');
  });

  it('suggests linking an active unlinked personal with the same name (case insensitive)', () => {
    const same = personal(idA, 'press de banca');
    expect(planCreateFromCatalog(bench, [same, personal(idB, 'Sentadilla')], readyEmpty)).toEqual({
      kind: 'suggest-link', candidates: [same], mutation: personalMutationFromCatalog(bench), nameOwner: same,
    });
  });

  it('suggests linking via alias, only active and unlinked personals', () => {
    const aliasActive = personal(idA, 'Press banca plano');
    const aliasArchived = personal(idB, 'Banca plana', false);
    const nameLinkedElsewhere = personal(idC, 'Press de banca');
    const links: CatalogLinksState = {
      status: 'ready', byExercise: { [idC]: { link: link(idC, INCLINE_REF, 1), linkVersion: 1 } },
    };
    const plan = planCreateFromCatalog(bench, [aliasActive, aliasArchived, nameLinkedElsewhere], links);
    expect(plan).toEqual({
      kind: 'suggest-link', candidates: [aliasActive], mutation: personalMutationFromCatalog(bench), nameOwner: nameLinkedElsewhere,
    });
  });

  it('suggest-link names the archived owner of the catalog name, so «crear igual» is not offered blindly', () => {
    const aliasActive = personal(idA, 'Press banca plano');
    const archivedOwner = personal(idB, 'Press de banca', false);
    expect(planCreateFromCatalog(bench, [aliasActive, archivedOwner], readyEmpty)).toEqual({
      kind: 'suggest-link', candidates: [aliasActive], mutation: personalMutationFromCatalog(bench), nameOwner: archivedOwner,
    });
  });

  it('suggest-link without a name owner has nameOwner null', () => {
    const aliasActive = personal(idA, 'Press banca plano');
    expect(planCreateFromCatalog(bench, [aliasActive], readyEmpty)).toEqual({
      kind: 'suggest-link', candidates: [aliasActive], mutation: personalMutationFromCatalog(bench), nameOwner: null,
    });
  });

  it('suggests restoring the archived personal that owns the name', () => {
    const archivedOwner = personal(idA, 'Press de banca', false);
    expect(planCreateFromCatalog(bench, [archivedOwner, personal(idB, 'Remo con barra')], readyEmpty))
      .toEqual({ kind: 'suggest-restore', personal: archivedOwner });
  });

  it('name-taken when an active personal linked to another ref owns the name', () => {
    const owner = personal(idA, 'PRESS DE BANCA');
    expect(planCreateFromCatalog(bench, [owner], linkedToIncline))
      .toEqual({ kind: 'name-taken', personal: owner, mutation: personalMutationFromCatalog(bench) });
  });

  it('creates when nothing matches, with a personal-only mutation', () => {
    expect(planCreateFromCatalog(bench, [personal(idA, 'Sentadilla'), personal(idB, 'Banca inclinada')], readyEmpty)).toEqual({
      kind: 'create',
      mutation: {
        name: 'Press de banca', muscleGroup: 'pecho', muscleGroupLabel: null, implement: 'Barra', weightMode: 'Peso total',
        suggestedSets: null, suggestedReps: null, suggestedWeight: null, suggestedRir: null,
        suggestedRestMinSeconds: null, suggestedRestMaxSeconds: null, notes: null,
      },
    });
  });

  it('with links unknown nothing counts as linked', () => {
    const mine = personal(idA, 'Mi press');
    const sameName = personal(idB, 'Press de banca');
    const realLinks: CatalogLinksState = {
      status: 'ready',
      byExercise: {
        [idA]: { link: link(idA, BENCH_REF, 1), linkVersion: 1 },
        [idB]: { link: link(idB, INCLINE_REF, 1), linkVersion: 1 },
      },
    };
    expect(planCreateFromCatalog(bench, [mine, sameName], realLinks)).toEqual({ kind: 'already-linked', personal: mine });
    expect(planCreateFromCatalog(bench, [mine, sameName], UNKNOWN_CATALOG_LINKS))
      .toEqual({ kind: 'suggest-link', candidates: [sameName], mutation: personalMutationFromCatalog(bench), nameOwner: sameName });
    expect(planCreateFromCatalog(bench, [mine], UNKNOWN_CATALOG_LINKS).kind).toBe('create');
  });
});

describe('createFromCatalog', () => {
  const mutation = personalMutationFromCatalog(bench);
  const input = { entry: bench, catalog, mutation, routineIds: [] as [], idempotencyKey: 'catalog-key-1' };

  it('created applies the link to a ready state and sends catalogLink with the catalog version', async () => {
    const created = personal(idD, 'Press de banca');
    const createdLink = link(idD, BENCH_REF, 1);
    const { client, request } = fakeClient(ok({ kind: 'created', exercise: created, catalogLink: createdLink, warning: 'Sin rutina.' }));
    const result = await createFromCatalog(client, readyEmpty, input);
    expect(result).toEqual({
      kind: 'created', exercise: created, link: createdLink, warning: 'Sin rutina.',
      state: { status: 'ready', byExercise: { [idD]: { link: createdLink, linkVersion: 1 } } },
    });
    expect(sent(request, 0)).toEqual({
      method: 'POST',
      path: '/api/mobile/v1/training/exercises',
      body: { exercise: mutation, routineIds: [], idempotencyKey: 'catalog-key-1', catalogLink: { catalogRef: BENCH_REF, catalogVersion: 7 } },
    });
  });

  it('created without warning omits the key; from unknown the state stays unknown', async () => {
    const created = personal(idD, 'Press de banca');
    const { client } = fakeClient(ok({ kind: 'created', exercise: created, catalogLink: link(idD, BENCH_REF, 1) }));
    const result = await createFromCatalog(client, UNKNOWN_CATALOG_LINKS, input);
    expect(result.kind).toBe('created');
    expect('warning' in result).toBe(false);
    expect(result.state).toEqual({ status: 'unknown' });
  });

  it('name_taken returns the existing exercise id', async () => {
    const { client } = fakeClient({
      status: 'conflict', code: 'EXERCISE_NAME_TAKEN', message: 'Nombre ocupado.',
      data: { kind: 'name_taken', existingExerciseId: idB }, meta: meta(409, 'conflict'),
    });
    expect(await createFromCatalog(client, readyEmpty, input)).toEqual({ kind: 'name_taken', state: readyEmpty, existingExerciseId: idB });
  });

  it('catalog missing returns catalog_missing with no request', async () => {
    const { client, request } = fakeClient();
    expect(await createFromCatalog(client, readyEmpty, { ...input, catalog: MISSING_CATALOG }))
      .toEqual({ kind: 'catalog_missing', state: readyEmpty });
    expect(request).not.toHaveBeenCalled();
  });

  it('retired entry returns retired with no request', async () => {
    const { client, request } = fakeClient();
    expect((await createFromCatalog(client, readyEmpty, { ...input, entry: { ...bench, status: 'retired' } })).kind).toBe('retired');
    expect(request).not.toHaveBeenCalled();
  });

  it('validation returns the message', async () => {
    const { client } = fakeClient(validation);
    expect(await createFromCatalog(client, readyEmpty, input)).toEqual({ kind: 'validation', state: readyEmpty, message: 'Referencia inválida.' });
  });

  it('404 is a definite not_found (no retry, state kept)', async () => {
    const { client, request } = fakeClient(notFound, ok({}));
    expect(await createFromCatalog(client, readyEmpty, input)).toEqual({ kind: 'not_found', state: readyEmpty, message: 'No existe.' });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('IDEMPOTENCY_KEY_REUSED is failed (not retryable)', async () => {
    const { client } = fakeClient({ status: 'conflict', code: 'IDEMPOTENCY_KEY_REUSED', message: 'Clave usada.', meta: meta(409, 'conflict') });
    expect(await createFromCatalog(client, readyEmpty, input)).toEqual({ kind: 'failed', state: readyEmpty });
  });

  it.each(denials)('denial via %s discards the state', async (_label, denial) => {
    const { client } = fakeClient(denial);
    expect(await createFromCatalog(client, linkedToIncline, input)).toEqual({ kind: 'denied', state: { status: 'unknown' } });
  });

  it('network failure is ambiguous with the state stale, one request', async () => {
    const { client, request } = fakeClient(network, ok({}));
    expect(await createFromCatalog(client, linkedToIncline, input)).toEqual({
      kind: 'ambiguous',
      state: { status: 'stale', byExercise: linkedToIncline.status === 'ready' ? linkedToIncline.byExercise : {} },
    });
    expect(request).toHaveBeenCalledTimes(1);
  });
});
