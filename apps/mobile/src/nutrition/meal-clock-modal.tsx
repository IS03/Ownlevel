import { useState } from 'react';
import { Modal, View } from 'react-native';
import { DatePicker } from '@expo/ui/swift-ui';
import { datePickerStyle, tint } from '@expo/ui/swift-ui/modifiers';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { BrandHost } from '@/design-system/brand-host';
import { AppText, Button, SheetHandle, useOwnlevelTheme, useReduceMotion } from '@/design-system';
/** iOS only (imported from `.ios` files): the native wheel for a meal's time. Nothing is chosen until the person confirms it. */
export function MealClockModal({ title = 'Hora de la comida', initial, onPick, onClear, onClose }: {
  /** HH:MM where the wheel starts: a position, never a choice. */
  title?: string; initial: string; onPick: (time: string) => void; onClear?: () => void; onClose: () => void;
}) {
  const { colors } = useOwnlevelTheme(), reduced = useReduceMotion();
  // DatePicker uses the device's zone. Present the domain clock as local components.
  const [clock, setClock] = useState(() => new Date(`2026-01-01T${initial}:00`));
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.2)', justifyContent: 'flex-end' }}>
      <Animated.View entering={reduced ? FadeIn.duration(200) : SlideInDown.duration(300)} style={{ backgroundColor: colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 40, gap: 16 }} accessibilityViewIsModal>
        <SheetHandle /><AppText variant="headline">{title}</AppText>
        <BrandHost style={{ height: 200, width: '100%' }}><DatePicker title="Hora" selection={clock} displayedComponents={['hourAndMinute']} modifiers={[datePickerStyle('wheel'), tint(colors.primary)]} onDateChange={setClock} /></BrandHost>
        <Button label="Elegir esta hora" onPress={() => { onPick(`${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}`); onClose(); }} />
        {onClear ? <Button label="Dejar sin hora" variant="quiet" onPress={() => { onClear(); onClose(); }} /> : null}
        <Button label="Cancelar" variant="quiet" onPress={onClose} />
      </Animated.View>
    </View>
  </Modal>;
}
