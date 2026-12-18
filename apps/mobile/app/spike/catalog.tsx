import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AppIcon, AppText, EmptyState, SearchField, spacing, useOwnlevelTheme } from '@/design-system';
import type { CatalogEntry } from '@/catalog-spike/catalog-types';
import { searchCatalog } from '@/catalog-spike/catalog-search';
import { getDataset, isDatasetBuilt, reportOpened, type DatasetKey } from '@/catalog-spike/spike-store';

/** D6: no image in list rows. Name, aliases and implement only. */
const CatalogRow = memo(function CatalogRow({ entry, onOpen, onFirstLayout }: { entry: CatalogEntry; onOpen: (entry: CatalogEntry) => void; onFirstLayout?: () => void }) {
  const { colors } = useOwnlevelTheme();
  const detail = [entry.implement, entry.aliases[0]].filter(Boolean).join(' · ');
  return <Pressable onLayout={onFirstLayout} accessibilityRole="button" accessibilityLabel={`Abrir ${entry.nameEs}`} onPress={() => onOpen(entry)} style={[styles.row, { borderBottomColor: colors.border }]} testID={`spike-row-${entry.ref}`}>
    <View style={{ flex: 1, gap: spacing.xs }}>
      <AppText variant="headline">{entry.nameEs}</AppText>
      {detail ? <AppText muted variant="footnote">{detail}</AppText> : null}
    </View>
    <AppIcon name="chevronRight" color={colors.textMuted} size={20} />
  </Pressable>;
});

export default function CatalogScreen() {
  const { dataset: raw } = useLocalSearchParams<{ dataset?: string }>();
  const key = (raw === '150' || raw === '708' ? raw : 'real') as DatasetKey;
  const cold = useRef(!isDatasetBuilt(key)).current;
  const dataset = useMemo(() => getDataset(key), [key]);
  const router = useRouter(), { colors } = useOwnlevelTheme();
  const [query, setQuery] = useState(''), [lastMs, setLastMs] = useState<number | null>(null);
  const [results, setResults] = useState(() => searchCatalog(dataset.index, ''));
  /** Search runs in the keystroke handler: the measured time is exactly the index scan. */
  const onQuery = (text: string) => {
    const started = performance.now();
    const found = searchCatalog(dataset.index, text);
    const ms = performance.now() - started;
    if (text) console.log(`[spike-search] ${key} "${text}" ${found.length} res ${ms.toFixed(2)} ms`);
    setQuery(text); setResults(found); setLastMs(text ? ms : null);
  };
  const reported = useRef(false);
  const onFirstLayout = useCallback(() => { if (!reported.current) { reported.current = true; reportOpened(`catalogo:${key}`, cold); } }, [cold, key]);
  const onOpen = useCallback((entry: CatalogEntry) => router.push({ pathname: '/spike/entry', params: { ref: entry.ref, dataset: key } }), [router, key]);
  const hasProvider = dataset.entries.some((entry) => entry.source === 'repdb');
  return <>
    <Stack.Screen options={{ title: 'Explorar' }} />
    <FlatList data={results} keyExtractor={(entry) => entry.ref} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }} initialNumToRender={12} windowSize={7} testID="spike-catalog-list"
      ListHeaderComponent={<View style={{ padding: spacing.lg, gap: spacing.sm }}>
        <SearchField label="Buscar ejercicio, alias o músculo" value={query} onChange={onQuery} testID="spike-search" />
        <AppText numeric muted variant="footnote">{results.length} de {dataset.index.size}{lastMs !== null ? ` · búsqueda ${lastMs.toFixed(2)} ms` : ''} · índice {dataset.buildMs.toFixed(1)} ms</AppText>
      </View>}
      renderItem={({ item, index }) => <CatalogRow entry={item} onOpen={onOpen} onFirstLayout={index === 0 ? onFirstLayout : undefined} />}
      ListEmptyComponent={<EmptyState title="Sin resultados" description="Probá con otro nombre, un alias o un músculo." />}
      ListFooterComponent={hasProvider ? <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://repdb.co')} style={{ padding: spacing.lg }}>
        <AppText muted variant="footnote">Exercise data by RepDB (repdb.co)</AppText>
      </Pressable> : null} />
  </>;
}

const styles = StyleSheet.create({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
