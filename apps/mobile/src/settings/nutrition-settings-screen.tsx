import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useMobileAuth } from '@/auth';
import { AppText, Button } from '@/design-system';
import { useHomePreferences } from '@/home/home-preferences-storage';
import { useMealMomentBands } from '@/nutrition/moment-bands-provider';
import { EditorialRow, EditorialScreen, ScreenTitle } from './editorial';
import { bandsSummary } from './meal-moments-screen';
import { SettingToggle } from './setting-rows';

/** Ajustes › Nutrición: when each meal is suggested and whether the estimated balance is shown (kept with Inicio's preferences, as before). */
export function NutritionSettingsScreen() {
  const router = useRouter();
  const { session } = useMobileAuth();
  const moments = useMealMomentBands();
  const { snapshot, store } = useHomePreferences(session?.user.id);
  return (
    <EditorialScreen>
      <ScreenTitle>Nutrición</ScreenTitle>
      <View>
        {moments ? <EditorialRow onPress={() => router.push('/settings/meal-moments')} title="Horarios de comidas">{bandsSummary(moments)}</EditorialRow> : null}
        {store && snapshot.status === 'ready' ? (
          <SettingToggle detail="En Inicio, lo que comiste menos tu gasto estimado." onChange={balance => void store.update(current => ({ ...current, balance }))} title="Balance estimado" value={snapshot.preferences.balance} />
        ) : null}
      </View>
      {store && snapshot.status === 'unreadable' ? (
        <View style={{ alignItems: 'flex-start' }} testID="nutrition-settings-unreadable">
          <AppText muted>No pudimos leer tus preferencias en este dispositivo. No cambiamos nada.</AppText>
          <Button label="Reintentar" onPress={() => void store.load()} variant="quiet" />
        </View>
      ) : null}
      {snapshot.persistenceFailed ? <AppText accessibilityLiveRegion="polite" muted variant="footnote">El cambio se ve, pero no pudimos guardarlo en este dispositivo.</AppText> : null}
    </EditorialScreen>
  );
}
