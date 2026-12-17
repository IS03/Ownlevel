import { Redirect, Stack } from 'expo-router';
import { useStackScreenOptions } from '@/navigation/use-stack-screen-options';

/** F4 spike harness (D9): development builds only. */
export default function SpikeLayout() {
  const screenOptions = useStackScreenOptions();
  if (!__DEV__) return <Redirect href="/" />;
  return <Stack screenOptions={screenOptions}>
    <Stack.Screen name="index" options={{ title: 'Spike F4' }} />
    <Stack.Screen name="catalog" options={{ title: 'Explorar' }} />
    <Stack.Screen name="entry" options={{ title: '' }} />
    <Stack.Screen name="baseline" options={{ title: 'Biblioteca actual' }} />
    <Stack.Screen name="measure" options={{ title: 'Mediciones' }} />
    <Stack.Screen name="session" options={{ title: 'Sesión de prueba' }} />
  </Stack>;
}
