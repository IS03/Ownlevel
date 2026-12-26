import { TextField } from '@/design-system';
export function CivilDateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void; maximum?: string }) {
  return <TextField label={`${label} (DD/MM/AAAA)`} value={value} onChangeText={onChange} placeholder="DD/MM/AAAA" keyboardType="numbers-and-punctuation" maxLength={10} numeric />;
}
