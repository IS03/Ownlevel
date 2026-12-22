import { Host, type HostProps } from '@expo/ui/swift-ui';

import { useOwnlevelTheme } from './theme';

/**
 * Host de SwiftUI con la marca (pulido-03): fija el esquema de la app (no el del sistema) y siembra el tinte con el acento
 * de texto e íconos (`primary`: claro #705F36, oscuro #C9B68A), así checks, acentos y botones nativos dejan el azul del
 * sistema. `seedColor` de @expo/ui 57 aplica `.tint` en la raíz y se propaga a todo el árbol.
 *
 * Un relleno prominente (`glassProminent`, `borderedProminent`) heredaría ese marrón con texto blanco en claro: esos llevan
 * su propio `tint(colors.action)` y `foregroundStyle(colors.onAction)`, como el botón principal (pulido-02).
 * Los botones destructivos siguen con `role="destructive"`, en el rojo del sistema.
 * Solo se usa desde archivos `.ios.tsx`; las Live Activities tienen su propio tinte y no pasan por acá.
 */
export function BrandHost({ colorScheme, seedColor, ...props }: HostProps) {
  const { colors, isDark } = useOwnlevelTheme();
  return <Host {...props} colorScheme={colorScheme ?? (isDark ? 'dark' : 'light')} seedColor={seedColor ?? colors.primary} />;
}
