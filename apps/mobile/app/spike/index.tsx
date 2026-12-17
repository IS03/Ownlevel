import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText, LinkRow, ListGroup, spacing, useOwnlevelTheme } from '@/design-system';
import { DATASETS, isDatasetBuilt, LOCAL_INFO, markOpen } from '@/catalog-spike/spike-store';

export default function SpikeHome() {
  const router = useRouter(), { colors } = useOwnlevelTheme();
  const open = (pathname: '/spike/catalog' | '/spike/baseline', dataset: string, label: string) => {
    markOpen(`${label}:${dataset}`);
    router.push({ pathname, params: { dataset } });
  };
  return <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
    <AppText muted variant="footnote">Spike de F4 en simulador (D9). Sin API ni Supabase: ejercicios propios y sesión son fixtures en memoria. Mediciones orientativas, no acreditadas.</AppText>
    <AppText variant="headline">Catálogo</AppText>
    <ListGroup>
      {DATASETS.map((dataset) => <LinkRow key={dataset.key} label={`Explorar · ${dataset.label}`} value={isDatasetBuilt(dataset.key) ? 'en memoria' : undefined} onPress={() => open('/spike/catalog', dataset.key, 'catalogo')} testID={`spike-catalog-${dataset.key}`} />)}
    </ListGroup>
    <AppText variant="headline">Línea de base</AppText>
    <ListGroup>
      {DATASETS.map((dataset) => <LinkRow key={dataset.key} label={`Biblioteca actual · ${dataset.label}`} onPress={() => open('/spike/baseline', dataset.key, 'base')} testID={`spike-baseline-${dataset.key}`} />)}
    </ListGroup>
    <ListGroup>
      <LinkRow label="Mediciones" onPress={() => router.push('/spike/measure')} testID="spike-measure" />
      <LinkRow label="Sesión de prueba" onPress={() => router.push('/spike/session')} testID="spike-session" />
    </ListGroup>
    <View style={{ gap: spacing.xs }}>
      <AppText muted variant="footnote">Copia local: {LOCAL_INFO.sourceCommit ? `${LOCAL_INFO.realCount} ejercicios del commit ${LOCAL_INFO.sourceCommit.slice(0, 7)}, ${LOCAL_INFO.imageBytes.toLocaleString('es-AR')} bytes de imágenes` : 'no hay copia local (stub vacío)'}.</AppText>
      {LOCAL_INFO.unknownMuscles.length ? <AppText muted variant="footnote">Músculos sin mapear: {LOCAL_INFO.unknownMuscles.join(', ')}</AppText> : null}
    </View>
  </ScrollView>;
}
