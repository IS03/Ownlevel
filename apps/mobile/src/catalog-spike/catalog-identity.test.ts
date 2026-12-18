import { describe, expect, it } from '@jest/globals';
import type { CatalogEntry } from './catalog-types';
import { linkedReference, linkPersonal, planAddDestination, planCreateFromCatalog, personalMutationFromCatalog, unlinkPersonal } from './catalog-identity';
import { PERSONAL_FIXTURES, PERSONAL_IDS, SUBSTITUTION_IDS, substitutionSession } from './personal-fixtures';

const entry = (overrides: Partial<CatalogEntry> = {}): CatalogEntry => ({
  ref: 'repdb:bench-press', source: 'repdb', status: 'active', nameEs: 'Press de banca con barra', aliases: ['press de banca', 'press plano'],
  nameEn: null, primary: ['pecho'], secondary: ['triceps'], implement: 'Barra', muscleGroup: 'pecho', pattern: 'bench-press',
  images: { start: null, end: null, single: null }, ...overrides,
});
const byId = (id: string) => PERSONAL_FIXTURES.find((personal) => personal.id === id)!;
const snapshot = () => JSON.stringify(PERSONAL_FIXTURES);

describe('create from catalog', () => {
  it('uses the existing create contract and nothing about the catalog', () => {
    const mutation = personalMutationFromCatalog(entry());
    expect(Object.keys(mutation).sort()).toEqual(['implement', 'muscleGroup', 'muscleGroupLabel', 'name', 'notes', 'suggestedReps', 'suggestedRestMaxSeconds',
      'suggestedRestMinSeconds', 'suggestedRir', 'suggestedSets', 'suggestedWeight', 'weightMode']);
    expect(mutation).toMatchObject({ name: 'Press de banca con barra', muscleGroup: 'pecho', implement: 'Barra', weightMode: 'Peso total' });
    expect(personalMutationFromCatalog(entry({ implement: 'Mancuernas' })).weightMode).toBe('Por mancuerna');
  });
  it('offers both homonyms instead of creating a duplicate, matching aliases too', () => {
    const plan = planCreateFromCatalog(entry(), PERSONAL_FIXTURES, {});
    expect(plan.kind).toBe('suggest-link');
    if (plan.kind === 'suggest-link') expect(plan.candidates.map((personal) => personal.id).sort()).toEqual([PERSONAL_IDS.benchBarbell, PERSONAL_IDS.benchDumbbell].sort());
  });
  it('never proposes an archived exercise and reports an existing link', () => {
    const pulldown = entry({ ref: 'repdb:lat-pulldown', nameEs: 'Jalón al pecho viejo', aliases: [] });
    expect(planCreateFromCatalog(pulldown, PERSONAL_FIXTURES, {}).kind).toBe('create');
    const linked = planCreateFromCatalog(entry(), PERSONAL_FIXTURES, { [PERSONAL_IDS.benchDumbbell]: 'repdb:bench-press' });
    expect(linked).toMatchObject({ kind: 'already-linked', personal: { id: PERSONAL_IDS.benchDumbbell } });
  });
});

describe('link and unlink', () => {
  it('only moves a pointer: the personal exercise, its routines and history are untouched', () => {
    const before = snapshot();
    const linked = linkPersonal({}, byId(PERSONAL_IDS.benchBarbell), entry());
    expect(linked).toEqual({ ok: true, links: { [PERSONAL_IDS.benchBarbell]: 'repdb:bench-press' } });
    if (!linked.ok) return;
    const both = linkPersonal(linked.links, byId(PERSONAL_IDS.benchDumbbell), entry());
    expect(both.ok && Object.values(both.links)).toEqual(['repdb:bench-press', 'repdb:bench-press']);
    expect(unlinkPersonal(linked.links, PERSONAL_IDS.benchBarbell)).toEqual({});
    expect(snapshot()).toBe(before);
  });
  it('refuses archived personals and retired references', () => {
    expect(linkPersonal({}, byId(PERSONAL_IDS.archivedPulldown), entry())).toEqual({ ok: false, reason: 'archived' });
    expect(linkPersonal({}, byId(PERSONAL_IDS.benchBarbell), entry({ status: 'retired' }))).toEqual({ ok: false, reason: 'retired' });
    expect(linkPersonal({}, undefined, entry())).toEqual({ ok: false, reason: 'unknown-personal' });
  });
  it('keeps a link to a retired or missing reference readable', () => {
    const links = { [PERSONAL_IDS.benchBarbell]: 'repdb:bench-press', [PERSONAL_IDS.plank]: 'repdb:gone' };
    const catalog = new Map([['repdb:bench-press', entry({ status: 'retired' })]]);
    expect(linkedReference(PERSONAL_IDS.benchBarbell, links, catalog)).toMatchObject({ state: 'retired' });
    expect(linkedReference(PERSONAL_IDS.plank, links, catalog)).toEqual({ state: 'missing', ref: 'repdb:gone' });
    expect(linkedReference(PERSONAL_IDS.neverUsed, links, catalog)).toEqual({ state: 'none' });
  });
});

describe('add destination (D8)', () => {
  const source = SUBSTITUTION_IDS.exerciseA.sessionExerciseId;
  it('adds an existing personal and keeps the source with its completed and pending sets', () => {
    const plan = planAddDestination(substitutionSession(), source, { personal: byId(PERSONAL_IDS.benchDumbbell) }, 'k1');
    expect(plan).toEqual({ kind: 'add', input: { operation: 'add_existing', exerciseId: PERSONAL_IDS.benchDumbbell, idempotencyKey: 'k1' }, keepsSource: true, sourceCompletedSets: 1, sourcePendingSets: 1 });
  });
  it('creates from the catalog through create_and_add', () => {
    const plan = planAddDestination(substitutionSession(), source, { create: personalMutationFromCatalog(entry()) }, 'k2');
    expect(plan).toMatchObject({ kind: 'add', input: { operation: 'create_and_add', idempotencyKey: 'k2' }, keepsSource: true });
  });
  it('opens the destination already in the session instead of duplicating it', () => {
    expect(planAddDestination(substitutionSession(), source, { personal: byId(PERSONAL_IDS.dumbbellCurl) }, 'k3'))
      .toEqual({ kind: 'already-in-session', sessionExerciseId: SUBSTITUTION_IDS.exerciseB.sessionExerciseId });
  });
  it('blocks archived destinations, unknown sources and finished sessions', () => {
    const session = substitutionSession();
    expect(planAddDestination(session, source, { personal: byId(PERSONAL_IDS.archivedPulldown) }, 'k4')).toEqual({ kind: 'blocked', reason: 'archived-destination' });
    expect(planAddDestination(session, 'nope', { personal: byId(PERSONAL_IDS.benchDumbbell) }, 'k5')).toEqual({ kind: 'blocked', reason: 'unknown-source' });
    expect(planAddDestination({ ...session, session: { ...session.session, status: 'completed' } }, source, { personal: byId(PERSONAL_IDS.benchDumbbell) }, 'k6'))
      .toEqual({ kind: 'blocked', reason: 'not-in-progress' });
  });
  it('never produces a remove operation', () => {
    const session = substitutionSession();
    const plans = [PERSONAL_IDS.benchDumbbell, PERSONAL_IDS.dumbbellCurl, PERSONAL_IDS.archivedPulldown, PERSONAL_IDS.neverUsed]
      .map((id) => planAddDestination(session, source, { personal: byId(id) }, `k-${id}`));
    expect(JSON.stringify(plans)).not.toMatch(/remove/);
  });
});
