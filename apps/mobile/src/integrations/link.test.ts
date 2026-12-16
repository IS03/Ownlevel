import { describe, expect, it } from '@jest/globals';

import { INTEGRATION_CATALOG, validateIntegrationParams, type IntegrationActionId } from './catalog';
import { classifyExternalUrl, type ExternalLink, type LinkContext, type RejectReason } from './link';

const today = '2026-12-16';
const context: LinkContext = { scheme: 'ownlevel-dev', today, devClient: false };
const classify = (url: unknown) => classifyExternalUrl(url, context);
const link = (rest: string) => classify(`ownlevel-dev://${rest}`);
const id = '3f1c2a9e-5b7d-4c21-9e44-0a6b8d2f1c33';
const action = (name: IntegrationActionId, params: object = {}): ExternalLink => ({ kind: 'action', action: name, params } as ExternalLink);
const rejected = (reason: RejectReason): ExternalLink => ({ kind: 'rejected', reason });

describe('catalog', () => {
  it('has exactly the ten stable ids, all behind a confirmed session', () => {
    expect(Object.keys(INTEGRATION_CATALOG).sort()).toEqual(['food.log', 'metric.log', 'nutrition.show', 'sleep.log', 'steps.log',
      'supplement.log', 'train.resume', 'train.start', 'water.log', 'weight.log']);
    for (const definition of Object.values(INTEGRATION_CATALOG)) expect(definition.auth).toBe('confirmed-session');
  });

  it('admits no parameter that could grant, confirm or pick an account', () => {
    const names = new Set(Object.values(INTEGRATION_CATALOG).flatMap(definition => Object.keys(definition.params)));
    expect([...names].sort()).toEqual(['date', 'kg', 'metric', 'minutes', 'routine', 'saved', 'supplement', 'total']);
  });

  const direct: [IntegrationActionId, Record<string, unknown>, object][] = [
    ['weight.log', { kg: 80.55 }, { kg: 80.55 }],
    ['weight.log', { kg: 0 }, {}],
    ['weight.log', { kg: 80.555 }, {}],
    ['weight.log', { kg: 1000 }, {}],
    ['weight.log', { kg: Number.NaN }, {}],
    ['weight.log', { kg: '80' }, {}],
    ['steps.log', { total: 0 }, { total: 0 }],
    ['steps.log', { total: -1 }, {}],
    ['steps.log', { total: 10.5 }, {}],
    ['sleep.log', { minutes: 450 }, { minutes: 450 }],
    ['sleep.log', { minutes: 1441 }, {}],
    ['water.log', { ml: 500 }, {}],
    ['train.resume', { sessionId: id }, {}],
  ];
  it.each(direct)('%s with %p in process', (name, raw, expected) => {
    expect(validateIntegrationParams(name, raw, 'direct', today)).toEqual({ ok: true, params: expected });
  });

  it('never takes a personal value from a URL', () => {
    expect(link('i/weight.log?kg=80.5')).toEqual(action('weight.log'));
    expect(link('i/steps.log?total=9000')).toEqual(action('steps.log'));
    expect(link('i/sleep.log?minutes=450')).toEqual(action('sleep.log'));
  });
});

