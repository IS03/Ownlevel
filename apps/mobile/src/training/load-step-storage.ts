import { useMobileAuth } from '@/auth';
import { AccountPreferences, AccountPreferencesStore, useAccountPreferences } from '@/platform/account-preferences';

import { chosenLoadStep, FACTORY_LOAD_STEP, LOAD_STEP_OPTIONS, loadStepLabel, loadStepUnit, NO_LOAD_STEPS, normalizeLoadSteps, withLoadStep, type LoadSteps } from './load-step';

/** One account's load steps on this device, like its bar and plates (see AccountPreferencesStore). */
export const loadStepsKey = (userId: string) => `ownlevel.training.load-steps.v1.${encodeURIComponent(userId)}`;

function parse(raw: string): LoadSteps {
  try { return normalizeLoadSteps(JSON.parse(raw)); } catch { return NO_LOAD_STEPS; }
}

export const loadSteps = new AccountPreferences(NO_LOAD_STEPS, (port, owner) => new AccountPreferencesStore(port, loadStepsKey(owner), NO_LOAD_STEPS, parse));

export const LOAD_STEP_UNSAVED = 'El paso se usa ahora, pero no pudimos guardarlo en este dispositivo.';
export type LoadStepChoice = { key: string; label: string; selected: boolean; choose: () => void };
export type LoadStepSetting = {
  /** What − and + move now. */ step: number; label: string; choices: LoadStepChoice[];
  /** The last choice is applied but could not be saved on this device. */ unsaved: boolean;
};

/** The step of one exercise and what it can be changed to; null when it is not its to choose (time, bodyweight, no account). */
export function useLoadStep(exerciseId: string | undefined, weightMode: string | null): LoadStepSetting | null {
  const { session } = useMobileAuth();
  const { snapshot, store } = useAccountPreferences(loadSteps, session?.user.id);
  const unit = loadStepUnit(weightMode);
  if (!store || !unit || !exerciseId) return null;
  const chosen = chosenLoadStep(snapshot.preferences, exerciseId, weightMode), step = chosen ?? FACTORY_LOAD_STEP;
  const choose = (next: number | null) => () => void store.update(current => withLoadStep(current, exerciseId, unit, next));
  return { step, label: loadStepLabel(step, unit), unsaved: snapshot.persistenceFailed,
    // Nothing is written over a record that could not be read: the only choice is to read it again.
    choices: snapshot.status === 'loading' ? [] : snapshot.status === 'unreadable'
      ? [{ key: 'retry', label: 'No pudimos leerlo. Reintentar', selected: false, choose: () => void store.load() }]
      : [{ key: 'factory', label: `De fábrica · ${loadStepLabel(FACTORY_LOAD_STEP, unit)}`, selected: chosen === null, choose: choose(null) },
        ...LOAD_STEP_OPTIONS[unit].map(option => ({ key: String(option), label: loadStepLabel(option, unit), selected: chosen === option, choose: choose(option) }))] };
}
