import { memo, startTransition, useCallback, useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, SectionList, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { ReduceMotion } from 'react-native-reanimated';
import type { SearchBarCommands } from 'react-native-screens';
import type { MobileTrainingExercise, MobileTrainingExerciseRoutine } from '@/api/exercises';
import { getBundledCatalog } from '@/catalog/bundled-catalog-source';
import { CatalogExploreList } from '@/catalog/catalog-explore-list';
import { catalogFilterCount, catalogGroupOptions, catalogImplementOptions, catalogSlug, DEFAULT_CATALOG_FILTERS, exploreCatalog, linkedCatalogRefs, type CatalogExploreFilters } from '@/catalog/catalog-explore-model';
import { catalogEnabled } from '@/catalog/catalog-feature';
import { linkFor } from '@/catalog/catalog-link-state';
import { buildCatalogIndex } from '@/catalog/catalog-search';
import { useCatalogLinks } from '@/catalog/use-catalog-links';
import { FAVORITE_SLOT, FavoritesFilter, FavoriteStar } from '@/catalog/favorite-star';
import { isFavorite, retiredFavorites } from '@/catalog/favorites-state';
import { useExerciseFavorites } from '@/catalog/use-exercise-favorites';
import type { CatalogEntry } from '@/catalog/catalog-types';
import { PullRefreshControl, AppIcon, AppText, EmptyState, InlineUnavailable, PressFeedback, Skeleton, SkeletonRows, TextField, brandTokens, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { ExerciseEditorModal, type ExerciseEditorTarget } from './exercise-editor-modal';
import { ExerciseFilterModal } from './exercise-filter-modal';
import { ExerciseSegmented } from './exercise-segmented';
import { activeFilterCount, DEFAULT_EXERCISE_LIBRARY_FILTERS, exerciseSummary, filterExercises, groupExercises, MUSCLE_GROUP_OPTIONS, toggleValue, type ExerciseLibraryFilters } from './exercise-library-model';
import { TrainingContextMenu } from './routine-context-menu';
import { RoutineSheetButton } from './routine-sheet-button';
import { ExerciseAddRoutineSheet } from './exercise-add-routine-sheet';
import { ExerciseNotice } from './exercise-notice';
import { GroupChip } from './group-chip';
import { useExerciseLibrary } from './use-exercise-library';
import { trainingRoutineColor } from './routine-colors';
type RowActions = Record<'open' | 'edit' | 'add' | 'status', (exercise: MobileTrainingExercise) => void>;
/** Memoized with stable actions: screen state (sheets, search) never re-renders the native row menus. */
const ExerciseRow = memo(function ExerciseRow({ exercise, routines, disabled, actions, first, linked = false, favorite, onFavorite }: {
  exercise: MobileTrainingExercise; routines: MobileTrainingExerciseRoutine[]; disabled: boolean; actions: RowActions; first: boolean;
  /** F4.2: vínculo confirmado con el catálogo (solo con el interruptor activo). */
  linked?: boolean;
  /** F4.2b, solo con el interruptor activo: reserva el lugar de la estrella; `favorite` sin definir = no se sabe. */
  favorite?: boolean; onFavorite?: (exercise: MobileTrainingExercise) => void;
}) {
  const onOpen = () => actions.open(exercise), onEdit = () => actions.edit(exercise), onAdd = () => actions.add(exercise), onStatus = () => actions.status(exercise);
  const { colors, isDark } = useOwnlevelTheme(), [width, setWidth] = useState(0);
  const assigned = exercise.routineIds.map(id => routines.find(routine => routine.id === id)).filter((routine): routine is MobileTrainingExerciseRoutine => Boolean(routine));
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.rowClip}>
    <Swipeable enabled={!disabled} overshootRight={false} animationOptions={{ ...brandTokens.motion.spring, reduceMotion: ReduceMotion.System }} childrenContainerStyle={{ backgroundColor: colors.background }}
      renderRightActions={() => <PressFeedback variant="row" radius={0} accessibilityRole="button" accessibilityLabel={`${exercise.isActive ? 'Archivar' : 'Restaurar'} ${exercise.name}`} disabled={disabled} onPress={onStatus} style={[styles.swipe, { backgroundColor: colors.background }]}>
        {/* Resting tint that sets the action apart from the row (unchanged); the press response is PressFeedback's. */}
        <View pointerEvents="none" style={[styles.swipeTint, { backgroundColor: colors.text }]} />
        <AppIcon name="archive" color={colors.text} size={20} /><AppText variant="footnote">{exercise.isActive ? 'Archivar' : 'Restaurar'}</AppText></PressFeedback>}>
      <TrainingContextMenu name={exercise.name} width={width} disabled={disabled} onOpen={onOpen} actions={[
        ...(exercise.isActive ? [{ label: 'Agregar a una rutina', symbol: 'plus' as const, onPress: onAdd }] : []), { label: 'Editar', symbol: 'pencil', onPress: onEdit },
        { label: exercise.isActive ? 'Archivar' : 'Restaurar', symbol: 'archivebox', onPress: onStatus, separated: true }]}>
        <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel={`Abrir ${exercise.name}`} disabled={disabled} onPress={onOpen} testID={`exercise-row-${exercise.id}`}
          accessibilityActions={[{ name: 'edit', label: 'Editar' }, { name: 'status', label: exercise.isActive ? 'Archivar' : 'Restaurar' }, ...(exercise.isActive ? [{ name: 'add', label: 'Agregar a una rutina' }] : [])]}
          onAccessibilityAction={event => { if (disabled) return; if (event.nativeEvent.actionName === 'edit') onEdit(); else if (event.nativeEvent.actionName === 'status') onStatus(); else if (event.nativeEvent.actionName === 'add' && exercise.isActive) onAdd(); }}
          style={[styles.row, !first && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
          <View style={{ flex: 1, gap: spacing.xs }}><AppText variant="headline" testID="exercise-name">{exercise.name}</AppText>{exerciseSummary(exercise) || linked ? <AppText muted variant="footnote">{[exerciseSummary(exercise), linked ? 'Vinculado al catálogo' : null].filter(Boolean).join(' · ')}</AppText> : null}</View>
          {assigned.length ? <View accessible accessibilityLabel={`En ${assigned.map(routine => routine.name).join(' y ')}`} style={styles.dots}>
            {assigned.slice(0, 3).map(routine => <View key={routine.id} style={[styles.dot, { backgroundColor: routine.color ? trainingRoutineColor(routine.color, isDark) : colors.textMuted }]} />)}
            {assigned.length > 3 ? <AppText numeric muted variant="caption">+{assigned.length - 3}</AppText> : null}</View> : null}
          {onFavorite ? <View style={styles.starSlot} /> : null}
          <AppIcon name="chevronRight" color={colors.textMuted} size={20} />
        </PressFeedback>
      </TrainingContextMenu>
      {/* Hermana de la fila: el menú nativo toma todos los toques de su contenido. */}
      {onFavorite ? <FavoriteStar name={exercise.name} favorite={favorite} disabled={disabled} onToggle={() => onFavorite(exercise)} style={styles.star} /> : null}
    </Swipeable>
  </View>;
});
export function ExerciseLibraryScreen({ createIdempotencyKey = () => globalThis.crypto?.randomUUID?.() ?? `exercise-${Date.now()}-${Math.random()}` }: { createIdempotencyKey?: () => string }) {
  const library = useExerciseLibrary(), router = useRouter(), { colors } = useOwnlevelTheme();
  const [query, setQuery] = useState(''), [filters, setFilters] = useState<ExerciseLibraryFilters>(DEFAULT_EXERCISE_LIBRARY_FILTERS), [filtersOpen, setFiltersOpen] = useState(false);
  const [editor, setEditor] = useState<ExerciseEditorTarget>({ mode: 'create' }), [editorOpen, setEditorOpen] = useState(false), [adding, setAdding] = useState<MobileTrainingExercise | null>(null);
  const { refresh } = library;
  // F4.2 · Mis ejercicios | Explorar. Con el interruptor apagado nada de esto se usa y la pantalla abre igual que hoy.
  const catalogOn = catalogEnabled(), links = useCatalogLinks(library);
  const [tab, setTab] = useState<'mine' | 'explore'>('mine');
  const exploring = catalogOn && tab === 'explore';
  const [exploreQuery, setExploreQuery] = useState(''), [exploreFilters, setExploreFilters] = useState<CatalogExploreFilters>(DEFAULT_CATALOG_FILTERS);
  const searchBar = useRef<SearchBarCommands | null>(null), offsets = useRef({ mine: 0, explore: 0 });
  /** Offset con el que vuelve a abrir cada pestaña: se copia del scroll al salir de ella (evento, no render). */
  // null = nunca se salió de esa pestaña: sin contentOffset, para no pisar el inset automático del título grande.
  const [restore, setRestore] = useState<{ mine: number | null; explore: number | null }>({ mine: null, explore: null });
  const bundled = catalogOn ? getBundledCatalog() : null;
  const catalogIndex = useMemo(() => buildCatalogIndex(bundled?.status === 'ready' ? bundled.entries : []), [bundled]);
  const deferredExploreQuery = useDeferredValue(exploreQuery);
  const exploreResults = useMemo(() => (exploring ? exploreCatalog(catalogIndex, deferredExploreQuery, exploreFilters) : []), [catalogIndex, deferredExploreQuery, exploreFilters, exploring]);
  // F4.2b · Favoritos: un filtro por pestaña, cada una con su espacio (propios y catálogo no se mezclan).
  const favorites = useExerciseFavorites(library), { toggle } = favorites;
  const [favoritesOnly, setFavoritesOnly] = useState({ mine: false, explore: false });
  const favoriteExercise = useCallback((item: MobileTrainingExercise) => void toggle({ kind: 'personal', id: item.id }), [toggle]);
  const favoriteEntry = useCallback((item: CatalogEntry) => void toggle({ kind: 'catalog', id: item.ref }), [toggle]);
  const exploreShown = useMemo(() => {
    if (!favoritesOnly.explore) return exploreResults;
    const marked = exploreResults.filter(item => isFavorite(favorites.state, { kind: 'catalog', id: item.ref }));
    // Las retiradas no se buscan ni se clasifican: se ven solo sin búsqueda ni facetas.
    return deferredExploreQuery.trim() || catalogFilterCount(exploreFilters) ? marked : [...marked, ...retiredFavorites(favorites.state, bundled?.entries ?? [])];
  }, [bundled, deferredExploreQuery, exploreFilters, exploreResults, favorites.state, favoritesOnly.explore]);
  const linkedRefs = useMemo(() => linkedCatalogRefs(links.state, library.exercises), [links.state, library.exercises]);
  const groupOptions = useMemo(() => catalogGroupOptions(bundled?.entries ?? []), [bundled]);
  const implementOptions = useMemo(() => catalogImplementOptions(bundled?.entries ?? []), [bundled]);
  // Cada pestaña conserva su búsqueda, filtros y scroll; la barra de búsqueda nativa es una sola y se reescribe al cambiar.
  const switchTab = (next: 'mine' | 'explore') => { if (next === tab) return; const left = offsets.current[tab]; setRestore(previous => ({ ...previous, [tab]: left })); setTab(next); searchBar.current?.setText(next === 'explore' ? exploreQuery : query); };
  const trackOffset = catalogOn ? { ...(restore.mine === null ? null : { contentOffset: { x: 0, y: restore.mine } }), scrollEventThrottle: 64, onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => { offsets.current.mine = event.nativeEvent.contentOffset.y; } } : null;
  const tabs = catalogOn ? <ExerciseSegmented accessibilityLabel="Biblioteca" value={tab} options={[{ value: 'mine', label: 'Mis ejercicios' }, { value: 'explore', label: 'Explorar' }]} onChange={switchTab} /> : null;
  // Focus, foreground and the 30 s reuse belong to the retained library reading (useExerciseLibrary).
  const mine = catalogOn && favoritesOnly.mine ? library.exercises.filter(item => isFavorite(favorites.state, { kind: 'personal', id: item.id })) : library.exercises;
  const favoritesUnknown = catalogOn && favorites.state.status === 'unknown';
  const visible = filterExercises(mine, query, filters), sections = groupExercises(visible).map(group => ({ ...group, data: group.exercises }));
  // An explicit 401/403 closes AND discards the editor and the «Agregar a una rutina» sheet in this same render: they hold
  // a copy of a protected exercise (the editor form keeps its initial snapshot), so they unmount and never reopen when
  // access comes back. A network failure keeps them as they were.
  if (library.denied && (editorOpen || adding || editor.mode !== 'create')) { setEditorOpen(false); setEditor({ mode: 'create' }); setAdding(null); }
  const disabled = library.pending || Boolean(editorOpen || filtersOpen || adding);
  const activeFilters = activeFilterCount(filters);
  const setSearch = (text: string) => (exploring ? setExploreQuery(text) : setQuery(text));
  const openEditor = (target: ExerciseEditorTarget) => { setEditor(target); setEditorOpen(true); };
  const latest = useRef<RowActions | null>(null);
  const rowActions: RowActions = { open: item => router.push({ pathname: '/(tabs)/train/exercises/[id]', params: { id: item.id } }), edit: item => openEditor({ mode: 'edit', exercise: item }),
    add: setAdding, status: item => void library.status(item) };
  useLayoutEffect(() => { latest.current = rowActions; });
  const actions = useMemo<RowActions>(() => ({ open: item => latest.current?.open(item), edit: item => latest.current?.edit(item), add: item => latest.current?.add(item), status: item => latest.current?.status(item) }), []);
  // Sheets are modal: rows only lock on writes, so opening a sheet never re-renders every row.
  const rowsDisabled = library.pending;
  const applyFilters = (update: (previous: ExerciseLibraryFilters) => ExerciseLibraryFilters) => startTransition(() => setFilters(update));
  const header = <><Stack.Screen options={{ title: 'Ejercicios', headerSearchBarOptions: Platform.OS === 'ios' ? { ...(catalogOn ? { ref: searchBar } : null), placeholder: exploring ? 'Buscar en el catálogo' : 'Buscar ejercicio o músculo', hideWhenScrolling: false, hideNavigationBar: false, onChangeText: event => setSearch(event.nativeEvent.text), onCancelButtonPress: () => setSearch('') } : undefined, headerLargeTitleEnabled: Platform.OS === 'ios', headerLargeTitleStyle: { color: colors.text }, headerStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : colors.background }, headerLargeStyle: { backgroundColor: 'transparent' },
    headerRight: Platform.OS === 'ios' || exploring ? undefined : () => <RoutineSheetButton label="Nuevo ejercicio" icon="plus" accent disabled={disabled} onPress={() => openEditor({ mode: 'create' })} /> }} />
    {/* Explorar filtra con un menú por faceta sobre la lista: sin botones en la barra. */}
    {Platform.OS === 'ios' && !exploring ? <Stack.Toolbar placement="right"><Stack.Toolbar.Button icon="line.3.horizontal.decrease" accessibilityLabel={`Filtros, ${activeFilters} activos`} separateBackground tintColor={activeFilters ? colors.primary : colors.textMuted} disabled={disabled} onPress={() => setFiltersOpen(true)}>{activeFilters ? <Stack.Toolbar.Badge style={{ color: colors.primary, backgroundColor: colors.brandSubtle }}>{String(activeFilters)}</Stack.Toolbar.Badge> : null}</Stack.Toolbar.Button><Stack.Toolbar.Button icon="plus" accessibilityLabel="Nuevo ejercicio" separateBackground tintColor={colors.primary} disabled={disabled} onPress={() => openEditor({ mode: 'create' })} /></Stack.Toolbar> : null}</>;
  const androidExploreSearch = Platform.OS !== 'ios' ? <TextField label="Buscar en el catálogo" hideLabel search placeholder="Buscar en el catálogo" value={exploreQuery} onChangeText={setExploreQuery} /> : null;
  const explore = exploring && bundled ? <CatalogExploreList catalog={bundled} results={exploreShown} linkedRefs={linkedRefs} filters={exploreFilters} groupOptions={groupOptions} implementOptions={implementOptions}
    onFilters={update => startTransition(() => setExploreFilters(update))} onOpen={entry => router.push({ pathname: '/(tabs)/train/exercises/catalog/[slug]', params: { slug: catalogSlug(entry.ref) } })}
    favorites={favorites.state} favoritesOnly={favoritesOnly.explore} onFavoritesOnly={only => startTransition(() => setFavoritesOnly(previous => ({ ...previous, explore: only })))} onFavorite={favoriteEntry} onRetry={() => void refresh()}
    header={<>{Platform.OS !== 'ios' ? <AppText variant="largeTitle">Ejercicios</AppText> : null}{tabs}</>} androidSearch={androidExploreSearch}
    initialOffset={restore.explore} onOffset={offset => { offsets.current.explore = offset; }} /> : null;
  return <>{header}{explore ?? <SectionList {...trackOffset} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} sections={sections} stickySectionHeadersEnabled contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" style={{ backgroundColor: colors.background, flex: 1 }}
    contentContainerStyle={{ paddingBottom: spacing.xxxl }} testID="exercise-library-screen" keyExtractor={exercise => exercise.id}
    refreshControl={<PullRefreshControl onRefresh={() => { if (!disabled) return refresh(); }} tintColor={colors.primary} />}
    ListHeaderComponent={<View style={styles.searchArea}>
      {Platform.OS !== 'ios' ? <AppText variant="largeTitle">Ejercicios</AppText> : null}
      {tabs}
      {library.catalog ? <AppText numeric muted variant="subheadline" style={{ textAlign: 'right' }}>{visible.length} {visible.length === 1 ? 'ejercicio' : 'ejercicios'}</AppText> : null}
      {Platform.OS !== 'ios' ? <View style={styles.search}><TextField label="Buscar ejercicio o músculo" hideLabel search placeholder="Buscar ejercicio o músculo" value={query} onChangeText={setQuery} style={{ flex: 1 }} />
        <PressFeedback variant="control" radius={radius.input} accessibilityRole="button" accessibilityLabel={`Filtros, ${activeFilterCount(filters)} activos`} onPress={() => setFiltersOpen(true)} disabled={disabled} style={[styles.filter, { backgroundColor: colors.surfaceRaised }]}>
          <AppIcon name="filter" size={20} color={colors.textMuted} />{activeFilterCount(filters) ? <AppText numeric variant="caption">{activeFilterCount(filters)}</AppText> : null}</PressFeedback></View> : null}
      <ScrollView showsVerticalScrollIndicator={false} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {catalogOn ? <FavoritesFilter selected={favoritesOnly.mine} disabled={favoritesUnknown && !favoritesOnly.mine} onChange={only => startTransition(() => setFavoritesOnly(previous => ({ ...previous, mine: only })))} /> : null}
        <GroupChip label="Todos" selected={!filters.muscleGroups.length} onPress={() => applyFilters(previous => ({ ...previous, muscleGroups: [] }))} />
        {[...MUSCLE_GROUP_OPTIONS, { value: 'none' as const, label: 'Sin clasificar' }].map(group => <GroupChip key={group.value} label={group.label} selected={filters.muscleGroups.includes(group.value)} onPress={() => applyFilters(previous => ({ ...previous, muscleGroups: toggleValue(previous.muscleGroups, group.value) }))} />)}
      </ScrollView>
      {library.current && library.stale ? <InlineUnavailable message="Mostramos la última lectura confirmada." actionLabel="Reintentar" onAction={() => void refresh()} /> : null}
    </View>}
    ListEmptyComponent={<View style={{ padding: spacing.lg }}>{!library.current && library.state.status === 'loading' ? <Skeleton label="Cargando ejercicios" testID="exercise-library-loading"><SkeletonRows count={6} /></Skeleton> : !library.catalog ? <InlineUnavailable message="Biblioteca no disponible" actionLabel="Reintentar" onAction={() => void refresh()} /> : favoritesOnly.mine && favoritesUnknown ? <InlineUnavailable message="No pudimos leer tus favoritos." actionLabel="Reintentar" onAction={() => void refresh()} /> : favoritesOnly.mine && !mine.length && library.exercises.length ? <EmptyState title="Sin favoritos" description="Tocá la estrella de un ejercicio para tenerlo a mano." /> : <EmptyState title={library.exercises.length ? 'Sin resultados' : 'No tenés ejercicios'} description={library.exercises.length ? 'Probá otra búsqueda o cambiá los filtros.' : 'Creá un ejercicio para sumarlo a tus rutinas.'} />}</View>}
    renderSectionHeader={({ section }) => <View style={[styles.section, { backgroundColor: colors.background }]}><AppText variant="headline">{section.label}</AppText><AppText numeric muted variant="footnote">{section.data.length}</AppText></View>}
    renderItem={({ item, index }) => <ExerciseRow exercise={item} routines={library.routines} disabled={rowsDisabled} first={index === 0} actions={actions} linked={catalogOn && Boolean(linkFor(links.state, item.id))}
      favorite={catalogOn ? isFavorite(favorites.state, { kind: 'personal', id: item.id }) : undefined} onFavorite={catalogOn ? favoriteExercise : undefined} />} />}
    <ExerciseFilterModal open={filtersOpen} filters={filters} exercises={mine} query={query} onClose={() => setFiltersOpen(false)} onApply={next => { setFiltersOpen(false); applyFilters(() => next); }} />
    {library.denied ? null : <ExerciseEditorModal open={editorOpen} target={editor} pending={library.pending} createIdempotencyKey={createIdempotencyKey} onClose={() => setEditorOpen(false)} onSave={async (mutation, _ids, key) => {
      const error = await library.save(editor.mode === 'edit' ? editor.exercise : undefined, mutation, key); if (!error) setEditorOpen(false); return error;
    }} />}
    {adding && !library.denied ? <ExerciseAddRoutineSheet client={library.client} exercise={library.exercises.find(exercise => exercise.id === adding.id) ?? adding} onClose={() => setAdding(null)} onChanged={library.changed} onAdded={() => library.announce('Ejercicio agregado a la rutina')} /> : null}
    {library.notice ? <ExerciseNotice {...library.notice} disabled={library.pending} undo={library.notice.undo ? () => void library.status(library.notice!.undo!.exercise, library.notice!.undo!.active) : undefined} /> : null}
  </>;
}
const styles = StyleSheet.create({ searchArea: { padding: spacing.lg, gap: spacing.sm }, search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, filter: { height: 48, minWidth: 44, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center' }, chips: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs }, section: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm }, row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, gap: spacing.sm }, rowClip: { marginHorizontal: spacing.lg, overflow: 'hidden' }, starSlot: { width: FAVORITE_SLOT - spacing.sm }, star: { position: 'absolute', top: 0, bottom: 0, right: 20 + spacing.sm }, dots: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' }, dot: { width: 6, height: 6, borderRadius: radius.full }, swipeTint: { ...StyleSheet.absoluteFill, opacity: 0.06 }, swipe: { width: 88, alignItems: 'center', justifyContent: 'center', gap: spacing.xs } });
