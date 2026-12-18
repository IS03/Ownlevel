/**
 * F4.2 · Hoja de vínculos desde la ficha de catálogo. Nada se infiere: la persona elige el ejercicio propio, ve la
 * comparación y confirma.
 *
 * - `pick`: elegir uno de tus ejercicios activos (buscador local) → comparación → confirmar.
 * - `suggest`: al agregar, si ya tenés ejercicios con ese nombre o un alias, se ofrecen primero; «Crear igual» solo
 *   si el nombre del catálogo está libre.
 * - `unlink`: elegir cuál desvincular cuando hay varios (con uno solo, se confirma directo).
 *
 * Vincular o desvincular nunca toca el ejercicio propio: mismo ID, nombre, notas, rutinas e historial.
 */
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { MobileTrainingExercise } from '@/api/exercises';
import { AppText, Button, FormGroup, ListRow, SearchField, spacing } from '@/design-system';
import { exerciseSummary } from '@/training/exercise-library-model';
import { RoutineEditorSheet } from '@/training/routine-editor-sheet';
import { RoutineSheetButton } from '@/training/routine-sheet-button';
import { catalogSummary } from './catalog-explore-model';
import { normalizeSearch } from './catalog-search';
import type { CatalogEntry } from './catalog-types';

export type CatalogLinkSheetMode =
  | { kind: 'pick' }
  | { kind: 'suggest'; candidates: readonly MobileTrainingExercise[]; canCreate: boolean }
  | { kind: 'unlink'; personals: readonly MobileTrainingExercise[] };

export function CatalogLinkSheet({ entry, mode, personals, currentRefName, pending, onLink, onUnlink, onCreate, onClose }: {
  entry: CatalogEntry;
  mode: CatalogLinkSheetMode;
  /** Tus ejercicios activos que todavía no apuntan a esta referencia. */
  personals: readonly MobileTrainingExercise[];
  /** Nombre del catálogo al que hoy apunta un ejercicio propio (si apunta a otra referencia), para la comparación. */
  currentRefName: (exercise: MobileTrainingExercise) => string | null;
  pending: boolean;
  onLink: (exercise: MobileTrainingExercise) => void;
  onUnlink: (exercise: MobileTrainingExercise) => void;
  onCreate: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<MobileTrainingExercise | null>(mode.kind === 'unlink' && mode.personals.length === 1 ? mode.personals[0] : null);
  const list = mode.kind === 'pick' ? personals : mode.kind === 'suggest' ? mode.candidates : mode.personals;
  const visible = useMemo(() => {
    const needle = normalizeSearch(query);
    return needle ? list.filter((item) => normalizeSearch(item.name).includes(needle)) : list;
  }, [list, query]);
  const unlinking = mode.kind === 'unlink';
  const title = unlinking ? 'Desvincular' : mode.kind === 'suggest' ? 'Ya tenés uno parecido' : 'Vincular con uno mío';
  const back = chosen && !(unlinking && mode.personals.length === 1);
  return <RoutineEditorSheet open dirty={false} pending={pending} onClose={() => { if (!pending) onClose(); }} onDismissed={() => undefined}>
    <View style={{ flex: 1 }} testID="catalog-link-sheet">
      <View style={styles.header}>
        <RoutineSheetButton label={back ? 'Volver' : 'Cerrar'} icon={back ? 'chevronLeft' : 'close'} disabled={pending} onPress={() => (back ? setChosen(null) : onClose())} />
        <AppText variant="headline" style={{ flex: 1 }}>{title}</AppText>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {chosen ? <Comparison entry={entry} exercise={chosen} unlinking={unlinking} previous={unlinking ? null : currentRefName(chosen)} /> : <>
          {mode.kind === 'suggest' ? <AppText muted>Vinculá el tuyo para no duplicarlo. Tu ejercicio no cambia.</AppText> : null}
          {mode.kind === 'pick' && list.length > 6 ? <SearchField label="Buscar en tus ejercicios" value={query} onChange={setQuery} testID="catalog-link-search" /> : null}
          {visible.length ? <FormGroup>{visible.map((item) => <ListRow key={item.id} title={item.name} subtitle={exerciseSummary(item) || undefined}
            disabled={pending} onPress={() => setChosen(item)} testID={`catalog-link-option-${item.id}`} />)}</FormGroup>
            : <AppText muted>{list.length ? 'Ninguno coincide con la búsqueda.' : 'No tenés ejercicios activos para vincular.'}</AppText>}
        </>}
      </ScrollView>
      <View style={styles.footer}>
        {chosen ? <Button label={unlinking ? 'Desvincular' : 'Vincular'} loading={pending} onPress={() => (unlinking ? onUnlink(chosen) : onLink(chosen))} testID="catalog-link-confirm" />
          : mode.kind === 'suggest' && mode.canCreate ? <Button variant="secondary" label="Agregar igual como uno nuevo" disabled={pending} onPress={onCreate} testID="catalog-create-anyway" /> : null}
      </View>
    </View>
  </RoutineEditorSheet>;
}

function Comparison({ entry, exercise, unlinking, previous }: { entry: CatalogEntry; exercise: MobileTrainingExercise; unlinking: boolean; previous: string | null }) {
  return <View style={styles.comparison} testID="catalog-link-comparison">
    <View style={styles.side}>
      <AppText muted variant="footnote">Tu ejercicio</AppText>
      <AppText variant="headline">{exercise.name}</AppText>
      <AppText muted variant="footnote">{exerciseSummary(exercise) || 'Sin grupo ni implemento'}</AppText>
    </View>
    <View style={styles.side}>
      <AppText muted variant="footnote">Catálogo</AppText>
      <AppText variant="headline">{entry.nameEs}</AppText>
      <AppText muted variant="footnote">{catalogSummary(entry)}</AppText>
    </View>
    {previous ? <AppText variant="footnote">Hoy está vinculado a «{previous}». Al confirmar, pasa a esta referencia.</AppText> : null}
    <AppText muted variant="footnote">{unlinking
      ? 'Se quita solo la referencia del catálogo. Tu ejercicio, sus rutinas y su historial quedan igual.'
      : 'Tu ejercicio no cambia: mismo nombre, notas, rutinas e historial. Solo suma la referencia del catálogo.'}</AppText>
  </View>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  content: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  footer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  comparison: { gap: spacing.md },
  side: { gap: spacing.xs },
});
