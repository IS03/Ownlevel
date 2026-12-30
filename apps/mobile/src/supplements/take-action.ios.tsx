import { Menu, Button, Image } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonStyle, contentShape, disabled as disabledModifier, frame, menuIndicator, menuStyle, shapes, tint } from '@expo/ui/swift-ui/modifiers';
import { BrandHost } from '@/design-system/brand-host';
import { useOwnlevelTheme } from '@/design-system';
export function TakeAction({ index, disabled, onRemove }: { index: number; disabled: boolean; onRemove: () => void }) {
  const { colors } = useOwnlevelTheme();
  return <BrandHost matchContents><Menu label={<Image systemName="ellipsis" color={colors.textMuted} size={20} modifiers={[frame({ width: 44, height: 44, alignment: 'trailing' }), contentShape(shapes.rectangle())]} />}
    modifiers={[menuStyle('button'), buttonStyle('plain'), menuIndicator('hidden'), tint(colors.primary), accessibilityLabel(`Opciones de toma ${index}`), disabledModifier(disabled)]}>
    <Button label="Quitar toma" role="destructive" onPress={onRemove} />
  </Menu></BrandHost>;
}
