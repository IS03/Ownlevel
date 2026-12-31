import { HStack, Picker, Text, VStack } from '@expo/ui/swift-ui';
import { disabled as disable, foregroundStyle, frame, monospacedDigit, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { useOwnlevelTheme } from '@/design-system';
import { BrandHost } from '@/design-system/brand-host';
import { useNativeFont } from '@/design-system/native-font';
import type { RoutineRangeWheelsProps } from './routine-range-wheels.types';
export function RoutineRangeWheels({ wheels, format, disabled, onChange }: RoutineRangeWheelsProps) {
  const font = useNativeFont();
  const { colors } = useOwnlevelTheme();
  return <BrandHost matchContents={{ vertical: true }} style={{ width: '100%' }}>
    <HStack spacing={12} modifiers={[frame({ maxWidth: Infinity }), disable(disabled)]}>
      {wheels.map(wheel => <VStack key={wheel.key} modifiers={[frame({ maxWidth: Infinity })]}>
        <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(colors.textMuted)]}>{wheel.key === 'min' ? 'MÍNIMO' : 'MÁXIMO'}</Text>
        <Picker label={wheel.label} modifiers={[pickerStyle('wheel'), frame({ maxWidth: Infinity })]}
          selection={wheel.value ?? -1} onSelectionChange={(value: number) => onChange(wheel.key, value === -1 ? null : value)}>
          {wheel.choices.map(value => <Text key={value ?? 'empty'} modifiers={[tag(value ?? -1), monospacedDigit(), foregroundStyle(colors.text)]}>{format(value)}</Text>)}
        </Picker>
      </VStack>)}
    </HStack>
  </BrandHost>;
}
