import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutDown, LinearTransition } from 'react-native-reanimated';
import { AppTextInput, AppIcon, AppText, Button, GlassSurface, LinkRow, PressFeedback, SegmentedControl, Skeleton, SkeletonRows, brandTokens, useOwnlevelTheme, useReduceMotion, useFieldSurface, DoneTextInput } from '@/design-system';
import { haptics, triggerHaptic } from '@/platform/haptics';
import type { PlateController, PlateState } from './plate-controller';
import { itemEstimate, parsePlateQuantity, plateable, plateEstimate, plateStep, PLATE_MAX, sourceId, sourceName, sourceUnit, unitLabel,
  type PlateItem, type PlateSource } from './plate-model';
import { MealSearch, MealSheet, mealShown as shown, mealSheetStyles as shared } from './meal-sheet';
import { MealNutrients } from './quick-editor';
import { MealProjection } from './meal-projection';
import { MealTiming } from './meal-timing';
import { MealDateControl } from './meal-date-control';
import { SaveButton } from './save-button';
import { searchable } from './quick-model';
import { FoodListEmpty, FoodListTitle, FoodRowContent, macros, portion } from './food-row';
import { FoodEditor } from './food-editor';
import type { FoodController, FoodState } from './food-controller';

type Foods = { controller: FoodController; state: FoodState };

const count = (n: number) => `${n} ${n === 1 ? 'ingrediente' : 'ingredientes'}`;
const TABS = [{ value: 'foods' as const, label: 'Alimentos' }, { value: 'saved' as const, label: 'Comidas guardadas' }];

/**
 * How much of one item is in the plate, as a soft champagne pill: − / + by its step (grams by 10, the rest by one); at the
 * first step the − becomes a bin and takes it out. In the review the amount can also be typed.
 */
function Amount({ item, locked, controller, editable = false }: { item: PlateItem; locked: boolean; controller: PlateController; editable?: boolean }) {
  const { colors } = useOwnlevelTheme();
  const id = sourceId(item.source), name = sourceName(item.source), unit = sourceUnit(item.source);
  const quantity = parsePlateQuantity(item.quantity), leaves = !(quantity > plateStep(unit));
  const step = (delta: number) => { triggerHaptic('stepperChange'); controller.step(id, delta); };
  return <View style={[styles.amount, { backgroundColor: colors.brandSubtle }]} testID={`plate-amount-${id}`}>
    <PressFeedback variant="control" radius={brandTokens.radius.full} accessibilityRole="button" accessibilityLabel={leaves ? `Sacar ${name} del plato` : `Restar ${name}`} disabled={locked} onPress={() => step(-1)} style={styles.step}>
      <AppIcon name={leaves ? 'trash' : 'minus'} size={17} color={colors.primary} />
    </PressFeedback>
    <View style={styles.amountText}>
      {editable ? <DoneTextInput accessibilityLabel={`Cantidad de ${name}`} editable={!locked} keyboardType="decimal-pad" selectTextOnFocus value={item.quantity}
        onChangeText={value => controller.change(id, value)} style={[styles.quantity, { color: colors.text }]} testID={`plate-quantity-${id}`} />
        : <AppText numeric variant="subheadline" style={{ fontWeight: '600' }}>{item.quantity}</AppText>}
      <AppText muted numeric variant="caption">{unitLabel(unit, quantity)}</AppText>
    </View>
    <PressFeedback variant="control" radius={brandTokens.radius.full} accessibilityRole="button" accessibilityLabel={`Sumar ${name}`} disabled={locked} onPress={() => step(1)} style={styles.step}>
      <AppIcon name="plus" size={17} color={colors.primary} />
    </PressFeedback>
  </View>;
}

