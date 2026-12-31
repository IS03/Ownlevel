import { useEffect, useLayoutEffect } from 'react';
import { AccessibilityInfo, ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';

import { useMobileApi } from '@/api';
import { AppText, GlassSurface, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { useBlocksExternalEntry } from '@/integrations/open-surfaces';

import { COVER_FADE_MS, sessionStartCover, useSessionStartCover } from './session-start-cover';

// Fades stay with Reduce Motion (identity): nothing here moves.
const fadeIn = FadeIn.duration(COVER_FADE_MS).reduceMotion(ReduceMotion.Never);
const fadeOut = FadeOut.duration(COVER_FADE_MS).reduceMotion(ReduceMotion.Never);

/** The single "Iniciando…" of the app, above the tabs. It also takes the touches, so a second tap can't start twice. */
export function SessionStartCoverHost() {
  const { phase } = useSessionStartCover();
  const { client } = useMobileApi();
  // The client belongs to one account. Signing out keeps this mounted and changing accounts recreates it: either way,
  // nothing of the previous account may navigate, hand over a detail or stay covered.
  useLayoutEffect(() => () => sessionStartCover.reset(), [client]);
  return phase === 'idle' ? null : <Cover opaque={phase === 'opening'} />;
}

function Cover({ opaque }: { opaque: boolean }) {
  useBlocksExternalEntry();
  const { colors } = useOwnlevelTheme();
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility('Iniciando entrenamiento');
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => back.remove();
  }, []);
  return (
    <Animated.View accessibilityViewIsModal entering={fadeIn} exiting={fadeOut} style={[StyleSheet.absoluteFill, styles.backdrop]} testID="session-starting">
      {opaque ? <Animated.View entering={fadeIn} style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} testID="session-starting-opaque" /> : null}
      <View accessible accessibilityLabel="Iniciando entrenamiento" accessibilityRole="progressbar">
        <GlassSurface style={styles.hud}>
          <ActivityIndicator color={colors.primary} />
          <AppText variant="subheadline">Iniciando…</AppText>
        </GlassSurface>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.08)', justifyContent: 'center' },
  hud: { alignItems: 'center', borderRadius: radius.card, gap: spacing.sm, justifyContent: 'center', minWidth: 140, paddingHorizontal: spacing.xl, paddingVertical: spacing.lg },
});
