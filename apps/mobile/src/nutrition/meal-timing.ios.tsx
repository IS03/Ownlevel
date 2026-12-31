import { useState } from 'react';
import { View } from 'react-native';
import { Button as NativeButton, HStack, Image, Menu, Text } from '@expo/ui/swift-ui';
import { BrandHost } from '@/design-system/brand-host';
import { useGlassTint, useLiquidGlass } from '@/design-system/glass';
import { useNativeFont } from '@/design-system/native-font';
import { accessibilityLabel, background, disabled as nativeDisabled, foregroundStyle, frame, glassEffect, padding, shapes } from '@expo/ui/swift-ui/modifiers';
import { AppText, GlassSurface, PressFeedback, radius, useOwnlevelTheme } from '@/design-system';
import { MealClockModal } from './meal-clock-modal';
import { mealMoments, mealTimingPresentation, type MealTimingProps } from './meal-timing-model';
export function MealTiming({ date, value, reference, disabled, onClear, onChange }: MealTimingProps) {
  const font = useNativeFont(), liquid = useLiquidGlass(), glassTint = useGlassTint();
  const { colors } = useOwnlevelTheme();
  const [clockOpen, setClockOpen] = useState(false);
  const [clock, setClock] = useState('12:00');
  const presentation = mealTimingPresentation(date, value, reference);
  const shown = presentation.clock;
  const openClock = () => {
    const now = new Date(Date.now() - 10800000).toISOString().slice(11,16);
    setClock(shown ?? now); setClockOpen(true);
  };
  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <AppText muted>Momento</AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {/* A fixed 44 pt row: the SwiftUI host measured taller than its capsule and sat above the time beside it. */}
        <BrandHost matchContents={{ horizontal: true }} style={{ height: 44 }}>
          <Menu label={<HStack spacing={6} modifiers={[padding({ horizontal: 14 }), frame({ height: 44 }), liquid ? glassEffect({ glass: { variant: 'regular', tint: glassTint }, shape: 'capsule' }) : background(colors.surfaceRaised, shapes.capsule())]}>
            <Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' }), foregroundStyle(colors.text)]}>{presentation.moment}</Text>
            <Image systemName="chevron.up.chevron.down" size={11} color={colors.textMuted} />
          </HStack>} modifiers={[accessibilityLabel('Elegir momento'), nativeDisabled(disabled)]}>
            <NativeButton label="Sin momento" onPress={() => onChange(null, value.consumedAt)} />
            {Object.entries(mealMoments).map(([key, label]) => <NativeButton key={key} label={label} onPress={() => onChange(key as keyof typeof mealMoments, value.consumedAt)} />)}
          </Menu>
        </BrandHost>
        {/* The press response lives inside the glass: the glass itself is never scaled or faded (Diseño 2.0). */}
        <GlassSurface interactive style={{ minHeight: 44, borderRadius: 22, overflow: 'hidden' }}>
          <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel={shown ? `Cambiar hora ${shown}` : 'Elegir hora opcional'} disabled={disabled} onPress={openClock}
            style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
            <AppText numeric variant="footnote">{shown ?? 'Hora'}</AppText>
          </PressFeedback>
        </GlassSurface>
      </View>
    </View>
    {clockOpen ? <MealClockModal initial={clock} onClear={shown ? onClear : undefined} onClose={() => setClockOpen(false)}
      onPick={time => onChange(value.mealLabel ?? null, `${date}T${time}:00-03:00`, true)} /> : null}
  </View>;
}
