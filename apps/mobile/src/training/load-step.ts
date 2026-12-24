import { SET_STEPS } from './active-session-model';
import { weightModeUnit } from './history-model';

/**
 * How much one tap on − or + moves the load of an exercise (Entrenamiento 2.0 P2, stage 1). It never changes a value by itself, says
 * nothing about progression, and is not worked out from the plates.
 */
export type LoadStepUnit = 'kg' | 'placas';
/** Per exercise. The unit is the one the step was chosen in: after a change of weight mode it no longer applies. */
export type LoadSteps = Readonly<Record<string, { step: number; unit: LoadStepUnit }>>;
export const NO_LOAD_STEPS: LoadSteps = {};
export const LOAD_STEP_OPTIONS: Record<LoadStepUnit, readonly number[]> = { kg: [0.5, 1, 1.25, 2, 2.5, 5], placas: [0.5, 1, 2] };
export const FACTORY_LOAD_STEP = SET_STEPS.kg.step;

/** The unit a step can be chosen in, or null: time and bodyweight keep the factory one. */
export function loadStepUnit(weightMode: string | null): LoadStepUnit | null {
  const unit = weightModeUnit(weightMode);
  return unit === 'kg' || unit === 'placas' ? unit : null;
}
/** The step chosen for this exercise, or null when there is none for its unit: the factory one, never zero. */
export function chosenLoadStep(steps: LoadSteps, exerciseId: string, weightMode: string | null): number | null {
  const stored = Object.hasOwn(steps, exerciseId) ? steps[exerciseId] : undefined;
  return stored && stored.unit === loadStepUnit(weightMode) ? stored.step : null;
}
/** `step` null: back to the factory one. */
export function withLoadStep(steps: LoadSteps, exerciseId: string, unit: LoadStepUnit, step: number | null): LoadSteps {
  if (step === null) {
    if (!Object.hasOwn(steps, exerciseId)) return steps;
    return Object.fromEntries(Object.entries(steps).filter(([id]) => id !== exerciseId));
  }
  const current = Object.hasOwn(steps, exerciseId) ? steps[exerciseId] : undefined;
  return current?.step === step && current.unit === unit ? steps : { ...steps, [exerciseId]: { step, unit } };
}
/** What this version does not offer is dropped, so a broken record can never leave − and + without effect. */
export function normalizeLoadSteps(value: unknown): LoadSteps {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return NO_LOAD_STEPS;
  return Object.fromEntries(Object.entries(value).flatMap(([id, row]) => {
    const { step, unit } = (row ?? {}) as { step?: unknown; unit?: unknown };
    return (unit === 'kg' || unit === 'placas') && LOAD_STEP_OPTIONS[unit].includes(step as number) ? [[id, { step: step as number, unit }]] : [];
  }));
}
/** «1,25 kg», «1 placa». */
export function loadStepLabel(step: number, unit: LoadStepUnit): string {
  return `${String(step).replace('.', ',')} ${unit === 'placas' && step === 1 ? 'placa' : unit}`;
}
