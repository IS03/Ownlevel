/** @jest-environment node */
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..');
const build = jest.requireActual<any>('../../app.config.js');
const spike = jest.requireActual<any>('../../native-spike/798/with-spike-798');
const { classifyExternalUrl } = jest.requireActual<typeof import('../integrations/link')>('../integrations/link');
const base = () => structuredClone(jest.requireActual<any>('../../app.json').expo);

describe('spike #798', () => {
  const keys = ['OWNLEVEL_IOS_SPIKE_798', 'EXPO_PUBLIC_IOS_VARIANT'];
  const original = keys.map(key => [key, process.env[key]] as const);
  afterEach(() => {
    for (const [key, value] of original) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('is absent unless asked for', () => {
    delete process.env.OWNLEVEL_IOS_SPIKE_798;
    delete process.env.EXPO_PUBLIC_IOS_VARIANT;
    expect(build({ config: base() }).plugins).not.toContain(spike);
  });

  it('is included in Dev when asked for', () => {
    delete process.env.EXPO_PUBLIC_IOS_VARIANT;
    process.env.OWNLEVEL_IOS_SPIKE_798 = '1';
    expect(build({ config: base() }).plugins).toContain(spike);
  });

  it('refuses to configure Daily', () => {
    process.env.EXPO_PUBLIC_IOS_VARIANT = 'daily';
    process.env.OWNLEVEL_IOS_SPIKE_798 = '1';
    expect(() => build({ config: base() })).toThrow('Dev only');
  });

  it('hands over exactly one URL, which the F2.1 gate accepts as food.log', () => {
    const swift = readFileSync(join(root, 'native-spike/798/OwnlevelSpike798.swift'), 'utf8');
    const urls = swift.match(/URL\(string: "([^"]+)"\)/g);
    expect(urls).toEqual(['URL(string: "ownlevel-dev://i/food.log")']);
    expect(classifyExternalUrl('ownlevel-dev://i/food.log', { scheme: 'ownlevel-dev', today: '2026-12-16', devClient: false })).toMatchObject({ kind: 'action' });
  });
});
