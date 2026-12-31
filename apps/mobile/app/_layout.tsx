import AsyncStorage from '@react-native-async-storage/async-storage';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { Appearance } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { MobileAuthProvider, useMobileAuth } from '@/auth';
import { MobileApiProvider, useMobileApi } from '@/api';
import { brandTokens, createAppearanceStorage, createThemePreferenceStorage, OwnlevelThemeProvider, useOwnlevelTheme } from '@/design-system';
import { NutritionStagesProvider } from '@/stages/stages-provider';
import { MetricPresentationProvider } from '@/metrics/presentation-provider';
import { NutritionConfigurationProvider } from '@/nutrition/config-provider';
import { MealMomentBandsProvider } from '@/nutrition/moment-bands-provider';
import { initHapticsPreference } from '@/platform/haptics';
import { createHapticsPreferenceStorage } from '@/platform/haptics-preference';
import { removeRetiredLocalData } from '@/platform/retired-local-data';
import { useStackScreenOptions } from '@/navigation/use-stack-screen-options';
import { SessionPresenceProvider } from '@/training/session-presence-provider';
import { SessionStartCoverHost } from '@/training/session-start-cover-host';
import { NoticesLifetime } from '@/notices/notices-lifetime';
import { EntryTransitionProvider } from '@/entry/transition';
import { IntegrationIntentHost } from '@/integrations/intent-host';

const themePreference = createThemePreferenceStorage(AsyncStorage);
const appearancePreference = createAppearanceStorage(AsyncStorage);
initHapticsPreference(createHapticsPreferenceStorage(AsyncStorage));
void removeRetiredLocalData(AsyncStorage);

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Fast refresh can call this after the native splash has already been handled.
});
SplashScreen.setOptions({ duration: brandTokens.motion.duration.base, fade: true });

function RootNavigator() {
  const { session } = useMobileAuth();
  const { colors, isDark, mode } = useOwnlevelTheme();
  const screenOptions = useStackScreenOptions();
  const navigationTheme = useMemo(
    () => ({
      ...(isDark ? DarkTheme : DefaultTheme),
      colors: {
        ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
        background: colors.background,
        border: colors.border,
        card: colors.surface,
        primary: colors.primary,
        text: colors.text,
      },
    }),
    [colors, isDark],
  );

  useEffect(() => {
    // Native chrome (tab bar glass, menus, pickers) follows the app's theme, not only the system's:
    // with a forced theme the selected tab kept the system appearance and lost contrast.
    Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode);
  }, [mode]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => {
      // System chrome theming is best-effort on unsupported targets.
    });
  }, [colors.background]);

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <NutritionConfigurationProvider>
      <MealMomentBandsProvider>
      <NutritionStagesProvider>
      <MetricPresentationProvider>
      <SessionPresenceProvider>
      <NoticesLifetime>
      <Stack screenOptions={screenOptions}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="auth" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={Boolean(session)}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ headerShown: false }} />
          <Stack.Screen name="history" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
      <IntegrationIntentHost />
      <SessionStartCoverHost />
      </NoticesLifetime>
      </SessionPresenceProvider>
      </MetricPresentationProvider>
      </NutritionStagesProvider>
      </MealMomentBandsProvider>
      </NutritionConfigurationProvider>
    </NavigationThemeProvider>
  );
}

function EntryNavigator() {
  const { client } = useMobileApi();
  return <EntryTransitionProvider client={client}><RootNavigator /></EntryTransitionProvider>;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider>
      <OwnlevelThemeProvider appearancePersistence={appearancePreference} persistence={themePreference}>
        <MobileAuthProvider>
          <MobileApiProvider>
            <EntryNavigator />
          </MobileApiProvider>
        </MobileAuthProvider>
      </OwnlevelThemeProvider>
    </SafeAreaProvider></GestureHandlerRootView>
  );
}
