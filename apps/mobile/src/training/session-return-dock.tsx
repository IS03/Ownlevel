import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInLeft } from 'react-native-reanimated';
import { AppIcon, AppText, GlassSurface, brandTokens, pressedStyle, spacing, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { restCountdownLabel } from './use-rest-countdown';
import type { SessionNavigation } from './use-session-navigation';

/**
 * UIKit supplies the accessory's Liquid Glass, safe area, height and transition. `inline`: the small place beside a minimized tab bar
 * (#814, 4), where only the time fits; VoiceOver still names the exercise.
 */
export function SessionRestAccessory({ navigation, inline = false }: { navigation: SessionNavigation; inline?: boolean }) {
  const { colors } = useOwnlevelTheme();
  if (!navigation.timer || !navigation.showRest) return null;
  return <Pressable accessibilityRole="button"
    accessibilityLabel={`Descanso de ${navigation.timer.exerciseName}: ${restCountdownLabel(navigation.seconds)}. Volver a la rutina en curso`}
    onPress={navigation.openSession} style={[styles.timer, inline && styles.inline]} testID="session-rest-accessory">
    {inline ? <AppText numeric variant="label" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: colors.primary }}>{restCountdownLabel(navigation.seconds)}</AppText> : <>
    <AppIcon name="clock" size={17} color={colors.primary} />
    <AppText numeric variant="label" style={{ color: colors.primary }}>{restCountdownLabel(navigation.seconds)}</AppText>
    <AppText muted numberOfLines={1} variant="caption" style={styles.flex}>· {navigation.timer.exerciseName}</AppText></>}
  </Pressable>;
}

/** UIKit keeps this control attached to the tab bar and moves it with the bar. */
export function SessionNavigationAccessory({ navigation, inline = false }: { navigation: SessionNavigation; inline?: boolean }) {
  const { colors } = useOwnlevelTheme();
  const reduceMotion = useReduceMotion();
  if (!navigation.showReturn || !navigation.session) return null;
  return <View style={styles.nativeAccessory}>
    {navigation.showRest ? <SessionRestAccessory navigation={navigation} inline={inline} /> : null}
    {inline && navigation.showRest ? null : <Pressable accessibilityRole="button" accessibilityLabel={`Volver a la rutina en curso: ${navigation.session.name}`}
      accessibilityHint={navigation.unavailable ? 'Última sesión conocida. Abrila para comprobar su estado.' : 'Continuá la sesión que dejaste en curso.'}
      onPress={navigation.openSession} style={({ pressed }) => pressedStyle(pressed, reduceMotion)} testID="session-return-accessory">
      <View style={styles.nativeReturn}><AppIcon name="dumbbell" size={24} color={colors.primary} /></View>
    </Pressable>}
  </View>;
}

/** Older iOS/Android keep a single glass control above their existing system bar. */
export function SessionReturnDock({ navigation }: { navigation: SessionNavigation }) {
  const insets = useSafeAreaInsets();
  const { colors } = useOwnlevelTheme();
  const reduceMotion = useReduceMotion();
  if (!navigation.session || navigation.inSession || navigation.keyboardVisible) return null;
  return <Animated.View testID="session-return-dock" pointerEvents="box-none"
    entering={reduceMotion ? undefined : FadeInLeft.duration(brandTokens.motion.duration.base).withInitialValues({ opacity: 1 })}
    style={[styles.dock, { bottom: insets.bottom + brandTokens.layout.tabBarHeight + spacing.sm }]}>
    <View pointerEvents="box-none" style={styles.row}>
      {navigation.showRest ? <GlassSurface interactive style={styles.timerGlass}><SessionRestAccessory navigation={navigation} /></GlassSurface> : <View style={styles.flex} pointerEvents="none" />}
      <Pressable accessibilityRole="button" accessibilityLabel={`Volver a la rutina en curso: ${navigation.session.name}`}
        accessibilityHint={navigation.unavailable ? 'Última sesión conocida. Abrila para comprobar su estado.' : 'Continuá la sesión que dejaste en curso.'}
        onPress={navigation.openSession} style={({ pressed }) => pressedStyle(pressed, reduceMotion)}>
        <GlassSurface interactive style={styles.circle}><AppIcon name="dumbbell" size={24} color={colors.primary} /></GlassSurface>
      </Pressable>
    </View>
  </Animated.View>;
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: spacing.lg, right: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, flex: { flex: 1 },
  timerGlass: { flex: 1, borderRadius: brandTokens.radius.full, overflow: 'hidden' },
  timer: { minHeight: brandTokens.layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  inline: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.sm },
  nativeAccessory: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.sm, paddingHorizontal: spacing.sm },
  nativeReturn: { minWidth: brandTokens.layout.minTouch, minHeight: brandTokens.layout.minTouch, alignItems: 'center', justifyContent: 'center' },
  circle: { width: brandTokens.layout.buttonHeight, height: brandTokens.layout.buttonHeight, borderRadius: brandTokens.radius.full, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