describe('external URLs', () => {
  it.each(Object.keys(INTEGRATION_CATALOG) as IntegrationActionId[])('opens i/%s', name => {
    expect(link(`i/${name}`)).toEqual(action(name));
  });

  it('accepts both slash forms and a case-insensitive scheme', () => {
    expect(classify('ownlevel-dev:///i/food.log')).toEqual(action('food.log'));
    expect(classify('OwnLevel-Dev://i/food.log')).toEqual(action('food.log'));
  });

  const ids: [string, ExternalLink][] = [
    [`i/food.log?saved=${id}`, action('food.log', { saved: id })],
    [`i/food.log?saved=${id.toUpperCase()}`, action('food.log', { saved: id })],
    ['i/food.log?saved=not-an-id', action('food.log')],
    [`i/train.start?routine=${id}`, action('train.start', { routine: id })],
    [`i/supplement.log?supplement=${id}&date=2026-12-10`, action('supplement.log', { supplement: id, date: '2026-12-10' })],
    [`i/metric.log?metric=${id}`, action('metric.log', { metric: id })],
    [`i/train.resume?session=${id}`, action('train.resume')],
    [`i/train.start?routine=${id}&user=${id}&confirmed=1`, action('train.start', { routine: id })],
  ];
  it.each(ids)('%s', (rest, expected) => { expect(link(rest)).toEqual(expected); });

  const dates: [string, ExternalLink][] = [
    [today, action('nutrition.show', { date: today })],
    ['2024-02-29', action('nutrition.show', { date: '2024-02-29' })],
    ['2026-12-17', rejected('invalid_date')],
    ['2026-02-30', rejected('invalid_date')],
    ['2025-02-29', rejected('invalid_date')],
    ['16-12-2026', rejected('invalid_date')],
    ['ayer', rejected('invalid_date')],
    ['', rejected('invalid_date')],
  ];
  it.each(dates)('date "%s"', (date, expected) => { expect(link(`i/nutrition.show?date=${date}`)).toEqual(expected); });

  const hostile: [string, RejectReason][] = [
    ['i/food.delete', 'unknown_action'],
    ['i/constructor', 'unknown_action'],
    ['i/FOOD.LOG', 'unknown_action'],
    ['i/', 'unknown_path'],
    ['i/food.log/extra', 'unknown_action'],
    ['i//food.log', 'unknown_path'],
    ['i/../settings/delete-account', 'unknown_path'],
    ['i/%2e%2e/settings', 'encoding'],
    ['i\\food.log', 'encoding'],
    ['i/food.log#fragment', 'malformed'],
    ['settings/delete-account', 'unknown_path'],
    ['settings/account', 'unknown_path'],
    ['(tabs)/nutrition', 'encoding'],
    ['nutrition', 'unknown_path'],
    ['nutrition?add=manual', 'unknown_path'],
    ['nutrition?add=resume&quick=all', 'unknown_path'],
    [`nutrition?quick=saved:${id}`, 'unknown_path'],
    ['progress/metrics?editar=metricas', 'unknown_path'],
    ['progress/trends/body?registrar=peso', 'unknown_path'],
    ['train/session/abc', 'unknown_path'],
    [`train/session/${id}?finish=1`, 'unknown_path'],
    [`train/session/${id}/finish`, 'unknown_path'],
    [`history/day/${today}`, 'unknown_path'],
    ['auth/callbackX', 'unknown_path'],
    ['auth/other', 'unknown_path'],
    ['?date=2026-12-10', 'encoding'],
    [`i/nutrition.show?date=${today}&date=2026-12-10`, 'duplicate_param'],
    [`i/nutrition.show?date=${today}&d%61te=2026-12-10`, 'duplicate_param'],
    ['i/nutrition.show?date=2026-12-10%2500', 'encoding'],
    ['i/nutrition.show?date=2026-12-10%00', 'encoding'],
    ['i/nutrition.show?date=%E0%A4%A', 'encoding'],
    ['i/nutrition.show?date=2026%2F12%2F10', 'encoding'],
    ['i/nutrition.show?date', 'malformed'],
    ['i/nutrition.show?=x', 'malformed'],
    ['i/nutrition.show?__proto__=1', 'encoding'],
    ['i/nutrition.show?a=1&b=1&c=1&d=1&e=1&f=1&g=1&h=1&j=1', 'too_long'],
    [`i/nutrition.show?pad=${'a'.repeat(65)}`, 'encoding'],
    [`i/nutrition.show?pad=${'a'.repeat(600)}`, 'too_long'],
  ];
  it.each(hostile)('rejects %s as %s', (rest, reason) => { expect(link(rest)).toEqual(rejected(reason)); });

  const foreign: [unknown, RejectReason][] = [
    ['ownlevel-daily://i/food.log', 'scheme'],
    ['ownlevel-daily://auth/callback?code=x', 'scheme'],
    ['https://ownlevel.fit/i/food.log', 'scheme'],
    ['javascript:alert(1)', 'scheme'],
    ['/i/food.log', 'malformed'],
    ['ownlevel-dev:////i/food.log', 'malformed'],
    ['', 'malformed'],
    [null, 'malformed'],
    [42, 'malformed'],
  ];
  it.each(foreign)('rejects %p as %s', (url, reason) => { expect(classify(url)).toEqual(rejected(reason)); });
});

describe('links that already existed', () => {
  it.each([
    'ownlevel-dev://auth/callback',
    'ownlevel-dev://auth/callback?code=abc123&state=xyz',
    'ownlevel-dev:///auth/callback?error=access_denied&error_description=User%20denied',
    'ownlevel-dev://auth/callback#access_token=irrelevant',
    `ownlevel-dev://auth/callback?code=${'a'.repeat(2000)}`,
  ])('leaves the OAuth callback to the auth layer: %s', url => {
    expect(classify(url)).toEqual({ kind: 'auth' });
  });

  it.each([`ownlevel-dev://train/session/${id}`, `ownlevel-dev:///train/session/${id}`,
    'ownlevel-dev://nutrition?add=resume', 'ownlevel-dev:///nutrition?add=resume'])('keeps the Live Activity link %s', url => {
    expect(classify(url)).toEqual({ kind: 'legacy' });
  });

  it('uses the scheme of its own variant', () => {
    const daily = { ...context, scheme: 'ownlevel-daily' };
    expect(classifyExternalUrl(`ownlevel-daily://train/session/${id}`, daily)).toEqual({ kind: 'legacy' });
    expect(classifyExternalUrl(`ownlevel-dev://train/session/${id}`, daily)).toEqual(rejected('scheme'));
  });

  it.each(['ownlevel-dev://', 'ownlevel-dev:///'])('treats %s as opening the app', url => {
    expect(classify(url)).toEqual({ kind: 'root' });
  });

  const fromMetro: [string, ExternalLink][] = [
    [`ownlevel-dev://192.168.1.5:8081/train/session/${id}`, { kind: 'legacy' }],
    [`ownlevel-dev://[fe80::1]:8081/train/session/${id}`, { kind: 'legacy' }],
    ['ownlevel-dev://localhost:8081/nutrition?add=resume', { kind: 'legacy' }],
    ['ownlevel-dev://localhost:8081/', { kind: 'root' }],
    ['ownlevel-dev://localhost:8081/settings/delete-account', rejected('unknown_path')],
  ];
  it.each(fromMetro)('a development build reads its own link with the Metro host: %s', (url, expected) => {
    expect(classifyExternalUrl(url, { ...context, devClient: true })).toEqual(expected);
  });
  it('a release build does not accept a host in front of the path', () => {
    expect(classify(`ownlevel-dev://192.168.1.5:8081/train/session/${id}`)).toEqual(rejected('encoding'));
  });

  it('knows the dev client URL only in a development build', () => {
    const url = 'ownlevel-dev://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081';
    expect(classifyExternalUrl(url, { ...context, devClient: true })).toEqual({ kind: 'root' });
    expect(classify(url)).toEqual(rejected('unknown_path'));
  });
});
