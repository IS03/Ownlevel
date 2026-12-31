import { HStack, Picker, Text } from '@expo/ui/swift-ui';
import { BrandHost } from '@/design-system/brand-host';
import { useNativeFont } from '@/design-system/native-font';
import { accessibilityLabel, disabled as disable, foregroundStyle, frame, monospacedDigit, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { useOwnlevelTheme } from '@/design-system';
import { triggerHaptic } from '@/platform/haptics';
import type { MetricDurationProps } from './metric-duration';

/**
 * Wheel row for "sin dato". A wheel always shows some row, so without it an untouched empty
 * entry would look exactly like a chosen 0 h 0 min, and choosing 0 would not be a change (#815).
 */
export const EMPTY_ROW = -1;
export function durationHours(current: string) {
  const saved = Number(current);
  // Keep every existing duration exact, even when it exceeds the ordinary wheel range.
  return [...new Set([...Array.from({ length: 169 }, (_, i) => i), ...(Number.isSafeInteger(saved) && saved > 168 ? [saved] : [])])].sort((a, b) => a - b);
}
export function MetricDuration({ value, disabled, allowEmpty = false, onChange }: MetricDurationProps) {
  const font = useNativeFont();
  const { colors } = useOwnlevelTheme();
  const empty = !value.hours.trim() && !value.minutes.trim();
  const select = (field: 'hours' | 'minutes', next: number) => {
    if (next === (empty ? EMPTY_ROW : Number(value[field]))) return;
    // Back to "sin dato" empties both wheels; choosing a number on either one makes the other a real 0.
    onChange(next === EMPTY_ROW ? { ...value, hours: '', minutes: '' }
      : { ...value, hours: value.hours || '0', minutes: value.minutes || '0', [field]: String(next) });
    triggerHaptic('stepperChange');
  };
  return <BrandHost matchContents={{ vertical: true }} style={{ width: '100%' }}>
    <HStack spacing={8} modifiers={[frame({ maxWidth: Infinity }), disable(disabled)]}>
      {(['hours', 'minutes'] as const).map(field => <Picker key={field} label={field === 'hours' ? 'Horas' : 'Minutos'} selection={empty ? EMPTY_ROW : Number(value[field])}
        modifiers={[pickerStyle('wheel'), frame({ maxWidth: Infinity })]} onSelectionChange={(next: number) => select(field, next)}>
        {[...(empty || allowEmpty ? [EMPTY_ROW] : []), ...(field === 'hours' ? durationHours(value.hours) : Array.from({ length: 60 }, (_, i) => i))].map(n => <Text key={n}
          modifiers={[tag(n), font({ textStyle: 'title2' }), foregroundStyle(n === EMPTY_ROW ? colors.textMuted : colors.text), monospacedDigit(), ...(n === EMPTY_ROW ? [accessibilityLabel('Sin dato')] : [])]}>{`${n === EMPTY_ROW ? '—' : n} ${field === 'hours' ? 'h' : 'min'}`}</Text>)}
      </Picker>)}
    </HStack>
  </BrandHost>;
}
