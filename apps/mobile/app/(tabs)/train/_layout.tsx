import { Platform } from 'react-native';
import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/navigation/use-stack-screen-options';
import { useSessionStartCover } from '@/training/session-start-cover';

export default function TrainLayout() {
  const screenOptions = useStackScreenOptions();
  // Behind the opaque "Iniciando…" the session takes its place at once: no push and no provisional header (#1049).
  const opening = useSessionStartCover().phase === 'opening';
  // As in Ajustes: iOS draws the native large title; Android leaves the bar empty and the screen draws it (ScreenTitle).
  const titled = Platform.OS === 'ios'
    ? { headerLargeTitleEnabled: true, headerLargeTitleStyle: screenOptions.headerTitleStyle, headerStyle: { backgroundColor: 'transparent' },
      headerLargeStyle: { backgroundColor: 'transparent' }, headerBackButtonMenuEnabled: false }
    : { headerTransparent: true, headerStyle: { backgroundColor: 'transparent' }, headerTitle: '' };
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={({ route }) => ({
        headerShown: false,
        animation: route.params && 'fromWorkoutReceipt' in route.params && route.params.fromWorkoutReceipt === '1' ? 'none' : undefined,
      })} />
      <Stack.Screen name="routines" options={{ title: 'Rutinas' }} />
      <Stack.Screen name="routines/archived" options={{ title: 'Archivadas' }} />
      <Stack.Screen name="routines/prepare/[id]" options={{ ...titled, title: 'Preparar sesión' }} />
      <Stack.Screen
        name="routines/[id]"
        options={{ headerBackButtonMenuEnabled: false, title: 'Rutinas' }}
      />
      <Stack.Screen name="exercises/index" options={{ title: 'Ejercicios' }} />
      <Stack.Screen name="exercises/[id]" options={{ title: 'Ejercicio' }} />
      <Stack.Screen name="exercises/catalog/[slug]" options={{ title: 'Catálogo' }} />
      <Stack.Screen name="session/[id]" options={{ title: 'Entrenar', ...(opening ? { animation: 'none', headerShown: false } : null) }} />
      <Stack.Screen name="history/index" options={{ title: 'Historial' }} />
      <Stack.Screen name="history/[id]" options={{ title: '', headerLargeTitleEnabled: false }} />
      <Stack.Screen name="history/exercise/[id]" options={{ headerShown: false, title: 'Ejercicio' }} />
      <Stack.Screen name="insights/index" options={{ headerShown: false, title: 'Comparaciones' }} />
      <Stack.Screen name="insights/[relation]" options={{ headerShown: false, title: 'Relación' }} />
      <Stack.Screen name="insights/evidence" options={{ headerShown: false, title: 'Ejercicio' }} />
      <Stack.Screen name="insights/feelings" options={{ headerShown: false, title: 'Cómo terminaste' }} />
      <Stack.Screen name="insights/period" options={{ headerShown: false, title: 'Últimos 3 meses' }} />
      <Stack.Screen name="insights/period-feelings" options={{ headerShown: false, title: 'Sensaciones del período' }} />
      <Stack.Screen name="insights/period-nutrition" options={{ headerShown: false, title: 'Comidas del período' }} />
      <Stack.Screen name="insights/temporal" options={{ headerShown: false, title: 'Horarios y comidas' }} />
      <Stack.Screen name="insights/tramo" options={{ headerShown: false, title: 'Cómo llegaste' }} />
      <Stack.Screen name="insights/own" options={{ headerShown: false, title: 'Tu rendimiento' }} />
      <Stack.Screen name="insights/weeks" options={{ headerShown: false, title: 'Semanas y días' }} />
      <Stack.Screen name="calendar" options={{ title: 'Calendario' }} />
      <Stack.Screen name="day/[date]" options={{ title: 'Día' }} />
      <Stack.Screen name="correct/[id]" options={{ headerShown: false, title: 'Corregir sesión' }} />
    </Stack>
  );
}
