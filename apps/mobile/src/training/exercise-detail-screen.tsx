import { useCallback, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useApiResource } from '@/api';
import type { MobileTrainingExercise } from '@/api/exercises';
import { PullRefreshControl, AppText, BlockError, Heading, InlineUnavailable, LinkRow, ListRow, Separator, UnavailableState, brandTokens, radius, spacing, useOwnlevelTheme, Skeleton, SkeletonRows, SkeletonSection, SkeletonText } from '@/design-system';
import { catalogByRef } from '@/catalog/bundled-catalog';
import { getBundledCatalog } from '@/catalog/bundled-catalog-source';
import { catalogSlug } from '@/catalog/catalog-explore-model';
import { catalogEnabled } from '@/catalog/catalog-feature';
import { linkFor } from '@/catalog/catalog-link-state';
import { useCatalogLinks } from '@/catalog/use-catalog-links';
import { FAVORITE_SLOT, FavoriteStar } from '@/catalog/favorite-star';
import { isFavorite } from '@/catalog/favorites-state';
import { useExerciseFavorites } from '@/catalog/use-exercise-favorites';
import { haptics } from '@/platform/haptics';
import { useExerciseLibrary, exerciseUnavailable } from './use-exercise-library';
import { ExerciseEditorModal } from './exercise-editor-modal';
import { ExerciseAddRoutineSheet } from './exercise-add-routine-sheet';
import { ExerciseNotice } from './exercise-notice';
import { TrainingContextMenu } from './routine-context-menu';
import { RoutineSheetButton } from './routine-sheet-button';
import { muscleGroupLabel } from './exercise-library-model';
import { exerciseSetLabel, fetchLastExercise } from './exercise-detail-model';
import { LOAD_STEP_UNSAVED, useLoadStep } from './load-step-storage';
import { dayHeading } from './history-model';
import { trainingRoutineColor } from './routine-colors';
export function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), library = useExerciseLibrary(), router = useRouter(), { colors, isDark } = useOwnlevelTheme();
  const [editing, setEditing] = useState<MobileTrainingExercise | null>(null), [adding, setAdding] = useState(false);
  // An explicit 401/403 closes AND discards the editor and the «Agregar a una rutina» sheet in this same render (they hold
  // a copy of the protected exercise); they never reopen when access comes back. A network failure keeps them.
  if (library.denied && (editing || adding)) { setEditing(null); setAdding(false); }
  const exercise = library.denied ? undefined : library.exercises.find(item => item.id === id);
  // F4.2: con un vínculo confirmado, indicación y acceso a la ficha de catálogo. Con el interruptor apagado no aparece.
  const links = useCatalogLinks(library), favorites = useExerciseFavorites(library);
  const catalogLink = catalogEnabled() && exercise ? linkFor(links.state, exercise.id) : null;
  const bundled = catalogLink ? getBundledCatalog() : null;
  const catalogEntry = catalogLink && bundled?.status === 'ready' ? catalogByRef(bundled).get(catalogLink.catalogRef) : undefined;
  const { fontScale, width } = useWindowDimensions();
  const stacked = fontScale > 1.3 || width < 360;
  const [compactTitleFor, setCompactTitleFor] = useState<string | null>(null);
  const measuredTitle = useRef<{ key: string; bottom: number } | null>(null);
  const scrollTop = useRef(0);
  const titleKey = exercise ? `${exercise.id}:${exercise.name}` : null;
  // Native large titles can truncate and their collapse depends on the native toolbar. Keep the bar compact
  // and populate it only after the measured, multiline title has fully passed the top of the viewport.
  const updateCompactTitle = () => {
    const measured = measuredTitle.current;
    setCompactTitleFor(measured && measured.key === titleKey && scrollTop.current >= measured.bottom ? titleKey : null);
  };
  const metadata = exercise ? [exercise.muscleGroup ? muscleGroupLabel(exercise.muscleGroup) : null,
    exercise.muscleGroupLabel?.trim(), exercise.implement, exercise.weightMode].filter(Boolean).join(' · ') : '';
  const loadLast = useCallback((signal: AbortSignal) => library.client && id ? fetchLastExercise(library.client, id, signal) : Promise.resolve(exerciseUnavailable), [library.client, id]);
  const last = useApiResource(loadLast), { refresh } = library;
  // Focus, foreground and the 30 s reuse belong to the retained library reading (useExerciseLibrary).
  const lastRead = last.state.status === 'ready' ? last.state.current : last.state.status === 'loading' ? undefined : last.state.previous;
  const locked = library.pending || Boolean(editing) || adding;
  const loadStep = useLoadStep(exercise?.id, exercise?.weightMode ?? null);
  const menu = exercise ? <Stack.Toolbar placement="right"><Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="Opciones del ejercicio" separateBackground disabled={locked}>
    <Stack.Toolbar.MenuAction icon="pencil" onPress={() => setEditing(exercise)}>Editar</Stack.Toolbar.MenuAction>
    {loadStep?.choices.length ? <Stack.Toolbar.Menu icon="plusminus" title={`Paso de carga: ${loadStep.label}`}>
      {loadStep.choices.map(choice => <Stack.Toolbar.MenuAction key={choice.key} isOn={choice.selected} onPress={() => { if (!choice.selected) { haptics.selection(); choice.choose(); } }}>{choice.label}</Stack.Toolbar.MenuAction>)}
    </Stack.Toolbar.Menu> : null}
    <Stack.Toolbar.MenuAction icon="archivebox" onPress={() => void library.status(exercise)}>{exercise.isActive ? 'Archivar' : 'Restaurar'}</Stack.Toolbar.MenuAction>
  </Stack.Toolbar.Menu></Stack.Toolbar> : null;
  return <><Stack.Screen options={{ title: exercise ? compactTitleFor === titleKey ? exercise.name : '' : 'Ejercicio',
    headerLargeTitleEnabled: false, headerStyle: { backgroundColor: colors.background },
    headerRight: Platform.OS !== 'ios' && exercise ? () => <TrainingContextMenu width={44} name={exercise.name} onOpen={() => undefined} disabled={locked} openOnTap actions={[
      { label: 'Editar', symbol: 'pencil', onPress: () => setEditing(exercise) }, { label: exercise.isActive ? 'Archivar' : 'Restaurar', symbol: 'archivebox', onPress: () => void library.status(exercise) }]}>
      <RoutineSheetButton label="Opciones del ejercicio" icon="more" disabled={locked} onPress={() => undefined} />
    </TrainingContextMenu> : undefined }} />
    {Platform.OS === 'ios' ? menu : null}
    <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentInsetAdjustmentBehavior="automatic" testID="exercise-detail" style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.content}
      scrollEventThrottle={16} onScroll={({ nativeEvent }) => {
        scrollTop.current = nativeEvent.contentOffset.y + (nativeEvent.contentInset?.top ?? 0);
        updateCompactTitle();
      }}
      refreshControl={<PullRefreshControl tintColor={colors.primary} onRefresh={() => locked ? undefined : Promise.all([refresh(), last.refresh()])} />}>
      {!exercise ? !library.current && library.state.status === 'loading' ? <Skeleton label="Cargando ejercicio"><SkeletonText variant="largeTitle" width="66%" /><SkeletonText variant="subheadline" width="45%" /><SkeletonSection titleWidth="60%"><SkeletonRows count={2} detail={false} /></SkeletonSection><SkeletonSection titleWidth="34%" /></Skeleton> : !library.catalog ? <InlineUnavailable message="No pudimos cargar el ejercicio." actionLabel="Reintentar" onAction={() => void refresh()} /> : <UnavailableState title="No encontramos el ejercicio" description="Ya no está disponible en tu biblioteca." /> : <>
        <Heading key={titleKey} testID="exercise-full-name" style={favorites.enabled ? styles.title : undefined} onLayout={({ nativeEvent: { layout } }) => {
          if (titleKey === null) return;
          measuredTitle.current = { key: titleKey, bottom: layout.y + layout.height };
          updateCompactTitle();
        }}>{exercise.name}</Heading>
        {favorites.enabled ? <FavoriteStar name={exercise.name} favorite={isFavorite(favorites.state, { kind: 'personal', id: exercise.id })} disabled={locked} onToggle={() => void favorites.toggle({ kind: 'personal', id: exercise.id })} style={styles.star} /> : null}
        {metadata ? <AppText muted variant="subheadline" testID="exercise-metadata">{metadata}</AppText> : null}
        {loadStep?.unsaved ? <AppText accessibilityLiveRegion="polite" muted variant="footnote">{LOAD_STEP_UNSAVED}</AppText> : null}
        {library.stale ? <InlineUnavailable message="Mostramos la última lectura confirmada." actionLabel="Reintentar" onAction={() => void refresh()} /> : null}
        {catalogLink ? <View testID="exercise-detail-catalog">{catalogEntry
          ? <LinkRow label="Vinculado al catálogo" value={catalogEntry.nameEs} onPress={() => router.push({ pathname: '/(tabs)/train/exercises/catalog/[slug]', params: { slug: catalogSlug(catalogEntry.ref) } })} testID="exercise-detail-catalog-link" />
          : <AppText muted variant="footnote">Vinculado a una referencia del catálogo que esta versión no trae.</AppText>}</View> : null}
        {!exercise.isActive ? <AppText muted variant="footnote">Ejercicio archivado. Restauralo desde ••• para volver a agregarlo. Tus rutinas y tu historial se conservan.</AppText> : null}
        <View style={styles.section} testID="exercise-detail-routines">
          <Heading level={2}>En tus rutinas activas</Heading>
          <View>
            {exercise.routineIds.map((routineId, index) => {
              const routine = library.routines.find(item => item.id === routineId);
              return <View key={routineId}>
                {index > 0 ? <Separator /> : null}
                <View style={styles.routineRow}>
                  {routine?.color ? <View style={[styles.dot, { backgroundColor: trainingRoutineColor(routine.color, isDark) }]} /> : null}
                  <View style={styles.flex}><ListRow title={routine?.name ?? 'Rutina'} onPress={() => router.push({ pathname: '/(tabs)/train/routines/[id]', params: { id: routineId } })} /></View>
                </View>
              </View>;
            })}
            {!exercise.routineIds.length ? <AppText muted variant="footnote">No está en tus rutinas activas.</AppText> : null}
            {exercise.isActive ? <>
              {exercise.routineIds.length > 0 ? <Separator /> : null}
              <ListRow title="Agregar a una rutina" icon="plus" disabled={locked} onPress={() => setAdding(true)} />
            </> : null}
          </View>
        </View>
        <View style={styles.section} testID="exercise-detail-last">
          <Heading level={2}>Última vez</Heading>
          {!lastRead && last.state.status === 'loading' ? <Skeleton label="Cargando la última vez"><SkeletonText variant="subheadline" width="55%" /><SkeletonRows count={3} detail={false} /></Skeleton> : !lastRead ? <BlockError message="No pudimos cargar la última vez." onRetry={() => void last.refresh()} /> : <>
            {last.state.status !== 'ready' ? <BlockError message="Mostramos la última lectura confirmada del historial." onRetry={() => void last.refresh()} /> : null}
            {!lastRead.data.latest ? <AppText muted>Todavía no lo hiciste.</AppText> : <>
              <AppText muted numeric variant="subheadline">{dayHeading(lastRead.data.latest.logDate)} · {lastRead.data.latest.routineName}</AppText>
              {lastRead.data.sets.length ? <View>
                {lastRead.data.sets.map((set, index) => {
                  const label = set.setKind === 'warmup' ? `Calentamiento · Serie ${set.setNumber}` : `Serie ${set.setNumber}`;
                  const value = exerciseSetLabel(set, lastRead.data.weightMode);
                  return <View key={set.setNumber}>
                    {index > 0 ? <Separator /> : null}
                    <View accessible accessibilityLabel={`${label}: ${value === '—' ? 'Sin valor registrado' : value}`} style={[styles.setRow, stacked && styles.setStacked]}>
                      <AppText muted numeric variant="subheadline">{label}</AppText>
                      <AppText numeric variant="headline">{value}</AppText>
                    </View>
                  </View>;
                })}
                <Separator />
              </View> : <AppText muted variant="footnote">Sin series registradas en esa sesión.</AppText>}
            </>}
          </>}
          <ListRow title="Ver historial completo" onPress={() => router.push(`/(tabs)/train/history/exercise/${id}`)} />
        </View>
        {exercise.notes ? <View style={styles.section}><Heading level={2}>Notas</Heading><AppText>{exercise.notes}</AppText></View> : null}
      </>}
    </ScrollView>
    {exercise && !library.denied ? <ExerciseEditorModal open={Boolean(editing)} target={{ mode: 'edit', exercise: editing ?? exercise }} createIdempotencyKey={() => ''} pending={library.pending} onClose={() => setEditing(null)} onSave={async mutation => { const error = await library.save(editing ?? exercise, mutation); if (!error) setEditing(null); return error; }} /> : null}
    {exercise && adding && !library.denied ? <ExerciseAddRoutineSheet client={library.client} exercise={exercise} onClose={() => setAdding(false)} onChanged={library.changed} onAdded={() => library.announce('Ejercicio agregado a la rutina')} /> : null}
    {library.notice ? <ExerciseNotice {...library.notice} disabled={library.pending} undo={library.notice.undo ? () => void library.status(library.notice!.undo!.exercise, library.notice!.undo!.active) : undefined} /> : null}
  </>;
}
const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxxl },
  title: { paddingRight: FAVORITE_SLOT + spacing.sm },
  star: { position: 'absolute', top: spacing.lg, right: spacing.lg },
  section: { gap: spacing.sm, marginTop: spacing.lg },
  routineRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  dot: { width: spacing.sm, height: spacing.sm, borderRadius: radius.full },
  flex: { flex: 1 },
  setRow: { minHeight: brandTokens.layout.rowHeight, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: spacing.md, rowGap: spacing.xs, paddingVertical: spacing.xs },
  setStacked: { flexDirection: 'column', alignItems: 'flex-start' },
});
