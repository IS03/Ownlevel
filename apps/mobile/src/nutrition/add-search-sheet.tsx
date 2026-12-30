import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Modal, Platform, SectionList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { AppText, BlockError, LinkRow, PressFeedback, SegmentedControl, Skeleton, SkeletonRows, brandTokens, radius, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { useBlocksExternalEntry } from '@/integrations/open-surfaces';
import type { QuickOption } from '@/api/nutrition-quick';
import type { FoodController, FoodState } from './food-controller';
import type { QuickController, QuickState } from './quick-controller';
import { RECENTS_SHOWN, addSources, browseSections, searchToAdd, type AddFilter, type AddResult } from './add-search-model';
import { AlphabetIndex, AlphabetPicker, INDEX_ROW_INSET } from './alphabet-index';
import { FoodRowContent, macros, portion } from './food-row';
import { MealDateControl } from './meal-date-control';
import { MealSearch, MealSheet, mealShown as shown, mealSheetStyles as shared } from './meal-sheet';
import { QuickEditor } from './quick-editor';
import { nutritionToday, shiftNutritionDate } from './day-format';
import type { PlanController, PlanState } from './plan-controller';
import { planRange } from './plan-model';
import { useLetterList } from './use-letter-list';

/** `confirming`: a result is open in its own confirmation. `leaving`: what opens once the sheet is gone (never sheet over sheet). */
/** `planning`: the confirmation is on «Prever»; opened on a day ahead, nothing else fits. */
export type AddSearch = { planning?: boolean; date: string; confirming: boolean; leaving: (() => void) | null };

/** `title` null: rows that go right under the search field. A letter's own key is its letter, so the index can find it. */
type Item = AddResult & { row: string };
type Section = { key: string; title: string | null; data: Item[] };
/** Below this many things the alphabet would be longer than the list. */
const LETTERS_FROM = 12;
const FILTERS = [{ value: 'all', label: 'Todo' }, { value: 'meals', label: 'Comidas' }, { value: 'recipes', label: 'Recetas' }, { value: 'foods', label: 'Alimentos' }] as const;
const LIBRARY: Record<AddFilter, { title: string; none: string }> = {
  all: { title: 'Comidas y alimentos', none: 'Todavía no guardaste comidas ni alimentos.' }, meals: { title: 'Tus comidas', none: 'Todavía no guardaste comidas.' },
  recipes: { title: 'Tus recetas', none: 'Todavía no guardaste recetas.' }, foods: { title: 'Tus alimentos', none: 'Todavía no guardaste alimentos.' },
};
const dayMonth = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const lastEaten = (date: string | null) => !date ? null : date === shiftNutritionDate(nutritionToday(), -1) ? 'Ayer' : dayMonth.format(new Date(`${date}T12:00:00Z`));

const ResultRow = memo(function ResultRow({ item, inset, typed, onOpen }: { item: Item; inset: number; /** The list mixes types: each row says its own. */ typed: boolean; onOpen: (option: QuickOption) => void }) {
  const { colors } = useOwnlevelTheme();
  const { option, type, usable, note } = item, food = type === 'Alimento', recent = item.row.startsWith('recent:');
  const parts = !food && option.items.length ? ` · ${option.items.length} ${option.items.length === 1 ? 'ingrediente' : 'ingredientes'}` : '';
  return <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" disabled={!usable} accessibilityState={{ disabled: !usable }} testID={`add-result-${item.row}`}
    accessibilityLabel={`${option.name}, ${note ? `${note}, ` : ''}${type}, ${usable ? `${shown(option.calories)} kilocalorías` : 'sin calorías'}`} onPress={() => onOpen(option)}
    style={[shared.row, styles.result, { borderColor: colors.border, paddingRight: inset }]}>
    <FoodRowContent name={option.name} quantity={food && usable ? portion(option.items[0]?.quantity, option.items[0]?.unit) : null} calories={option.calories}
      detail={usable ? `${note ? `${note} · ` : ''}${macros(option)}${parts}` : 'Completá calorías para poder agregarlo.'} caption={recent ? lastEaten(option.lastUsedDate) : typed ? type : null} />
  </PressFeedback>;
});

/**
 * Nutrición 2.0, block 2 (#949, #1016) · What «Agregar comida» opens: everything that can be added, in one place. Empty, it
 * shows the pinned meals, the recent ones and the whole library A–Z (saved meals, recipes and foods), with the alphabet
 * index; typing searches all of it on the device. It uses the two reads the day already makes, never the history (that is
 * N4's own search). A result opens the confirmation its type already has, inside this same native sheet, over the list, so
 * going back keeps the text and the place. Nothing is registered, saved or pinned here.
 */
export function AddSearchSheet({ search, onChange, quick, foods, pinnedIds, onManual, plans }: {
  plans: { controller: PlanController; state: PlanState };
  search: AddSearch; onChange: (next: AddSearch | null) => void;
  quick: { controller: QuickController; state: QuickState }; foods: { controller: FoodController; state: FoodState };
  pinnedIds: readonly string[];
  /** «Cargar a mano» with what was being searched as its title. */
  onManual: (title: string) => void;
}) {
  useBlocksExternalEntry(!search.leaving);
  const reduced = useReduceMotion();
  const [query, setQuery] = useState(''), [filter, setFilter] = useState<AddFilter>('all'), [allRecents, setAllRecents] = useState(false);
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0, large = useWindowDimensions().fontScale > 1.3;
  const { options, optionsError } = quick.state, catalog = foods.state.catalog;
  const saved = options?.saved.status === 'ok' ? options.saved.items : null;
  const recents = options?.suggested.status === 'ok' ? options.suggested.items : null;
  const savedFailed = !quick.state.optionsLoading && (optionsError || options?.saved.status === 'unavailable'), foodsFailed = !foods.state.listLoading && foods.state.listError;
  const recentsFailed = !quick.state.optionsLoading && !optionsError && options?.suggested.status === 'unavailable';
  const waiting = (!saved && !savedFailed) || (!catalog && !foodsFailed), failed = savedFailed || foodsFailed || recentsFailed;
  const text = query.trim(), ahead = search.date > nutritionToday();
  const sources = useMemo(() => addSources({ saved, foods: catalog, recents }), [catalog, recents, saved]);
  const browse = useMemo(() => browseSections(sources, pinnedIds, filter), [filter, pinnedIds, sources]);
  const found = useMemo(() => searchToAdd(sources, pinnedIds, text, filter), [filter, pinnedIds, sources, text]);
  const sections = useMemo<Section[]>(() => {
    const rows = (entries: AddResult[], prefix = '') => entries.map(entry => ({ ...entry, row: `${prefix}${entry.key}` }));
    if (text) return found.length ? [{ key: 'results', title: null, data: rows(found) }] : [];
    return [
      ...(browse.pinned.length ? [{ key: 'pinned', title: 'Fijadas', data: rows(browse.pinned, 'pinned:') }] : []),
      ...(browse.recents.length ? [{ key: 'recents', title: 'Recientes', data: rows(allRecents ? browse.recents : browse.recents.slice(0, RECENTS_SHOWN), 'recent:') }] : []),
      // The library waits for both lists: rows of the second one never push the ones already being read.
      ...(browse.count && !waiting ? [{ key: 'library', title: LIBRARY[filter].title, data: [] }, ...browse.letters.map(letter => ({ key: letter.key, title: letter.key, data: rows(letter.data) }))] : []),
    ];
  }, [allRecents, browse, filter, found, text, waiting]);
  const present = useMemo(() => new Set(browse.letters.map(letter => letter.key)), [browse]);
  const { jump, toTop, listProps } = useLetterList<Item, Section>(sections);
  const indexed = !text && !waiting && browse.count >= LETTERS_FROM, side = indexed && !large, inset = side ? INDEX_ROW_INSET : 0;

  // Stable, so opening a result does not draw the whole list again under its confirmation.
  const place = useRef({ search, onChange });
  useEffect(() => { place.current = { search, onChange }; });
  const { controller: quickController } = quick;
  const open = useCallback((option: QuickOption) => {
    const { search: at, onChange: change } = place.current;
    // The list stays mounted under the confirmation, so the keyboard would too.
    Keyboard.dismiss();
    quickController.open(at.date, option);
    if (quickController.getSnapshot().open) change({ ...at, confirming: true, planning: at.date > nutritionToday() });
  }, [quickController]);
  const back = () => { onChange({ ...search, confirming: false, planning: false }); quick.controller.close(); quick.controller.prepare(); };
  const close = () => {
    if (search.confirming) { if (quick.controller.getSnapshot().phase === 'pending' || plans.controller.getSnapshot().phase === 'pending') return; quick.controller.close(); }
    onChange(null);
  };
  // Planned: the day shows it, with its «Deshacer».
  const { controller: planner } = plans;
  useEffect(() => planner.subscribeConfirmed(() => { quickController.close(); onChange(null); }), [onChange, planner, quickController]);
  // iOS cannot present a sheet while another one is leaving: the next one waits for this one's dismissal.
  const leave = (next: () => void) => onChange({ ...search, leaving: next });
  const { leaving } = search;
  const left = () => { if (leaving) { onChange(null); leaving(); } };
  // Only iOS reports the dismissal (same as MealSheet).
  useEffect(() => { if (leaving && Platform.OS !== 'ios') { onChange(null); leaving(); } }, [leaving, onChange]);
  const retrySaved = () => void quick.controller.loadOptions(), retryFoods = () => void foods.controller.load();

  // Each list says for itself that it failed, and whether what shows is its last reading. A failure is never «no results».
  const failures = savedFailed && foodsFailed && !saved && !catalog
    ? <BlockError message="No pudimos leer tus comidas ni tus alimentos." onRetry={() => { retrySaved(); retryFoods(); }} testID="add-search-failed" />
    : <>
      {savedFailed ? <BlockError message={saved ? 'No pudimos actualizar tus comidas guardadas. Mostramos la última lectura.' : 'No pudimos leer tus comidas guardadas.'} onRetry={retrySaved} testID="add-search-saved-failed" /> : null}
      {recentsFailed && !savedFailed ? <BlockError message="No pudimos leer tus comidas recientes." onRetry={retrySaved} testID="add-search-recents-failed" /> : null}
      {foodsFailed ? <BlockError message={catalog ? 'No pudimos actualizar tus alimentos. Mostramos la última lectura.' : 'No pudimos leer tus alimentos.'} onRetry={retryFoods} testID="add-search-foods-failed" /> : null}
    </>;
  const controls = <View style={styles.controls}>
    <MealSearch label="Buscar comida o alimento" value={query} onChange={value => { setQuery(value.slice(0, 120)); toTop(); }} />
    <SegmentedControl accessibilityLabel="Qué mostrar" value={filter} options={FILTERS} onChange={value => { setFilter(value); toTop(); }} />
  </View>;
  const elsewhere = filter !== 'all' && (text ? searchToAdd(sources, pinnedIds, text).length : sources.library.length + sources.recents.length) > 0;
  const nothing = waiting || (text ? found.length : browse.count + browse.recents.length) ? null : <View style={styles.empty} testID="add-search-empty">
    {failed ? null : <AppText muted accessibilityLiveRegion="polite">{text ? `No encontramos «${text}»${filter === 'all' ? '' : ` en ${LIBRARY[filter].title.toLocaleLowerCase('es-AR')}`}.` : LIBRARY[filter].none}</AppText>}
    {elsewhere ? <LinkRow label={text ? 'Buscar en todo' : 'Ver todo'} onPress={() => { setFilter('all'); toTop(); }} testID="add-search-all" /> : null}
    {ahead ? null : <LinkRow label="Cargar a mano" value={text || undefined} accessibilityLabel={`Cargar a mano ${text}`.trim()} onPress={() => leave(() => onManual(text))} testID="add-search-manual" />}
  </View>;
  const body = <MealSheet embedded title={ahead ? 'Prever' : 'Agregar'} onClose={close} testID="add-search"
    right={<MealDateControl date={search.date} range={ahead ? planRange() : undefined} disabled={false} onChange={date => onChange({ ...search, date })} />}
    overlay={search.confirming ? <QuickEditor embedded controller={quick.controller} state={quick.state} onBack={back} plan={{ on: !!search.planning, onChange: planning => onChange({ ...search, planning }), ...plans }} /> : null}
    list={<>
      {/* Always at hand above a long list; with large text it would take half the screen, so it scrolls away with the rows. */}
      {large ? null : <View style={styles.fixed}>{controls}</View>}
      <View style={styles.flex}>
        <SectionList<Item, Section> {...listProps} sections={sections} keyExtractor={item => item.row} testID="add-search-list"
          renderItem={({ item }) => <ResultRow item={item} inset={inset} typed={filter === 'all'} onOpen={open} />}
          renderSectionHeader={({ section }) => section.title === null ? null
            : section.key === 'library' ? <View style={[styles.library, { paddingRight: inset }]}>
              <View style={styles.titleRow}><AppText accessibilityRole="header" variant="headline" style={styles.heading}>{section.title}</AppText><AppText muted numeric variant="subheadline">{browse.count}</AppText></View>
              {indexed && large ? <AlphabetPicker present={present} onJump={jump} empty="sin resultados" testID="add" /> : null}
            </View>
            : section.key === 'pinned' || section.key === 'recents' ? <AppText accessibilityRole="header" variant="headline" style={styles.group} testID={`add-search-${section.key}`}>{section.title}</AppText>
            : <AppText accessibilityRole="header" muted variant="footnote" style={styles.letter}>{section.title}</AppText>}
          renderSectionFooter={({ section }) => section.key === 'recents' && browse.recents.length > RECENTS_SHOWN
            ? <LinkRow kind="disclosure" expanded={allRecents} label={allRecents ? 'Ver menos' : 'Ver más recientes'} onPress={() => setAllRecents(!allRecents)} testID="add-search-more-recents" /> : null}
          ListHeaderComponent={large || failed ? <View style={styles.header}>{large ? controls : null}{failures}</View> : null}
          ListFooterComponent={<>{waiting ? <Skeleton label={text ? 'Buscando' : 'Cargando tus comidas'} testID="add-search-loading"><SkeletonRows count={3} /></Skeleton> : null}{nothing}</>}
          showsVerticalScrollIndicator={false} stickySectionHeadersEnabled={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          initialNumToRender={24} maxToRenderPerBatch={12} windowSize={9}
          contentContainerStyle={{ paddingHorizontal: brandTokens.layout.screenPadding, paddingBottom: Math.max(bottomInset, 12) + brandTokens.layout.screenPadding }} />
        {side ? <AlphabetIndex present={present} onJump={jump} empty="sin resultados" testID="add" /> : null}
      </View>
    </>} />;

  const held = search.confirming && (plans.state.phase === 'pending' || quick.state.phase === 'pending' || !!quick.state.intent || quick.controller.dirty());
  return <Modal visible={!search.leaving} animationType={reduced ? 'fade' : 'slide'} presentationStyle="pageSheet" testID="add-search-modal"
    onRequestClose={close} onDismiss={left} allowSwipeDismissal={!held}>
    {body}
  </Modal>;
}
const styles = StyleSheet.create({
  flex: { flex: 1 }, controls: { gap: brandTokens.space.sm }, fixed: { paddingHorizontal: brandTokens.layout.screenPadding, paddingBottom: brandTokens.space.xs }, header: { gap: brandTokens.space.sm, paddingBottom: brandTokens.space.xs },
  empty: { paddingTop: brandTokens.space.sm }, result: { borderBottomWidth: StyleSheet.hairlineWidth },
  group: { paddingTop: brandTokens.space.md }, library: { paddingTop: brandTokens.space.md }, titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: brandTokens.space.xs, minHeight: brandTokens.layout.minTouch }, heading: { flexGrow: 1, flexShrink: 1, minWidth: '50%' },
  letter: { paddingTop: brandTokens.space.sm, paddingBottom: brandTokens.space.xxs },
});
