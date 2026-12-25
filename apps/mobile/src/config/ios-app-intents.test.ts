/** @jest-environment node */
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..');
const build = jest.requireActual<any>('../../app.config.js');
const withAppIntents = jest.requireActual<any>('../../native/app-intents/with-app-intents');
const { iosVariant } = jest.requireActual<any>('./ios-variant');
const { classifyExternalUrl } = jest.requireActual<typeof import('../integrations/link')>('../integrations/link');
const base = () => structuredClone(jest.requireActual<any>('../../app.json').expo);
const swift = readFileSync(join(root, 'native/app-intents/OwnlevelQuickEntry.swift'), 'utf8');

describe('App Intent and icon quick action (F2.2b)', () => {
  const original = process.env.EXPO_PUBLIC_IOS_VARIANT;
  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_IOS_VARIANT;
    else process.env.EXPO_PUBLIC_IOS_VARIANT = original;
  });

  it.each(['development', 'daily'])('is always part of %s, with nothing to turn on', variant => {
    process.env.EXPO_PUBLIC_IOS_VARIANT = variant;
    expect(build({ config: base() }).plugins).toContain(withAppIntents);
  });

  it.each(['development', 'daily'])('hands over one URL in %s, which the F2.1 gate accepts as food.log', name => {
    const { bundleIdentifier, scheme } = iosVariant(name);
    expect(swift).toContain(`case "${bundleIdentifier}": return URL(string: "${scheme}://i/food.log")`);
    expect(classifyExternalUrl(`${scheme}://i/food.log`, { scheme, today: '2026-12-24', devClient: false })).toMatchObject({ kind: 'action' });
  });

  it('has no other URL, network, storage or credentials in Swift', () => {
    const all = withAppIntents.sources.map((file: string) => readFileSync(join(root, 'native/app-intents', file), 'utf8')).join('\n');
    expect(all.match(/URL\(string:/g)).toHaveLength(2);
    expect(all).not.toMatch(/URLSession|UserDefaults|Keychain|SecItem|FileManager/);
  });
});
