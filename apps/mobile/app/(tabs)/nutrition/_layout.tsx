import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/navigation/use-stack-screen-options';

// The SupplementsProvider lives in the tabs layout: Inicio and Nutrición share one controller (one journal, one day read).
export default function NutritionLayout() {
  return (
    <Stack screenOptions={useStackScreenOptions()}>
      <Stack.Screen name="index" options={{ title: 'Nutrición', headerShown: false }} />
      <Stack.Screen name="reports" options={{ title: 'Reporte nutricional' }} />
      <Stack.Screen name="supplements/index" options={{ title: 'Suplementos', headerShown: false }} />
      <Stack.Screen name="supplements/new" options={{ title: 'Nuevo suplemento', headerShown: false }} />
      <Stack.Screen name="supplements/[id]/index" options={{ title: 'Suplemento', headerShown: false }} />
      <Stack.Screen name="supplements/[id]/manage" options={{ title: 'Configuración', headerShown: false }} />
      <Stack.Screen name="supplements/[id]/edit" options={{ title: 'Nombre e ícono', headerShown: false }} />
      <Stack.Screen name="supplements/[id]/schedule" options={{ title: 'Cambiar pauta', headerShown: false }} />
    </Stack>
  );
}
