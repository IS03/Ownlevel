import { useEffect, useMemo, useState } from 'react';
import { Modal, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText, BlockError, Button, Heading, LinkRow, PressFeedback, Skeleton, SkeletonRows, brandTokens, radius, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { useBlocksExternalEntry } from '@/integrations/open-surfaces';
import type { QuickOption } from '@/api/nutrition-quick';
import type { FoodController, FoodState } from './food-controller';
import type { QuickController, QuickState } from './quick-controller';
import { ADD_SEARCH_PAGE, savedResult, searchToAdd, type AddResult } from './add-search-model';
import { MealDateControl } from './meal-date-control';
import { MealSearch, MealSheet, mealShown as shown, mealSheetStyles as shared } from './meal-sheet';
import { QuickEditor } from './quick-editor';
import { nutritionToday } from './day-format';
import type { PlanController, PlanState } from './plan-controller';
import { planRange } from './plan-model';
import type { NutritionAddMenuProps } from './add-menu.types';

/** `confirming`: a result is open in its own confirmation. `leaving`: what opens once the sheet is gone (never sheet over sheet). */
/** `planning`: the confirmation is on «Prever»; opened on a day ahead, nothing else fits. */
export type AddSearch = { planning?: boolean; date: string; confirming: boolean; leaving: (() => void) | null };

function ResultRow({ result, onOpen }: { result: AddResult; onOpen: (option: QuickOption) => void }) {
  const { colors } = useOwnlevelTheme(), stacked = useWindowDimensions().fontScale > 1.3;
  const { option, kind, usable } = result, type = kind === 'saved' ? 'Comida' : 'Alimento';
  const portion = kind === 'food' ? `${shown(option.items[0]?.quantity, 3)} ${option.items[0]?.unit ?? ''} · ` : '';
  return <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" disabled={!usable} accessibilityState={{ disabled: !usable }} testID={`add-result-${result.key}`}
    accessibilityLabel={`${option.name}, ${type}, ${usable ? `${shown(option.calories)} kilocalorías` : 'sin calorías'}`} onPress={() => onOpen(option)}
    style={[shared.row, styles.result, { borderColor: colors.border }, stacked && styles.stacked]}>
    <View style={stacked ? styles.stackedText : shared.text}>
      <AppText variant="body">{option.name}</AppText>
      <AppText muted numeric variant="footnote">{usable ? `${portion}P ${shown(option.proteinG)} · C ${shown(option.carbsG)} · G ${shown(option.fatG)}` : 'Completá calorías para poder agregarlo.'}</AppText>
    </View>
    <View style={stacked ? styles.stackedText : styles.value}>
      <AppText muted numeric variant="subheadline">{shown(option.calories)} kcal</AppText>
      <AppText muted variant="caption">{type}</AppText>
    </View>
  </PressFeedback>;
}

/**
 * Nutrición 2.0, block 2 (#949) · What «Agregar comida» opens: one search over the saved meals and the foods, both read as
 * today and searched on the device. Empty, it is a shortcut to the pinned meals and the four methods. A result opens the
 * confirmation its type already has, inside this same native sheet, so going back keeps the text. Nothing is registered here.
 */
export function AddSearchSheet({ search, onChange, quick, foods, pinnedIds, methods, onManual, plans }: {
  plans: { controller: PlanController; state: PlanState };
  search: AddSearch; onChange: (next: AddSearch | null) => void;
  quick: { controller: QuickController; state: QuickState }; foods: { controller: FoodController; state: FoodState };
  pinnedIds: readonly string[]; methods: Required<NutritionAddMenuProps>;
  /** «Cargar a mano» with what was being searched as its title. */
  onManual: (title: string) => void;
}) {
  useBlocksExternalEntry(!search.leaving);
  const reduced = useReduceMotion();
  const [query, setQuery] = useState(''), [limit, setLimit] = useState(ADD_SEARCH_PAGE);
  const { options, optionsError } = quick.state, catalog = foods.state.catalog;
  const saved = options?.saved.status === 'ok' ? options.saved.items : null;
  const savedFailed = !quick.state.optionsLoading && (optionsError || options?.saved.status === 'unavailable'), foodsFailed = !foods.state.listLoading && foods.state.listError;
  const waiting = (!saved && !savedFailed) || (!catalog && !foodsFailed);
  const { results, more } = useMemo(() => searchToAdd({ saved, foods: catalog, pinned: pinnedIds, query, limit }), [catalog, limit, pinnedIds, query, saved]);
  const pinned = useMemo(() => pinnedIds.flatMap(id => saved?.find(option => option.source.id === id) ?? []).map(savedResult), [pinnedIds, saved]);
  const text = query.trim(), ahead = search.date > nutritionToday();

  const open = (option: QuickOption) => {
    quick.controller.open(search.date, option);
    if (quick.controller.getSnapshot().open) onChange({ ...search, confirming: true, planning: ahead });
  };
  const back = () => { onChange({ ...search, confirming: false, planning: false }); quick.controller.close(); quick.controller.prepare(); };
  const close = () => {
    if (search.confirming) { if (quick.controller.getSnapshot().phase === 'pending' || plans.controller.getSnapshot().phase === 'pending') return; quick.controller.close(); }
    onChange(null);
  };
  // Planned: the day shows it, with its «Deshacer».
  const { controller: planner } = plans, { controller: quickController } = quick;
  useEffect(() => planner.subscribeConfirmed(() => { quickController.close(); onChange(null); }), [onChange, planner, quickController]);
  // iOS cannot present a sheet while another one is leaving: the next one waits for this one's dismissal.
  const leave = (next: () => void) => onChange({ ...search, leaving: next });
  const { leaving } = search;
  const left = () => { if (leaving) { onChange(null); leaving(); } };
  // Only iOS reports the dismissal (same as MealSheet).
  useEffect(() => { if (leaving && Platform.OS !== 'ios') { onChange(null); leaving(); } }, [leaving, onChange]);
  const retrySaved = () => void quick.controller.loadOptions(), retryFoods = () => void foods.controller.load();

  // Each list says for itself that it failed, and whether what shows is its last reading. A failure is never «no results».
  // Empty, only the pinned meals are at stake, so the foods say nothing yet.
  const failures = text && savedFailed && foodsFailed && !saved && !catalog
    ? <BlockError message="No pudimos leer tus comidas ni tus alimentos." onRetry={() => { retrySaved(); retryFoods(); }} testID="add-search-failed" />
    : <>
      {savedFailed ? <BlockError message={saved ? 'No pudimos actualizar tus comidas guardadas. Mostramos la última lectura.' : 'No pudimos leer tus comidas guardadas.'} onRetry={retrySaved} testID="add-search-saved-failed" /> : null}
      {foodsFailed && text ? <BlockError message={catalog ? 'No pudimos actualizar tus alimentos. Mostramos la última lectura.' : 'No pudimos leer tus alimentos.'} onRetry={retryFoods} testID="add-search-foods-failed" /> : null}
    </>;
  const body = <MealSheet embedded title={ahead ? 'Prever' : 'Agregar'} onClose={close} testID="add-search"
    right={<MealDateControl date={search.date} range={ahead ? planRange() : undefined} disabled={false} onChange={date => onChange({ ...search, date })} />}>
    <MealSearch label="Buscar comida o alimento" value={query} onChange={value => { setQuery(value.slice(0, 120)); setLimit(ADD_SEARCH_PAGE); }} />
    {failures}
    {text ? <>
      {results.length ? <View testID="add-search-results">{results.map(result => <ResultRow key={result.key} result={result} onOpen={open} />)}</View> : null}
      {waiting ? <Skeleton label="Buscando" testID="add-search-loading"><SkeletonRows count={3} /></Skeleton> : null}
      {more ? <Button label="Ver más" variant="quiet" onPress={() => setLimit(value => value + ADD_SEARCH_PAGE)} /> : null}
      {!results.length && !waiting ? <View testID="add-search-empty">
        {savedFailed || foodsFailed ? null : <AppText muted accessibilityLiveRegion="polite">{`No encontramos «${text}».`}</AppText>}
        {ahead ? null : <LinkRow label="Cargar a mano" value={text} accessibilityLabel={`Cargar a mano ${text}`} onPress={() => leave(() => onManual(text))} testID="add-search-manual" />}
      </View> : null}
    </> : <>
      {pinned.length ? <View testID="add-search-pinned"><Heading level={2}>Fijadas</Heading>{pinned.map(result => <ResultRow key={result.key} result={result} onOpen={open} />)}</View> : null}
      {/* The four methods register a meal: on a day ahead only a saved meal or a food can be planned. */}
      {ahead ? <AppText muted>Buscá una comida guardada o un alimento.</AppText> : <View testID="add-search-methods">
        <LinkRow label="A mano" onPress={() => leave(methods.onManual)} />
        <LinkRow label="Rápido" onPress={() => leave(methods.onQuick)} />
        <LinkRow label="Alimento por cantidad" onPress={() => leave(methods.onFood)} />
        <LinkRow label="Plato" onPress={() => leave(methods.onPlate)} />
      </View>}
    </>}
  </MealSheet>;

  const held = search.confirming && (plans.state.phase === 'pending' || quick.state.phase === 'pending' || !!quick.state.intent || quick.controller.dirty());
  return <Modal visible={!search.leaving} animationType={reduced ? 'fade' : 'slide'} presentationStyle="pageSheet" testID="add-search-modal"
    onRequestClose={close} onDismiss={left} allowSwipeDismissal={!held}>
    {search.confirming ? <QuickEditor embedded controller={quick.controller} state={quick.state} onBack={back} plan={{ on: !!search.planning, onChange: planning => onChange({ ...search, planning }), ...plans }} /> : body}
  </Modal>;
}
const styles = StyleSheet.create({
  result: { borderBottomWidth: StyleSheet.hairlineWidth }, value: { alignItems: 'flex-end', gap: 2 },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: brandTokens.space.xs }, stackedText: { alignSelf: 'stretch', gap: 2 },
});
