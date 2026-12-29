import type { RepsRange } from '@/api/routine-editor';
import { changeRepsRange, repsRangeChoices } from './routine-editor-model';
import { RoutineRangeWheels } from './routine-range-wheels';
const format = (value: number | null) => value === null ? 'Sin rango' : String(value);
export function RoutineRepsRangePicker({ range, disabled, onChange }: { range: RepsRange | null; disabled: boolean; onChange: (range: RepsRange | null) => void }) {
  return <RoutineRangeWheels disabled={disabled} format={format} onChange={(key, value) => onChange(changeRepsRange(range, key, value))}
    wheels={(['min', 'max'] as const).map(key => ({ key, label: key === 'min' ? 'Repeticiones mínimas' : 'Repeticiones máximas', value: range?.[key] ?? null, choices: repsRangeChoices(range, key) }))} />;
}
