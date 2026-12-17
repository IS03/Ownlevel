import { Switch, View } from 'react-native';
import { AppText, useOwnlevelTheme, type ThemeMode } from '@/design-system';
import { useHapticsPreference } from '@/platform/haptics';
import { SettingsSegmented } from './native-segmented';
import { EditorialScreen, ScreenTitle } from './editorial';
import { ThemePreview } from './theme-preview';
const themes: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
];
export function AppSettingsScreen() {
  const { mode, setMode, colors } = useOwnlevelTheme();
  const haptics = useHapticsPreference();
  return (
    <EditorialScreen>
      <ScreenTitle>App</ScreenTitle>
      <AppText muted>En este dispositivo</AppText>
      {/* Title and its control together: a row with a separator left an empty band above the selector. */}
      <View style={{ gap: 12 }}>
        <AppText variant="headline">Apariencia</AppText>
        <SettingsSegmented
          accessibilityLabel="Tema"
          options={themes}
          value={mode}
          onChange={setMode}
        />
        <ThemePreview />
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <View style={{ flex: 1 }}>
          <AppText variant="headline">Vibración</AppText>
          <AppText muted variant="footnote">
            Una señal al completar una serie o cambiar un valor.
          </AppText>
        </View>
        <Switch
          accessibilityLabel="Vibración"
          value={haptics.enabled}
          onValueChange={haptics.setEnabled}
          trackColor={{ true: colors.primary }}
        />
      </View>
      {haptics.persistenceFailed ? (
        <AppText accessibilityLiveRegion="polite" muted>
          La vibración cambió, pero no pudimos recordarla para la próxima vez.
        </AppText>
      ) : null}
    </EditorialScreen>
  );
}
