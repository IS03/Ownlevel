import { describe, expect, it } from '@jest/globals';
import { clearAccountLocalData } from '@/platform/account-local-data';
import { LOAD_PATTERN_SILENCE_MAX, loadPatternSilenceKey, readSilenced, writeSilenced } from './load-pattern-silence';

const memory = () => {
  const map = new Map<string, string>();
  return { map, port: { getItem: async (k: string) => map.get(k) ?? null, setItem: async (k: string, v: string) => { map.set(k, v); },
    removeItem: async (k: string) => { map.delete(k); }, getAllKeys: async () => [...map.keys()] } };
};

describe('#537 · «Mantener este esquema» por cuenta', () => {
  it('round-trips per account, keeps the newest 200 and ignores an unreadable copy', async () => {
    const { map, port } = memory();
    await writeSilenced(port, 'a', ['k1', 'k2', 'k1']);
    expect(await readSilenced(port, 'a')).toEqual(['k1', 'k2']);
    expect(await readSilenced(port, 'b')).toEqual([]);
    await writeSilenced(port, 'a', Array.from({ length: 250 }, (_, i) => `k${i}`));
    const kept = await readSilenced(port, 'a');
    expect(kept).toHaveLength(LOAD_PATTERN_SILENCE_MAX); expect(kept[0]).toBe('k50');
    map.set(loadPatternSilenceKey('a'), '{no');
    expect(await readSilenced(port, 'a')).toEqual([]);
  });
  it('is removed with the deleted account and cannot be written back afterwards (#625)', async () => {
    const { map, port } = memory();
    await writeSilenced(port, 'gone', ['k']); await writeSilenced(port, 'stays', ['k']);
    await clearAccountLocalData(port, 'gone');
    expect(map.has(loadPatternSilenceKey('gone'))).toBe(false); expect(map.has(loadPatternSilenceKey('stays'))).toBe(true);
    await expect(writeSilenced(port, 'gone', ['k2'])).rejects.toThrow();
  });
});
