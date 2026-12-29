/** Two wheels side by side, minimum and maximum. `value` null is the empty choice. */
export type RangeWheel = { key: 'min' | 'max'; label: string; value: number | null; choices: readonly (number | null)[] };
export type RoutineRangeWheelsProps = { wheels: readonly RangeWheel[]; format: (value: number | null) => string; disabled: boolean; onChange: (key: RangeWheel['key'], value: number | null) => void };
