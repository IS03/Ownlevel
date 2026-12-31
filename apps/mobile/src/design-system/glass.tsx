import { useEffect, useState, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GlassContainer, GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';

import { useOwnlevelTheme } from './theme';
import { spacing } from './tokens';

/** Liquid Glass (iOS 26+) is used only when the API exists at runtime (some iOS 26 betas lack it). */
function liquidGlassSupported(): boolean {
  return Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
}

/** iOS's Reduce Transparency; null until it is read, and when it could not be. */
export function useSystemReduction(): boolean | null {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceTransparencyEnabled?.().then(value => { if (alive) setReduced(value); }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', setReduced);
    return () => { alive = false; subscription?.remove(); };
  }, []);
  return reduced;
}

/** Solid instead of see-through: iOS's Reduce Transparency, or the person's own choice for this app (Ajustes → Apariencia). */
export function useReduceTransparency(): boolean {
  const { glass } = useOwnlevelTheme().appearance, system = useSystemReduction();
  return system === true || glass === 'solida';
}

/**
 * Whether a control drawn natively (SwiftUI, `GlassView`) may use Liquid Glass now. `confirmed` waits for iOS to say that
 * transparency is allowed, and stays solid if it cannot be read (the controls of Inicio).
 */
export function useLiquidGlass({ confirmed = false }: { confirmed?: boolean } = {}): boolean {
  const { glass } = useOwnlevelTheme().appearance, system = useSystemReduction();
  return liquidGlassSupported() && glass !== 'solida' && (confirmed ? system === false : system !== true);
}

/** The tint a glass carries. With reduced transparency it is the surface, with the control's own tint on it, and little shows through. */
export function useGlassTint(tint?: string): string | undefined {
  const { appearance, colors, isDark } = useOwnlevelTheme();
  // On light, the raised surface is the greyer one: the white surface is what a denser glass looks like.
  return appearance.glass === 'reducida' ? denseTint(isDark ? colors.surfaceRaised : colors.surface, tint) : tint;
}
const DENSE = 0.82;
export function denseTint(surface: string, tint?: string): string {
  const base = [1, 3, 5].map(i => parseInt(surface.slice(i, i + 2), 16));
  const [r, g, b, a = 1] = !tint ? [0, 0, 0, 0] : tint.startsWith('#') ? [1, 3, 5].map(i => parseInt(tint.slice(i, i + 2), 16)) : tint.replace(/rgba?\(|\)/g, '').split(',').map(Number);
  return `rgba(${[r, g, b].map((c, i) => Math.round(c! * a + base[i]! * (1 - a))).join(',')},${a === 1 ? 1 : DENSE})`;
}

/**
 * A floating control's material (IDENTIDAD.md § Vidrio: only on controls). iOS 26: native
 * Liquid Glass. Android, older iOS or Reduce Transparency: the solid brand surface,
 * so content passing below never muddies the text. A control also gets a neutral outline: over the glow the surface alone
 * barely stands out (#1013).
 *
 * `visible` switches the glass with its own animation: an opacity of 0 on a GlassView (or a
 * parent) stops it rendering, so fades never go through opacity.
 */
export function GlassSurface({ children, style, testID, tint, visible = true, interactive = false, outlined = interactive }: PropsWithChildren<{
  style?: StyleProp<ViewStyle>; testID?: string; tint?: string; visible?: boolean; interactive?: boolean;
  /** Without glass, draws the control's outline. On by default for interactive glass; set it when the touch target sits on top. */
  outlined?: boolean;
}>) {
  const { colors, isDark, scheme } = useOwnlevelTheme();
  const glass = useLiquidGlass(), glassTint = useGlassTint(tint);
  if (glass) {
    return (
      <GlassView colorScheme={isDark ? 'dark' : 'light'} glassEffectStyle={{ animate: true, animationDuration: 0.2, style: visible ? 'regular' : 'none' }}
        style={style} testID={testID} tintColor={glassTint} isInteractive={interactive}>
        {children}
      </GlassView>
    );
  }
  return (
    <View testID={testID} style={[{ backgroundColor: visible ? colors.surface : 'transparent' }, style,
      // A translucent tint is painted over the solid surface, never instead of it.
      tint && visible ? tint.startsWith('#') ? { backgroundColor: tint } : { experimental_backgroundImage: `linear-gradient(${tint}, ${tint})` } : null,
      outlined && visible && !tint && !StyleSheet.flatten(style)?.backgroundColor ? { borderWidth: 1, borderColor: scheme.outline } : null]}>
      {children}
    </View>
  );
}

/**
 * Neighbouring glass controls of one action share a container (iOS 26): they sample the same background and blend as one when
 * they touch. The spacing stays under the gap between them, so at rest each keeps its own shape; the native effect is only
 * created when a spacing is given. Elsewhere, and with Reduce Transparency, a plain view with the same layout. Controls only.
 */
export function GlassGroup({ children, style, testID }: PropsWithChildren<{ style?: StyleProp<ViewStyle>; testID?: string }>) {
  if (useLiquidGlass()) return <GlassContainer spacing={spacing.xs} style={style} testID={testID}>{children}</GlassContainer>;
  return <View style={style} testID={testID}>{children}</View>;
}