/** One food or saved meal in the picker: «+» puts it in the plate; once there, its amount takes the place of the «+». */
function PickRow({ source, item, locked, onAdd, controller }: { source: PlateSource; item: PlateItem | undefined; locked: boolean; onAdd: (s: PlateSource) => void; controller: PlateController }) {
  const { colors } = useOwnlevelTheme(), stacked = useWindowDimensions().fontScale > 1.3;
  const usable = plateable(source), id = sourceId(source), name = sourceName(source);
  const food = source.kind === 'food' ? source.food : null, values = source.kind === 'food' ? source.food : source.meal;
  // In the plate, its amount needs the room: the calories go next to the quantity they are for.
  const detail = !usable ? 'Sin calorías cargadas' : item ? `${shown(values.calories)} kcal` : macros(values);
  return <View style={[shared.row, styles.pickRow, { borderColor: colors.border }, item && [styles.picked, { backgroundColor: colors.surface }, stacked && styles.pickedStacked]]} testID={`plate-pick-${id}`}>
    <FoodRowContent name={name} quantity={!usable ? null : food ? portion(food.servingQuantity, food.servingUnit) : '1 porción'} detail={detail} calories={item ? undefined : values.calories} />
    {item ? <Animated.View entering={FadeIn.duration(200)}><Amount item={item} locked={locked} controller={controller} /></Animated.View>
      : <PressFeedback variant="control" radius={brandTokens.radius.full} accessibilityRole="button" accessibilityLabel={`Agregar ${name} al plato`} accessibilityState={{ disabled: locked || !usable }}
        disabled={locked || !usable} onPress={() => onAdd(source)} style={styles.step} testID={`plate-add-${id}`}>
        <View style={[styles.disc, { borderColor: colors.border }, !usable && styles.faded]}><AppIcon name="plus" size={17} color={colors.primary} /></View>
      </PressFeedback>}
  </View>;
}

/** The plate under construction, floating over the lists: how many things and how much; a tap opens it to review. */
function PlateBar({ state, onOpen }: { state: PlateState; onOpen: () => void }) {
  const { colors } = useOwnlevelTheme(), reduced = useReduceMotion();
  const draft = state.draft!, estimate = plateEstimate(draft);
  return <Animated.View entering={reduced ? FadeIn.duration(200) : FadeInDown.duration(280)} exiting={reduced ? FadeOut.duration(200) : FadeOutDown.duration(200)} style={styles.barWrap}>
    <GlassSurface style={styles.bar} interactive>
      <PressFeedback variant="row" radius={brandTokens.radius.tabBar} accessibilityRole="button" accessibilityLabel={`Ver el plato: ${count(draft.items.length)}${estimate?.calories != null ? `, ${shown(estimate.calories)} kcal` : ''}`} onPress={onOpen} style={styles.barPress} testID="plate-bar">
        <View style={shared.text}>
          <AppText variant="headline">Ver plato</AppText>
          <AppText muted numeric variant="footnote">{count(draft.items.length)}</AppText>
        </View>
        <AppText numeric variant="headline">{estimate?.calories != null ? `${shown(estimate.calories)} kcal` : '—'}</AppText>
        <AppIcon name="chevronRight" size={17} color={colors.textMuted} />
      </PressFeedback>
    </GlassSurface>
  </Animated.View>;
}

function PlateReviewActions({ label, saving, locked, blocked, onRegister, onEmpty }: {
  label: string; saving: boolean; locked: boolean; blocked: boolean; onRegister: () => void; onEmpty?: () => void;
}) {
  const { colors } = useOwnlevelTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3;
  return <GlassSurface interactive style={[styles.bar, styles.reviewActions, stacked && styles.reviewActionsStacked]} testID="plate-review-actions">
    <View style={stacked ? styles.reviewMainStacked : styles.fill}>
      <SaveButton capsule numeric label={label} state={saving ? 'saving' : 'idle'} disabled={blocked} testID="plate-register" onPress={onRegister} />
    </View>
    {onEmpty ? <GlassSurface interactive style={styles.emptyCircle}>
      <PressFeedback variant="control" radius={brandTokens.radius.full} accessibilityRole="button" accessibilityLabel="Vaciar plato" accessibilityState={{ disabled: locked }}
        disabled={locked} onPress={onEmpty} style={[styles.emptyButton, locked && styles.faded]}>
        <AppIcon name="trash" color={colors.textMuted} size={20} />
      </PressFeedback>
    </GlassSurface> : null}
  </GlassSurface>;
}

/**
 * «Plato»: a meal built from the person's own foods (by quantity) and saved meals (by portions) — a merienda of bread,
 * cream cheese and a yogurt they already saved — registered as ONE meal with its total. The lists come first (search,
 * «+», then − / + in place); the plate floats at the bottom until it is opened to review the amounts, the name, the
 * moment and «Guardar en mis comidas». Closing keeps the plate for next time.
 */
