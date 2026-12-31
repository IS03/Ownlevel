import { useCallback, useEffect, useRef, useState } from 'react';

import { defaultAppearance, type Appearance, type AppearanceStorage } from './appearance';

/**
 * The chosen appearance: applied at once and saved behind. Boot never waits for storage. Something chosen before the saved value
 * arrives wins field by field, and nothing is written until that read ended, so an early tap never erases the rest. Writes go one
 * after the other, so the last choice is the one that stays.
 */
export function useAppearanceState(storage: AppearanceStorage | undefined, initial?: Partial<Appearance>) {
  const [appearance, setState] = useState<Appearance>({ ...defaultAppearance, ...initial });
  const [saveFailed, setSaveFailed] = useState(false);
  const latest = useRef(appearance), early = useRef<Partial<Appearance>>({}), queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (!storage) return;
    let cancelled = false;
    queue.current = storage.read().then(saved => {
      if (cancelled || !Object.keys(saved).length) return;
      latest.current = { ...latest.current, ...saved, ...early.current, accents: { ...saved.accents, ...early.current.accents } };
      setState(latest.current);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [storage]);
  const setAppearance = useCallback((patch: Partial<Appearance>) => {
    early.current = { ...early.current, ...patch };
    latest.current = { ...latest.current, ...patch };
    setState(latest.current);
    if (!storage) return;
    queue.current = queue.current.then(() => storage.write(latest.current)).then(() => setSaveFailed(false), () => setSaveFailed(true));
  }, [storage]);
  return { appearance, setAppearance, saveFailed };
}
