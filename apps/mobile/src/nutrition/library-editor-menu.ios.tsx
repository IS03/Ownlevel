import { Button, Image, Menu } from '@expo/ui/swift-ui';
import { BrandHost } from '@/design-system/brand-host';
import {
  accessibilityLabel,
  background,
  buttonStyle,
  disabled,
  frame,
  glassEffect,
  menuIndicator,
  menuStyle,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useOwnlevelTheme } from '@/design-system';
import { useGlassTint, useLiquidGlass } from '@/design-system/glass';
import type { LibraryEditorMenuProps } from './library-editor-menu';
export function LibraryEditorMenu({
  actions,
  disabled: locked,
  label = 'Acciones del editor',
}: LibraryEditorMenuProps) {
  const { colors } = useOwnlevelTheme(), liquid = useLiquidGlass(), glassTint = useGlassTint();
  return (
    <BrandHost style={{ width: 44, height: 44 }}>
      <Menu
        label={
          <Image
            systemName="ellipsis"
            color={colors.text}
            size={20}
            modifiers={[
              frame({ width: 44, height: 44 }),
              liquid ? glassEffect({ glass: { variant: 'regular', tint: glassTint }, shape: 'circle' }) : background(colors.surfaceRaised, shapes.circle()),
            ]}
          />
        }
        modifiers={[
          menuStyle('button'),
          buttonStyle('plain'),
          menuIndicator('hidden'),
          accessibilityLabel(label),
          disabled(locked),
        ]}
      >
        {actions.map((action) => (
          <Button
            key={action.label}
            label={action.label}
            systemImage={action.symbol}
            role={action.destructive ? 'destructive' : undefined}
            onPress={action.onPress}
          />
        ))}
      </Menu>
    </BrandHost>
  );
}
