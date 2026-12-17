import { useCallback, useMemo, useRef, useState } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppIcon, AppText, SearchField, spacing, useOwnlevelTheme } from '@/design-system';
import { exerciseSummary } from '@/training/exercise-library-model';
import { asPersonals, baselineSearch } from '@/catalog-spike/baseline-model';
import { baselineOpened, getDataset, reportOpened, type DatasetKey } from '@/catalog-spike/spike-store';

/**
 * Baseline: the current library MODEL (filterExercises + groupExercises) with rows shaped like today's
 * (headline + footnote + chevron), without Swipeable, context menu or API reading.
 */
export default function BaselineScreen() {
  const { dataset: raw } = useLocalSearchParams<{ dataset?: string }>();
  const key = (raw === '150' || raw === '708' ? raw : 'real') as DatasetKey;
  const personals = useMemo(() => asPersonals(getDataset(key).entries), [key]);
  const cold = useRef(!baselineOpened.has(key)).current;
  baselineOpened.add(key);
  const { colors } = useOwnlevelTheme();
  const [query, setQuery] = useState('');
  const sections = useMemo(() => baselineSearch(personals, query).map((group) => ({ ...group, data: group.exercises })), [personals, query]);
  const reported = useRef(false);
  const onFirstLayout = useCallback(() => { if (!reported.current) { reported.current = true; reportOpened(`base:${key}`, cold); } }, [cold, key]);
  return <SectionList sections={sections} keyExtractor={(exercise) => exercise.id} stickySectionHeadersEnabled contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled"
    style={{ backgroundColor: colors.background }} testID="spike-baseline-list"
    ListHeaderComponent={<View style={{ padding: spacing.lg }}><SearchField label="Buscar ejercicio o músculo" value={query} onChange={setQuery} /></View>}
    renderSectionHeader={({ section }) => <View style={[styles.section, { backgroundColor: colors.background }]}><AppText variant="headline">{section.label}</AppText><AppText numeric muted variant="footnote">{section.data.length}</AppText></View>}
    renderItem={({ item, index, section }) => <View onLayout={index === 0 && section === sections[0] ? onFirstLayout : undefined} style={[styles.row, { borderBottomColor: colors.border }]}>
      <View style={{ flex: 1, gap: spacing.xs }}><AppText variant="headline">{item.name}</AppText>{exerciseSummary(item) ? <AppText muted variant="footnote">{exerciseSummary(item)}</AppText> : null}</View>
      <AppIcon name="chevronRight" color={colors.textMuted} size={20} />
    </View>} />;
}

const styles = StyleSheet.create({
  section: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
