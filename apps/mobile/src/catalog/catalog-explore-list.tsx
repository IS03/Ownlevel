/**
 * F4.2 · Explorar: lista virtualizada del catálogo, sin imágenes en las filas (D6). Cada fila muestra el nombre completo
 * con implemento, «Grupo · Implemento» y «En tu biblioteca» solo con un vínculo confirmado. Atribución al pie (D7).
 * Búsqueda, filtros y scroll viven en la pantalla de biblioteca, por pestaña: volver a Explorar los conserva.
 */
import { memo, type ReactElement } from 'react';
import { FlatList, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { AppIcon, AppText, EmptyState, InlineUnavailable, PressFeedback, UnavailableState, spacing, useOwnlevelTheme } from '@/design-system';
import type { MobileTrainingMuscleGroup } from '@/api/exercises';
import { CATALOG_ATTRIBUTION } from './catalog-feature';
import { FAVORITE_SLOT, FavoritesFilter, FavoriteStar } from './favorite-star';
import { isFavorite, type FavoritesState } from './favorites-state';
import { CatalogFacetMenu } from './catalog-facet-menu';
import { catalogFilterCount, catalogSummary, toggleFilter, type CatalogExploreFilters } from './catalog-explore-model';
import type { BundledCatalog, CatalogEntry } from './catalog-types';

const CatalogRow = memo(function CatalogRow({ entry, linked, first, favorite, onOpen, onFavorite }: {
  entry: CatalogEntry; linked: boolean; first: boolean; favorite: boolean | undefined; onOpen: (entry: CatalogEntry) => void; onFavorite: (entry: CatalogEntry) => void;
}) {
  const { colors } = useOwnlevelTheme();
  const summary = entry.status === 'active' ? catalogSummary(entry) : 'Ya no está en el catálogo';
  // Full-width row inside a clipped column without side padding: a square veil, so no corner is left uncovered.
  // The star sits over the row as its sibling (never a button inside a button); its place is reserved from the start.
  return <View><PressFeedback variant="row" radius={0} accessibilityRole="button" accessibilityLabel={[entry.nameEs, summary, linked ? 'En tu biblioteca' : null].filter(Boolean).join(', ')}
    accessibilityHint="Abre la ficha del catálogo" onPress={() => onOpen(entry)} testID={`catalog-row-${entry.ref}`}
    style={[styles.row, !first && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
    <View style={[styles.rowText, styles.beforeStar]}>
      <AppText variant="headline">{entry.nameEs}</AppText>
      {/* Sin acento: el champagne queda para lo que importa (IDENTIDAD.md); la señal es texto plano. En la misma línea que el
          resumen: el vínculo llega después de la lista y no cambia el alto de la fila. */}
      <AppText muted variant="footnote">{summary}{linked ? <AppText variant="footnote" testID="catalog-row-linked">{summary ? ' · ' : ''}En tu biblioteca</AppText> : null}</AppText>
    </View>
    <AppIcon name="chevronRight" color={colors.textMuted} size={20} />
  </PressFeedback><FavoriteStar name={entry.nameEs} favorite={favorite} onToggle={() => onFavorite(entry)} style={styles.star} /></View>;
});

export function CatalogExploreList({ catalog, results, linkedRefs, filters, groupOptions, implementOptions, favorites, favoritesOnly, onFavoritesOnly, onFavorite, onRetry, onFilters, onOpen, header, initialOffset, onOffset, androidSearch }: {
  catalog: BundledCatalog;
  results: readonly CatalogEntry[];
  linkedRefs: ReadonlySet<string>;
  filters: CatalogExploreFilters;
  groupOptions: readonly { value: MobileTrainingMuscleGroup; label: string }[];
  implementOptions: readonly string[];
  favorites: FavoritesState;
  favoritesOnly: boolean;
  onFavoritesOnly: (only: boolean) => void;
  onFavorite: (entry: CatalogEntry) => void;
  onRetry: () => void;
  onFilters: (update: (previous: CatalogExploreFilters) => CatalogExploreFilters) => void;
  onOpen: (entry: CatalogEntry) => void;
  /** Selector de pestañas y título, compartidos con Mis ejercicios. */
  header: ReactElement | null;
  /** Scroll con el que se había dejado Explorar; null la primera vez (respeta el inset automático del título). */
  initialOffset: number | null;
  onOffset: (offset: number) => void;
  androidSearch?: ReactElement | null;
}) {
  const { colors } = useOwnlevelTheme();
  const missing = catalog.status !== 'ready';
  const total = catalog.entries.filter((entry) => entry.status === 'active').length;
  return <FlatList data={missing ? [] : results} keyExtractor={(entry) => entry.ref} testID="catalog-explore"
    style={{ backgroundColor: colors.background, flex: 1 }} contentContainerStyle={{ paddingBottom: spacing.xxxl }}
    contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
    contentOffset={initialOffset === null ? undefined : { x: 0, y: initialOffset }} scrollEventThrottle={64}
    onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) => onOffset(event.nativeEvent.contentOffset.y)}
    initialNumToRender={14} windowSize={9} removeClippedSubviews
    ListHeaderComponent={<View style={styles.header}>
      {header}
      {androidSearch}
      {!missing ? <>
        <AppText numeric muted variant="subheadline" style={{ textAlign: 'right' }} testID="catalog-count">{results.length} {results.length === 1 ? 'ejercicio' : 'ejercicios'}</AppText>
        {/* Un menú por faceta, en una línea (regla de selectores compactos, design-2.0.md). */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.facets} testID="catalog-facets">
          <FavoritesFilter selected={favoritesOnly} disabled={favorites.status === 'unknown' && !favoritesOnly} onChange={onFavoritesOnly} />
          {groupOptions.length ? <CatalogFacetMenu title="Grupo" options={groupOptions} selected={filters.groups} onClear={() => onFilters((previous) => ({ ...previous, groups: [] }))}
            onToggle={(value) => onFilters((previous) => ({ ...previous, groups: toggleFilter(previous.groups, value) }))} /> : null}
          {implementOptions.length ? <CatalogFacetMenu title="Implemento" options={implementOptions.map((value) => ({ value, label: value }))} selected={filters.implements}
            onClear={() => onFilters((previous) => ({ ...previous, implements: [] }))}
            onToggle={(value) => onFilters((previous) => ({ ...previous, implements: toggleFilter(previous.implements, value) }))} /> : null}
        </ScrollView>
      </> : null}
    </View>}
    ListEmptyComponent={<View style={{ padding: spacing.lg }} testID="catalog-empty">
      {missing ? <UnavailableState title="Catálogo no disponible" description="Esta versión de la app no trae el catálogo de ejercicios. Tu biblioteca sigue igual." />
        : total === 0 ? <EmptyState title="El catálogo está vacío" description="Todavía no hay ejercicios para explorar." />
          : favoritesOnly && favorites.status === 'unknown' ? <InlineUnavailable message="No pudimos leer tus favoritos." actionLabel="Reintentar" onAction={onRetry} />
          : favoritesOnly && favorites.status !== 'unknown' && !favorites.catalog.size ? <EmptyState title="Sin favoritos en el catálogo" description="Tocá la estrella de un ejercicio para tenerlo a mano." />
          : <EmptyState title="Sin coincidencias" description={catalogFilterCount(filters) || favoritesOnly ? 'Probá otra búsqueda o sacá algún filtro.' : 'Probá con otro nombre, un alias o un músculo.'} />}
    </View>}
    ListFooterComponent={missing ? null : <AppText muted variant="caption" style={styles.attribution} testID="catalog-attribution">{CATALOG_ATTRIBUTION}</AppText>}
    renderItem={({ item, index }) => <View style={styles.rowClip}><CatalogRow entry={item} linked={linkedRefs.has(item.ref)} first={index === 0} favorite={isFavorite(favorites, { kind: 'catalog', id: item.ref })} onOpen={onOpen} onFavorite={onFavorite} /></View>} />;
}

const styles = StyleSheet.create({
  header: { padding: spacing.lg, gap: spacing.sm },
  facets: { gap: spacing.sm },
  rowClip: { marginHorizontal: spacing.lg, overflow: 'hidden' },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, gap: spacing.sm },
  rowText: { flex: 1, gap: spacing.xs },
  beforeStar: { marginRight: FAVORITE_SLOT },
  star: { position: 'absolute', top: 0, bottom: 0, right: 20 + spacing.sm },
  attribution: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, textAlign: 'center' },
});
