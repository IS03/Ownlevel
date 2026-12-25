import { DoneTextInput, brandTokens, useOwnlevelTheme } from '@/design-system';
import type { CopyTimeProps } from './copy-time.types';
export function CopyTime({ moment, value, disabled, onChange }: CopyTimeProps) {
  const { colors } = useOwnlevelTheme();
  return <DoneTextInput key={value ?? 'none'} accessibilityLabel={`Hora de ${moment}, HH:MM, opcional`} placeholder="Sin hora" placeholderTextColor={colors.textMuted} editable={!disabled}
    keyboardType="numbers-and-punctuation" defaultValue={value ?? ''} style={{ color: colors.text, minHeight: brandTokens.layout.minTouch, minWidth: 80, textAlign: 'right' }}
    onEndEditing={event => { const text = event.nativeEvent.text.trim(); if (!text) onChange(null); else if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text)) onChange(text); }} />;
}
