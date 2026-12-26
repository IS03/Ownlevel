import { useState } from 'react';
import { View } from 'react-native';
import { AppSheet, Button, FieldRow, FormGroup, spacing } from '@/design-system';
import { formatDisplayDate, parseDisplayDate } from './model';
export function NativeDate({ value, minimum, onChange, onClose }: { value: string; minimum: string; onChange: (value: string) => void; onClose: () => void }) {
  const [text, setText] = useState(formatDisplayDate(value || minimum));
  const parsed = parseDisplayDate(text);
  return <AppSheet closeLabel="Cerrar fecha" onClose={onClose}><View style={{ padding: spacing.lg, gap: spacing.md }}>
    <FormGroup><FieldRow label="Otra fecha" value={text} onChangeText={setText} keyboardType="numbers-and-punctuation" /></FormGroup>
    <Button label="Elegir fecha" disabled={!parsed || parsed < minimum} onPress={() => { if (parsed) onChange(parsed); onClose(); }} />
  </View></AppSheet>;
}
