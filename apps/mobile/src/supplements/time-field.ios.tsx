import { useState } from 'react';
import { LinkRow } from '@/design-system';
import { TakeTimeSheet } from './take-time-sheet.ios';
export function TimeField({ value, onChange, disabled }: { value: string | null; onChange: (value: string | null) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  return <><LinkRow label="Hora (opcional)" numeric value={value ?? 'Sin hora'} disabled={disabled} onPress={() => setOpen(true)} />
    {open ? <TakeTimeSheet initial={value ?? '12:00'} onPick={onChange} onClear={() => onChange(null)} onClose={() => setOpen(false)} /> : null}</>;
}
