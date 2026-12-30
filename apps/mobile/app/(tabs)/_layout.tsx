import { usePathname } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { Platform, StyleSheet, View } from 'react-native';

import { NoticeHost, brandTokens, spacing, useOwnlevelTheme } from '@/design-system';
import { HomeNoticeCover } from '@/home/home-notice-cover';
import { haptics } from '@/platform/haptics';
import { SupplementsProvider } from '@/supplements/provider';
import { compactBarEnabled, tabBarMinimizeBehavior } from '@/training/compact-bar';
import { SessionRestAccessory, SessionReturnDock } from '@/training/session-return-dock';
import { supportsNativeSessionNavigation, useSessionNavigation, type SessionNavigation } from '@/training/use-session-navigation';

/** #814 (4): UIKit draws the accessory in two places; beside the minimized bar it is only the rest time. */
function PlacedRestAccessory({ navigation }: { navigation: SessionNavigation }) {
  return <SessionRestAccessory navigation={navigation} inline={NativeTabs.BottomAccessory.usePlacement() === 'inline'} />;
}

/** The running rest, and the workout's own rest button, float right above the bar: notices go above them, never over them. */
const RESTING = brandTokens.layout.buttonHeight + spacing.sm;

export default function TabsLayout() {
  const { colors, isDark } = useOwnlevelTheme();
  const sessionNavigation = useSessionNavigation();
  const dock = !supportsNativeSessionNavigation && sessionNavigation.showReturn;
  // Not `showRest`: that one drops while the keyboard is up, and a notice raised as a sheet closes would land on the rest coming back.
  const resting = sessionNavigation.inSession || (!!sessionNavigation.session && !!sessionNavigation.timer && sessionNavigation.seconds > 0);
  const minimizeBehavior = tabBarMinimizeBehavior(usePathname());

  return (
    // Notices raised in a tab (Inicio, Nutrición) stay visible over the others until they end or are dismissed.
    <View style={styles.root}><SupplementsProvider><HomeNoticeCover><NoticeHost bottomOffset={resting || dock ? RESTING : 0}><NativeTabs
      backgroundColor={colors.surface}
      backBehavior="history"
      blurEffect={isDark ? 'systemMaterialDark' : 'systemMaterialLight'}
      iconColor={{ default: colors.textMuted, selected: colors.primary }}
      indicatorColor={colors.surfaceRaised}
      {...(minimizeBehavior ? { minimizeBehavior } : null)}
      labelStyle={{
        default: { color: colors.textMuted },
        selected: { color: colors.primary, fontWeight: '600' },
      }}
      rippleColor={colors.surfaceRaised}
      screenListeners={{ tabPress: () => haptics.selection() }}
      shadowColor={colors.border}
      tintColor={colors.primary}
      unstable_nativeProps={{ ios: { bottomAccessoryHidden: !sessionNavigation.showRest } }}
    >
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Label>Inicio</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          md={{ default: 'home', selected: 'home' }}
          sf={{ default: 'house', selected: 'house.fill' }}
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="train">
        <NativeTabs.Trigger.Label>Entrenar</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          md={{ default: 'fitness_center', selected: 'fitness_center' }}
          sf={{ default: 'dumbbell', selected: 'dumbbell.fill' }}
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="nutrition">
        <NativeTabs.Trigger.Label>Nutrición</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          md={{ default: 'restaurant', selected: 'restaurant' }}
          sf={{ default: 'fork.knife', selected: 'fork.knife' }}
        />
      </NativeTabs.Trigger>
      {/* ProgressScroll sets its own header/insets. Do not have tabs override `never` with `automatic`.
          Other Progreso screens still explicitly request automatic insets; Android keeps its native wrapper. */}
      <NativeTabs.Trigger name="progress" disableAutomaticContentInsets={Platform.OS === 'ios'}>
        <NativeTabs.Trigger.Label>Progreso</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          md={{ default: 'show_chart', selected: 'show_chart' }}
          sf={{ default: 'chart.line.uptrend.xyaxis', selected: 'chart.line.uptrend.xyaxis' }}
        />
      </NativeTabs.Trigger>
      {/* #1011: the way back to the workout is UIKit's prominent tab: on the bar's own row, detached to its right. The bar narrows to
          make room and UIKit animates both (react-native-screens patch). Never the bottom accessory: that one floats above the bar. */}
      <NativeTabs.Trigger name="active-workout" role="search" disabled
        hidden={!supportsNativeSessionNavigation || !sessionNavigation.showReturn}
        accessibilityLabel={`Volver a la rutina en curso: ${sessionNavigation.session?.name ?? ''}`}
        listeners={{ tabPress: sessionNavigation.openSession }}>
        <NativeTabs.Trigger.Label hidden>En curso</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'dumbbell', selected: 'dumbbell.fill' }} md="fitness_center" />
      </NativeTabs.Trigger>
      {supportsNativeSessionNavigation ? <NativeTabs.BottomAccessory>
        {compactBarEnabled() ? <PlacedRestAccessory navigation={sessionNavigation} /> : <SessionRestAccessory navigation={sessionNavigation} />}
      </NativeTabs.BottomAccessory> : null}
    </NativeTabs>{supportsNativeSessionNavigation ? null : <SessionReturnDock navigation={sessionNavigation} />}</NoticeHost></HomeNoticeCover></SupplementsProvider></View>
  );
}
const styles = StyleSheet.create({ root: { flex: 1 } });
