import { useEffect, useState, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GlassContainer, GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';

import { useOwnlevelTheme } from './theme';
import { spacing } from './tokens';

/** Liquid Glass (iOS 26+) is used only when the API exists at runtime (some iOS 26 betas lack it). */
function liquidGlassSupported(): boolean {
  return Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
}

export function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceTransparencyEnabled?.().then(value => { if (alive) setReduced(value); }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', setReduced);
    return () => { alive = false; subscription?.remove(); };
  }, []);
  return reduced;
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
  const reduceTransparency = useReduceTransparency();
  if (liquidGlassSupported() && !reduceTransparency) {
    return (
      <GlassView colorScheme={isDark ? 'dark' : 'light'} glassEffectStyle={{ animate: true, animationDuration: 0.2, style: visible ? 'regular' : 'none' }}
        style={style} testID={testID} tintColor={tint} isInteractive={interactive}>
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
  const reduceTransparency = useReduceTransparency();
  if (liquidGlassSupported() && !reduceTransparency) return <GlassContainer spacing={spacing.xs} style={style} testID={testID}>{children}</GlassContainer>;
  return <View style={style} testID={testID}>{children}</View>;
}
