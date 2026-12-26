import { FieldRow } from '@/design-system';
export function TimeField({ value, onChange, disabled }: { value: string | null; onChange: (value: string | null) => void; disabled: boolean }) {
  return <FieldRow disabled={disabled} label="Hora (opcional)" value={value ?? ''} onChangeText={text => onChange(text.trim() || null)} keyboardType="numbers-and-punctuation" />;
}