export function PlateEditor({ controller, state, externalLocked = false, food }: { controller: PlateController; state: PlateState; externalLocked?: boolean; food?: Foods }) {
  const [retained, setRetained] = useState<PlateState | null>(null);
  if (state.open && retained !== state) setRetained(state);
  const shown = state.open ? state : retained;
  if (!shown) return null;
  return <PlateEditorContent controller={controller} state={state.open ? state : { ...shown, open: false }} externalLocked={externalLocked} food={food}
    visible={state.open} onClosed={() => {
      if (state.open) return;
      setRetained(null);
    }} />;
}

function PlateEditorContent({ controller, state, externalLocked, food, visible, onClosed }: { controller: PlateController; state: PlateState; externalLocked: boolean; food: Foods | undefined; visible: boolean; onClosed: () => void }) {
  const { colors } = useOwnlevelTheme();
  const fieldSurface = useFieldSurface();
  const draft = state.draft;
  const locked = externalLocked || !!state.intent || state.phase !== 'idle';
  const running = state.phase === 'pending' || state.phase === 'loading';
  const saving = state.phase === 'pending' || (state.phase === 'confirmed' && !state.message);
  const review = state.view === 'review' && !!draft?.items.length;
  const estimate = draft ? plateEstimate(draft) : null;
  // The total is confirmed by the server a moment after each change; stale work is cancelled in the controller.
  useEffect(() => {
    if (!state.open || !review || locked || state.preview || state.previewLoading || state.message) return;
    const timer = setTimeout(() => void controller.requestPreview(), 300);
    return () => clearTimeout(timer);
  }, [controller, review, locked, state.open, state.preview, state.previewLoading, state.message, draft]);
  // N6: a food created from here goes into the plate. The plate under the form is never touched by creating it.
  const foodController = food?.controller;
  const creating = !!food?.state.inside && food.state.open;
  useEffect(() => foodController?.subscribeInside(created => {
    if (controller.addCreated(created)) return;
    Alert.alert('Alimento guardado', plateable({ kind: 'food', food: created })
      ? `«${created.name}» quedó en tus alimentos. El plato ya tiene ${PLATE_MAX} ingredientes.`
      : `«${created.name}» quedó en tus alimentos. Sin calorías cargadas no se puede sumar al plato.`);
  }), [foodController, controller]);
  useEffect(() => { if (!state.open && creating) foodController?.close(); }, [state.open, creating, foodController]);
  const query = searchable(state.search.trim());
  const sources = useMemo<PlateSource[]>(() => state.tab === 'foods'
    ? (state.foods ?? []).map(food => ({ kind: 'food' as const, food }))
    : (state.saved ?? []).map(meal => ({ kind: 'saved' as const, meal })), [state.tab, state.foods, state.saved]);
  const shownSources = useMemo(() => sources.filter(s => !query || searchable(sourceName(s)).includes(query)), [sources, query]);
  const inPlate = useMemo(() => new Map((draft?.items ?? []).map(item => [sourceId(item.source), item])), [draft]);
  if (!state.date || !draft) return null;
  const add = (source: PlateSource) => {
    if (draft.items.length >= PLATE_MAX) { Alert.alert('Plato completo', `Un plato admite hasta ${PLATE_MAX} ingredientes.`); return; }
    haptics.selection(); controller.add(source);
  };
  const empty = () => Alert.alert('¿Vaciar el plato?', 'Se saca todo. No se registró nada.', [
    { text: 'Cancelar', style: 'cancel' }, { text: 'Vaciar', style: 'destructive', onPress: () => controller.clear() }]);
  const foodsTab = state.tab === 'foods';
  const loading = foodsTab ? state.foodsLoading && !state.foods : state.savedLoading && !state.saved;
  const failed = foodsTab ? state.foodsError : state.savedError, have = foodsTab ? state.foods : state.saved;

  const create = food && !locked ? (name: string) => food.controller.createInside(name) : undefined;

  const status = <>
    {state.message ? <AppText accessibilityRole="alert" selectable>{state.message}</AppText> : null}
    {state.phase === 'idle' && review && !state.preview && !state.previewLoading && state.message ? <Button label="Calcular el total de nuevo" onPress={() => void controller.requestPreview()} variant="quiet" /> : null}
    {['uncertain', 'confirmed', 'blocked'].includes(state.phase) && !saving ? <Button label={state.intent?.receipt ? 'Actualizar el día' : 'Comprobar el plato enviado'} onPress={() => void controller.recover()} /> : null}
  </>;

  const picker = <View style={styles.fill}>
    <FlatList data={shownSources} keyExtractor={s => `${s.kind}:${sourceId(s)}`} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" testID="plate-picker"
      initialNumToRender={20} windowSize={9}
      contentContainerStyle={[styles.list, draft.items.length ? styles.listUnderBar : null]}
      ListHeaderComponent={<View style={styles.pickHeader}>
        {/* Sand on sand: the native segmented control would draw its selection in white. */}
        <SegmentedControl accessibilityLabel="Qué sumar al plato" value={state.tab} options={TABS} onChange={tab => controller.showTab(tab)} />
        <MealSearch label={foodsTab ? 'Buscar en tus alimentos' : 'Buscar en tus comidas'} value={state.search} onChange={value => controller.query(value)} />
        {/* Its name starts as what was searched only when nothing matched: an existing one is already in the list. */}
        <FoodListTitle title={foodsTab ? 'Tus alimentos' : 'Tus comidas'} count={have ? shownSources.length : undefined}
          onNew={foodsTab && food ? create && (() => create(shownSources.length ? '' : state.search)) : null} />
        {status}
        {loading ? <Skeleton label={foodsTab ? 'Cargando tus alimentos' : 'Cargando tus comidas'} testID="plate-picker-loading"><SkeletonRows count={5} /></Skeleton> : null}
        {failed ? <View style={styles.inline}><AppText accessibilityRole="alert" style={styles.fill}>{have ? 'No pudimos actualizar esta lista. Mostramos la última.' : 'No pudimos cargar esta lista.'}</AppText>
          <Button label="Reintentar" variant="quiet" onPress={() => void (foodsTab ? controller.loadFoods() : controller.loadSaved())} /></View> : null}
      </View>}
      ListEmptyComponent={have ? <FoodListEmpty text={state.search.trim()} none={foodsTab ? 'Todavía no tenés alimentos.' : 'Todavía no tenés comidas guardadas.'} onCreate={foodsTab ? create : undefined} /> : null}
      renderItem={({ item: source }) => <PickRow source={source} item={inPlate.get(sourceId(source))} locked={locked} onAdd={add} controller={controller} />} />
    {draft.items.length && !review ? <PlateBar state={state} onOpen={() => { haptics.selection(); controller.showReview(); }} /> : null}
  </View>;

  const confirmed = state.preview?.snapshot;
  const kcalOf = (item: PlateItem) => state.preview?.items.find(row => row.id === sourceId(item.source))?.calories ?? itemEstimate(item)?.calories;
  // A swipe down on the food form leaves the form (its draft is kept), never the plate.
  const leaveFood = () => {
    const now = food?.controller.getSnapshot();
    if (!now || now.phase === 'pending' || now.phase === 'loading') return;
    if (now.intent) food!.controller.close(); else food!.controller.shelve();
  };
  return <MealSheet overlay={creating ? <FoodEditor controller={food!.controller} state={food!.state} /> : null}
    list={picker} listHidden={review} compactReviewFooter visible={visible} onClosed={onClosed} title={draft.title.trim() && review ? draft.title.trim() : 'Plato'}
    subtitle={review ? count(draft.items.length) : draft.items.length ? undefined : 'Elegí qué va en el plato'}
    onClose={review && !state.intent ? () => controller.showPicker() : () => controller.close()} onDismiss={creating ? leaveFood : () => controller.close()} back={review && !state.intent}
    dismissable={!running && !creating} running={running} testID="plate-editor"
    reviewFooter={review ? <PlateReviewActions saving={saving} locked={locked} blocked={locked || !state.preview || state.previewLoading}
      label={`Registrar plato${confirmed ? ` · ${shown(confirmed.calories)} kcal` : estimate?.calories != null ? ` · ${shown(estimate.calories)} kcal` : ''}`}
      onRegister={() => void controller.save(true)} onEmpty={state.intent ? undefined : empty} /> : undefined}
    right={<MealDateControl date={state.date} disabled={locked} onChange={date => controller.changeDate(date)} />}>
    {review ? <>
      <AppTextInput accessibilityLabel="Nombre del plato" placeholder="Plato" placeholderTextColor={colors.textMuted} editable={!locked} value={draft.title} maxLength={140}
        onChangeText={value => controller.rename(value)} style={[shared.input, { ...fieldSurface, color: colors.text }]} testID="plate-title" />
      {state.errors.title ? <AppText accessibilityRole="alert" variant="footnote">{state.errors.title}</AppText> : null}
      {/* The same block stays put: the instant estimate first, then the server's confirmed total. */}
      {confirmed ? <View style={styles.totals} testID="plate-total"><MealNutrients value={confirmed} /><MealProjection date={state.date} nutrients={confirmed} /></View>
        : estimate ? <View style={styles.totals} testID="plate-estimate"><MealNutrients value={estimate} pending /><MealProjection date={state.date} nutrients={estimate} pending /></View>
        : state.previewLoading ? <ActivityIndicator color={colors.textMuted} /> : null}
      <View>
        {draft.items.map(item => <Animated.View key={sourceId(item.source)} layout={LinearTransition.duration(200)} entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)}
          style={[styles.item, { borderColor: colors.border }]} testID={`plate-item-${sourceId(item.source)}`}>
          <View style={shared.text}>
            <AppText variant="body">{sourceName(item.source)}</AppText>
            <AppText muted numeric variant="footnote">{`${shown(kcalOf(item))} kcal${item.source.kind === 'saved' ? ' · comida guardada' : ''}`}</AppText>
            {state.errors[sourceId(item.source)] ? <AppText accessibilityRole="alert" variant="footnote">{state.errors[sourceId(item.source)]}</AppText> : null}
          </View>
          <Amount item={item} locked={locked} controller={controller} editable />
        </Animated.View>)}
        <LinkRow label="Sumar algo más" onPress={() => controller.showPicker()} disabled={locked || draft.items.length >= PLATE_MAX} testID="plate-add-more" />
      </View>
      <View style={shared.row}>
        <View style={shared.text}><AppText>Guardar en mis comidas</AppText><AppText muted variant="caption">Queda en Rápido para repetirlo con un toque</AppText></View>
        <Switch accessibilityLabel="Guardar en mis comidas" disabled={locked} value={draft.saveToLibrary} onValueChange={value => controller.saveToLibrary(value)} trackColor={{ true: colors.primary, false: colors.border }} testID="plate-save-library" />
      </View>
      <MealTiming date={state.date} value={draft} disabled={locked} onChange={(label, time, declared) => controller.timing(label, time, declared)} />
      {status}
    </> : null}
  </MealSheet>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: brandTokens.layout.screenPadding, paddingBottom: 24 },
  listUnderBar: { paddingBottom: 112 },
  pickHeader: { gap: 12, paddingBottom: 4 },
  pickRow: { borderBottomWidth: StyleSheet.hairlineWidth },
  // A soft surface, a little past the text column: what is already in the plate is found without reading.
  picked: { marginHorizontal: -brandTokens.space.xs, paddingHorizontal: brandTokens.space.xs, borderRadius: brandTokens.radius.inner, borderBottomWidth: 0 },
  pickedStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  disc: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.35 },
  amount: { flexDirection: 'row', alignItems: 'center', borderRadius: brandTokens.radius.button },
  amountText: { alignItems: 'center', minWidth: 48, maxWidth: 100 },
  quantity: { ...brandTokens.typeScale.subheadline, fontWeight: '600', textAlign: 'center', minWidth: 44, padding: 0, fontVariant: ['tabular-nums'] },
  barWrap: { position: 'absolute', left: brandTokens.layout.screenPadding, right: brandTokens.layout.screenPadding, bottom: 24 },
  bar: { borderRadius: brandTokens.radius.tabBar, overflow: 'hidden' },
  barPress: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 18 },
  reviewActions: { flexDirection: 'row', gap: brandTokens.space.xs, padding: brandTokens.space.xs, alignItems: 'center' },
  reviewActionsStacked: { flexDirection: 'column', alignItems: 'flex-end' },
  reviewMainStacked: { alignSelf: 'stretch' },
  emptyCircle: { borderRadius: brandTokens.radius.full, overflow: 'hidden' },
  emptyButton: { width: brandTokens.layout.buttonHeight, height: brandTokens.layout.buttonHeight, alignItems: 'center', justifyContent: 'center' },
  totals: { gap: 20 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
});
