import { formatRest, parseRest } from './exercise-library-model';
import { changeRest, restWheelChoices } from './routine-editor-model';
import { RoutineRangeWheels } from './routine-range-wheels';
import type { RoutineRestPickerProps } from './routine-rest-picker.types';
const FIELDS = { min: 'restMin', max: 'restMax' } as const;
const format = (value: number | null) => value === null ? 'Sin descanso' : formatRest(value);
export function RoutineRestPicker({ draft, disabled, onChange }: RoutineRestPickerProps) {
  return <RoutineRangeWheels disabled={disabled} format={format} onChange={(key, value) => onChange(changeRest(draft, FIELDS[key], value))}
    wheels={(['min', 'max'] as const).map(key => ({ key, label: key === 'min' ? 'Descanso mínimo' : 'Descanso máximo', value: parseRest(draft[FIELDS[key]], 'Descanso'), choices: restWheelChoices(draft, FIELDS[key]) }))} />;
}
