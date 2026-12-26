import { useState } from 'react';
import { LinkRow } from '@/design-system';
import { MealClockModal } from '@/nutrition/meal-clock-modal';
export function TimeField({ value, onChange, disabled }: { value: string | null; onChange: (value: string | null) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  return <><LinkRow label="Hora (opcional)" value={value ?? 'Sin hora'} disabled={disabled} onPress={() => setOpen(true)} />
    {open ? <MealClockModal title="Hora de la toma" initial={value ?? '12:00'} onPick={onChange} onClear={() => onChange(null)} onClose={() => setOpen(false)} /> : null}</>;
}
