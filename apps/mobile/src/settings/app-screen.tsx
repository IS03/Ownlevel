import { Switch, View } from 'react-native';
import { AppText, useOwnlevelTheme } from '@/design-system';
import { useHapticsPreference } from '@/platform/haptics';
import { EditorialScreen, ScreenTitle } from './editorial';
export function AppSettingsScreen() {
  const { colors } = useOwnlevelTheme();
  const haptics = useHapticsPreference();
  return (
    <EditorialScreen>
      <ScreenTitle>App</ScreenTitle>
      <AppText muted>En este dispositivo</AppText>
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
