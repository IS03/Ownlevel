import { useState } from 'react';
import { View } from 'react-native';
import { AppSheet, AppText, LinkRow, ListRow, spacing } from '@/design-system';
type Choice<T extends string> = { value: T; label: string };

export function ChoiceMenu<T extends string>({ label, value, choices, disabled, onChange }: { label: string; value: T; choices: readonly Choice<T>[]; disabled?: boolean; onChange: (value: T) => void }) {
  const [open, setOpen] = useState(false);
  const selected = choices.find(choice => choice.value === value)?.label ?? value;
  return <><LinkRow disabled={disabled} label={label} value={selected} onPress={() => setOpen(true)} />
    {open ? <AppSheet closeLabel={`Cerrar ${label}`} onClose={() => setOpen(false)}><View style={{ padding: spacing.lg }}>
      <AppText variant="headline">{label}</AppText>
      {choices.map(choice => <ListRow key={choice.value} title={choice.label} onPress={() => { onChange(choice.value); setOpen(false); }} />)}
    </View></AppSheet> : null}</>;
}
