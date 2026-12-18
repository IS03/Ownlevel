import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText, Button, ListGroup, ListRow, spacing, useOwnlevelTheme } from '@/design-system';
import { buildCatalogIndex } from '@/catalog-spike/catalog-search';
import { asPersonals, baselineSearch, keystrokes, timeKeystrokes, timeSpikeSearch, type Stats } from '@/catalog-spike/baseline-model';
import { DATASETS, getDataset, LOCAL_INFO, openTimes } from '@/catalog-spike/spike-store';

type Row = { dataset: string; size: number; buildMs: number; spike: Stats; baseline: Stats };
const fmt = (stats: Stats) => `P50 ${stats.p50.toFixed(2)} · P95 ${stats.p95.toFixed(2)} · máx ${stats.max.toFixed(2)} ms`;

/** Orientative only (simulator, Debug JS): NOT the Release measurement of §10. */
export default function MeasureScreen() {
  const { colors } = useOwnlevelTheme();
  const [rows, setRows] = useState<Row[]>([]);
  const run = () => {
    const next = DATASETS.map(({ key, label }) => {
      const dataset = getDataset(key);
      const started = performance.now();
      const fresh = buildCatalogIndex(dataset.entries);
      const buildMs = performance.now() - started;
      const personals = asPersonals(dataset.entries);
      timeSpikeSearch(fresh, 1); timeKeystrokes((query) => baselineSearch(personals, query), 1); // warm-up
      return { dataset: label, size: fresh.size, buildMs, spike: timeSpikeSearch(fresh), baseline: timeKeystrokes((query) => baselineSearch(personals, query)) };
    });
    console.log(`[spike-measure] ${JSON.stringify({ keystrokes: keystrokes().length, rows: next, openTimes, imageBytes: LOCAL_INFO.imageBytes })}`);
    setRows(next);
  };
  return <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }} testID="spike-measure-screen">
    <AppText muted variant="footnote">Simulador y JS de desarrollo: orientativo, no acreditado. {keystrokes().length} pulsaciones × 5 rondas por conjunto.</AppText>
    <Button label="Medir búsqueda" onPress={run} testID="spike-measure-run" />
    {rows.map((row) => <View key={row.dataset} style={{ gap: spacing.xs }}>
      <AppText variant="headline">{row.dataset} ({row.size})</AppText>
      <ListGroup>
        <ListRow title="Índice nuevo" value={`${row.buildMs.toFixed(1)} ms`} numericValue />
        <ListRow title="Spike" subtitle={fmt(row.spike)} />
        <ListRow title="Biblioteca actual" subtitle={fmt(row.baseline)} />
      </ListGroup>
    </View>)}
    <AppText variant="headline">Aperturas registradas</AppText>
    <ListGroup>{openTimes.length ? openTimes.map((open, index) => <ListRow key={index} title={open.label} subtitle={open.cold ? 'frío' : 'caliente'} value={`${open.ms.toFixed(1)} ms`} numericValue />) : <ListRow title="Abrí Explorar o la línea de base desde el inicio del spike" />}</ListGroup>
    <AppText muted variant="footnote">Imágenes empaquetadas: {LOCAL_INFO.imageBytes.toLocaleString('es-AR')} bytes.</AppText>
  </ScrollView>;
}
