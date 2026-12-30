import { SymbolView } from 'expo-symbols';

import { sfSymbolNames, type AppIconProps } from './icon-names';

export { appIconSize } from './icon-names';
export type { AppIconName, AppIconProps } from './icon-names';

// iOS (and default): native SF Symbols through expo-symbols. Android: icons.android.tsx (Lucide).
const BOUNCE = { effect: { type: 'bounce' } } as const;

export function AppIcon({ accessibilityLabel, bounce = false, color, name, size = 20 }: AppIconProps) {
  return (
    <SymbolView
      accessibilityElementsHidden={!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      animationSpec={bounce ? BOUNCE : undefined}
      importantForAccessibility={accessibilityLabel ? 'auto' : 'no-hide-descendants'}
      name={sfSymbolNames[name]}
      size={size}
      tintColor={color}
    />
  );
}
