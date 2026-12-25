import { useState } from 'react';
import { AppText, GlassSurface, PressFeedback, brandTokens, radius } from '@/design-system';
import type { CopyTimeProps } from './copy-time.types';
import { MealClockModal } from './meal-clock-modal';
export function CopyTime({ moment, value, initial, disabled, onChange }: CopyTimeProps) {
  const [open, setOpen] = useState(false);
  return <>
    <GlassSurface interactive style={{ minHeight: brandTokens.layout.minTouch, borderRadius: radius.full, overflow: 'hidden' }}>
      <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel={`Hora de ${moment}: ${value ?? 'Sin hora'}`} accessibilityHint="Opcional" accessibilityState={{ disabled }}
        disabled={disabled} onPress={() => setOpen(true)} style={{ minHeight: brandTokens.layout.minTouch, paddingHorizontal: 12, justifyContent: 'center' }}>
        <AppText numeric muted={!value} variant="footnote">{value ?? 'Sin hora'}</AppText>
      </PressFeedback>
    </GlassSurface>
    {open ? <MealClockModal title={`Hora de ${moment}`} initial={value ?? initial} onPick={onChange} onClear={value ? () => onChange(null) : undefined} onClose={() => setOpen(false)} /> : null}
  </>;
}
