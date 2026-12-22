import { useState } from 'react';
import { Modal, View } from 'react-native';
import { Button as NativeButton, DatePicker, HStack, Image, Menu, Text } from '@expo/ui/swift-ui';
import { BrandHost } from '@/design-system/brand-host';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { accessibilityLabel, datePickerStyle, disabled as nativeDisabled, font, foregroundStyle, frame, glassEffect, padding, tint } from '@expo/ui/swift-ui/modifiers';
import { AppText, Button, GlassSurface, PressFeedback, SheetHandle, radius, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { mealMoments, mealTimingPresentation, type MealTimingProps } from './meal-timing-model';
export function MealTiming({ date, value, reference, disabled, onChange }: MealTimingProps) {
  const { colors } = useOwnlevelTheme(), reduced = useReduceMotion();
  const [clockOpen, setClockOpen] = useState(false);
  const [clock, setClock] = useState(new Date());
  const presentation = mealTimingPresentation(date, value, reference);
  const shown = presentation.clock;
  const openClock = () => {
    const now = new Date(Date.now() - 10800000).toISOString().slice(11,16);
    // DatePicker uses the device's zone. Present the domain clock as local components.
    setClock(new Date(`${date}T${shown ?? now}:00`)); setClockOpen(true);
  };
  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <AppText muted>Momento</AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {/* A fixed 44 pt row: the SwiftUI host measured taller than its capsule and sat above the time beside it. */}
        <BrandHost matchContents={{ horizontal: true }} style={{ height: 44 }}>
          <Menu label={<HStack spacing={6} modifiers={[padding({ horizontal: 14 }), frame({ height: 44 }), glassEffect({ glass: { variant: 'regular' }, shape: 'capsule' })]}>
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
    {clockOpen ? <Modal visible transparent animationType="fade" onRequestClose={() => setClockOpen(false)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.2)', justifyContent: 'flex-end' }}>
        <Animated.View entering={reduced ? FadeIn.duration(200) : SlideInDown.duration(300)} style={{ backgroundColor: colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 40, gap: 16 }} accessibilityViewIsModal>
          <SheetHandle /><AppText variant="headline">Hora de la comida</AppText>
          <BrandHost style={{ height: 200, width: '100%' }}><DatePicker title="Hora" selection={clock} displayedComponents={['hourAndMinute']} modifiers={[datePickerStyle('wheel'), tint(colors.primary)]} onDateChange={setClock} /></BrandHost>
          <Button label="Elegir esta hora" onPress={() => { onChange(value.mealLabel ?? null, `${date}T${String(clock.getHours()).padStart(2,'0')}:${String(clock.getMinutes()).padStart(2,'0')}:00-03:00`, true); setClockOpen(false); }} />
          <Button label="Cancelar" variant="quiet" onPress={() => setClockOpen(false)} />
        </Animated.View>
      </View>
    </Modal> : null}
  </View>;
}
