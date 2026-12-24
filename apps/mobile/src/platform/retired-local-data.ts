type RetirePort = { getAllKeys: () => Promise<readonly string[]>; removeItem: (key: string) => Promise<void> };

/**
 * What features the app no longer has left on the device, for every account that used it (PO 24/12/2026): the rotation of routines and
 * the silenced load patterns. Never reuse one of these prefixes: whatever is under it is removed at launch.
 */
const RETIRED_PREFIXES = ['ownlevel.training.rotation.v1.', 'ownlevel.training.load-pattern-silence.v1.'] as const;

/** Best effort: what could not be removed is tried again at the next launch, and nothing waits for it. */
export async function removeRetiredLocalData(port: RetirePort) {
  try {
    const keys = (await port.getAllKeys()).filter(key => RETIRED_PREFIXES.some(prefix => key.startsWith(prefix)));
    await Promise.allSettled(keys.map(key => port.removeItem(key)));
  } catch { /* The next launch reads again. */ }
}
