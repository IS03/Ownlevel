import type { DayContextAction, DayContextField } from './day-details';
import { NutritionAddMenu } from './add-menu';
import { MEAL_ADD_CHOICES } from './meal-add-menu.types';
import { AddSearchSheet, type AddSearch } from './add-search-sheet';
import { useMealNotice } from './use-meal-notice';
import { TodayPill } from './nutrition-toast';
import { apart, mealDoneTicket, mealTicket, metricDoneTicket, metricTicket, oneEach, plainTicket, plateTicket, quickTicket, settled } from './save-tickets';
import { MealRecoveryPanel } from './meal-recovery-panel';
import {useNutritionConfiguration} from './config-provider';
import {useSavedController} from './use-saved-controller';
import {SavedEditor} from './saved-editor';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActionSheetIOS, AppState, Platform, RefreshControl, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { NutritionSupplements, NutritionSupplementsPill } from '@/supplements/nutrition-section';
import { useSupplementNutritionSync, useSupplementSurface } from '@/supplements/use-day';
import { selectedRouteDate } from '@/history/navigation';
import { ReturnToHistoryDay } from '@/history/return-to-day';
import { ReturnToNutritionChart } from '@/progress/nutrition-chart-navigation';
import { ReturnToInsights } from '@/insights/return-to-insights';
import { useIntegrationRequest } from '@/integrations/use-integration-request';
import { useDomainDate } from '@/history/use-domain-date';
import { useMobileApi } from '@/api';
import { useMobileAuth } from '@/auth';
import { AppText, BlockError, Button, ContentSwap, Heading, NoticeOutlet, ScrollScreen, Skeleton, SkeletonRows, SkeletonSection, SkeletonText, UnavailableState, brandTokens, spacing, usePullRefresh, useOwnlevelTheme, GlassGroup } from '@/design-system';
import { nutritionToday } from './day-format';
import { NutritionMonthSheet, prefetchCalendarMonth } from './day-calendar';
import { headerDate } from '@/home/home-day';
import { NutritionGlassButton } from './day-controls';
import { NutritionDayMenu } from './day-menu';
import { nutritionWeek } from './day-home-model';
import { NutritionWeek } from './day-week';
import { useDirection } from './use-direction';
import { NutritionDayContent, type MealActions, type MealRemoval } from './day-content';
import { prefetchNutritionWeek, useNutritionDayResource } from './day-resource';
import { compactBarEnabled } from '@/training/compact-bar';
import { useMealController } from './use-meal-controller';
import { useDayWriteController } from './use-day-write-controller';
import { DayWriteEditor } from './day-write-editor';
import { dayWriteInFlight, useMetricEntry } from './use-metric-entry';
import { MetricEntrySheet } from './metric-entry-sheet';
import {subscribeMetricDefinitionsChanged} from '@/metrics/presentation-resource';
import type { MobileNutritionDayResponse, NutritionDayMetric } from '@/api/nutrition-day';
import { MealEditor } from './meal-editor';
import { useQuickController } from './use-quick-controller';
import { visibleQuickPins } from './quick-pins-controller';
import { useQuickPinsController } from './use-quick-pins-controller';
import { useFoodController } from './use-food-controller';
import { FoodEditor } from './food-editor';
import { foodQuickOption } from '@/api/nutrition-food';
import { QuickEditor } from './quick-editor';
import { newNutritionEntryRequest, useNutritionHomeEntry, type AddEntry } from './home-entry';
import { usePlateController } from './use-plate-controller';
import { UnfinishedMealContext, useUnfinishedMeals } from './use-unfinished-meals';
import { PlateEditor } from './plate-editor';
import { useCopyController } from './use-copy-controller';
import { useCopyNotice, usePlanNotice, useRecipeNotice } from './use-copy-notice';
import { canMakeRecipe } from './recipe-model';
import { RecipeSheet } from './recipe-sheet';
import { useRecipeController } from './use-recipe-controller';
import { HistorySearchSheet } from './history-search-sheet';
import { usePlanController, usePlannedMeals } from './use-plan-controller';
import { eatable, plannable, planRange } from './plan-model';
import { PlannedSheet, type PlannedTarget } from './planned-sheet';
import type { PlannedActions } from './planned-row';
import { CopySheet } from './copy-sheet';
import { copyable, type CopyRequest } from './copy-model';

/** «27 de diciembre de 2025» → «27 dic 2025». VoiceOver keeps the long one. */
const shortDayTitle = (title: string) => title.replace(/ de (\p{L}{3})\p{L}*/u, ' $1').replace(' de ', ' ');

function NutritionDaySkeleton() {
  return <Skeleton testID="nutrition-day-skeleton" label="Cargando día nutricional">
    <View style={styles.header}>
      <SkeletonText variant="heroNumber" width="38%" />
      <SkeletonText variant="footnote" width="54%" />
    </View>
    <SkeletonSection titleWidth="30%"><SkeletonRows count={3} /></SkeletonSection>
  </Skeleton>;
}

function NutritionDayView({ revision, date, today, bottomClearance, onSelect, onServerToday, onAdd, addChoices, addControl, highlightedMeal, removal, onManageFoods, onManageSaved, onConfigure, mealActions, plannedActions, onCopy, onRecipe, onHistory, onActivity, onContext, onMetric }: {
  plannedActions?: PlannedActions;
  /** Bumped after a confirmed write: the day re-reads in place, so its numbers can move to the new values. */
  revision: number;
  date: string; today: string; onSelect: (date: string) => void; onServerToday: (date: string) => void;
  bottomClearance: number;
  onAdd?: () => void; mealActions?: MealActions; onCopy?: (request: CopyRequest) => void; onRecipe?: (request: CopyRequest) => void; onHistory?: () => void;
  onConfigure?: () => void; addChoices?: ReactNode; addControl?: ReactNode; highlightedMeal?: string; removal?: MealRemoval; onManageFoods?: () => void; onManageSaved?: () => void;
  onMetric?: (data: MobileNutritionDayResponse, metric: NutritionDayMetric) => void;
  onActivity?: (data: MobileNutritionDayResponse) => void; onContext?: DayContextAction;
}) {
  const router = useRouter();
  const { client } = useMobileApi();
  const { colors } = useOwnlevelTheme();
  const { state, refresh, reload } = useNutritionDayResource(client, date);
  // Its own reading: failing or missing, it never touches the day's meals or totals.
  const plan = usePlannedMeals(client, date), { refresh: refreshPlan, reload: reloadPlan } = plan;
  // The same controller as Inicio: one read of the day, one write queue. A write that touched a meal re-reads this day.
  const supplements = useSupplementSurface(date);
  const [supplementsOpen, setSupplementsOpen] = useState(false);
  useSupplementNutritionSync(useCallback(() => { void reload(); }, [reload]));
  const [refreshRevision, setRefreshRevision] = useState(0);
  // The screen stays mounted from one day to another, so its drawing can move; what belonged to the other day is let go here.
  const [viewed, setViewed] = useState(date), direction = useDirection(date);
  if (viewed !== date) { setViewed(date); setRefreshRevision(0); setSupplementsOpen(false); }
  const [selector, setSelector] = useState(false);
  const current = state.status === 'ready' ? state.current
    : state.status === 'unavailable' ? state.previous : undefined;
  // Another day not read yet: the last confirmed one keeps the frame of the screen, covered and announced as loading. Never after a
  // failure or a denial, and never as that day's reading: every action below still depends on `current`.
  const [held, setHeld] = useState<MobileNutritionDayResponse | null>(null);
  const keep = current?.data ?? (state.status === 'loading' ? held : null);
  if (keep !== held) setHeld(keep);
  const pending = !current && keep !== null;
  const serverToday = current?.data.today;
  useEffect(() => { if (serverToday) onServerToday(serverToday); }, [serverToday, onServerToday]);
  const selectedLabel = `${headerDate(date)}${date.slice(0, 4) !== today.slice(0, 4) ? ` de ${date.slice(0, 4)}` : ''}`;
  const dayTitle = selectedLabel.split(' ').slice(1).join(' ');
  // Only what is confirmed on screen now is copied, with its versions.
  const day = state.status === 'ready' && state.current.data.nutrition.status === 'ok' && state.current.data.nutrition.data.dayState === 'recorded' ? state.current.data.nutrition.data.meals : [];
  const runRefresh = useCallback(() => { setRefreshRevision(v => v + 1); return Promise.all([refresh(), refreshPlan()]).then(() => {}); }, [refresh, refreshPlan]);
  useEffect(() => { if (revision > 0) { void reload(); void reloadPlan(); } }, [reload, reloadPlan, revision]);
  // The calendar's month is read ahead, once this day has loaded (it never competes with it).
  const loaded = state.status === 'ready';
  const weekEnd = nutritionWeek(date, today)[6];
  useFocusEffect(useCallback(() => {
    if (client && loaded) return prefetchNutritionWeek(client, weekEnd, today);
  }, [client, loaded, today, weekEnd]));
  useFocusEffect(useCallback(() => {
    if (loaded) return prefetchCalendarMonth(client, date, today);
  }, [client, date, loaded, today]));
  const pull = usePullRefresh(runRefresh);
  const supplementCard = <NutritionSupplements key={date} surface={supplements} openFromPill={supplementsOpen} onClosePill={() => setSupplementsOpen(false)} onManage={() => router.push('/nutrition/supplements' as never)} />;
  // Like every other tab: the native Liquid Glass bar and its own scroll edge effect, no backing layer of ours (#348).
  return <ScrollScreen scrollEdge minimizesTabBar={compactBarEnabled()} testID="nutrition-day-screen"
    contentContainerStyle={bottomClearance ? { paddingBottom: brandTokens.layout.screenPadding + bottomClearance } : undefined} refreshControl={
    <RefreshControl colors={[colors.primary]} onRefresh={pull.onRefresh}
      progressBackgroundColor={colors.surface} refreshing={pull.refreshing}
      testID="nutrition-refresh" tintColor={colors.primary} />
  }>
    <View style={styles.header}>
      <ReturnToHistoryDay />
      <ReturnToNutritionChart />
      <ReturnToInsights />
      <View style={styles.topBar}>
        {/* One line each, whatever the day: the short month keeps the page from moving a line down between «Hoy» and another date. */}
        <ContentSwap direction={direction} id={date} style={styles.title}>
          <AppText muted variant="footnote">{selectedLabel}</AppText>
          <Heading accessibilityLabel={date === today ? 'Hoy' : dayTitle}>{date === today ? 'Hoy' : shortDayTitle(dayTitle)}</Heading>
        </ContentSwap>
        {/* Part of the header: they scroll away with the page, never float over the numbers. */}
        <GlassGroup style={styles.controls} testID="nutrition-day-controls">
          <NutritionSupplementsPill surface={supplements} onPress={() => setSupplementsOpen(true)} />
          <NutritionGlassButton icon="calendar" label="Elegir fecha" onPress={() => setSelector(true)} />
          <NutritionDayMenu onCopy={onCopy && copyable(day).length ? () => onCopy({ sourceDate: date, title: 'Copiar día', meals: day }) : undefined} onRecipe={onRecipe && canMakeRecipe(day) ? () => onRecipe({ sourceDate: date, title: 'Guardar como receta', meals: day }) : undefined} onHistory={onHistory} onSaved={onManageSaved} onFoods={onManageFoods} onPlan={onConfigure} onEnergy={() => router.push('/settings/energy')} onPhysical={() => router.push('/settings/physical')} onSupplements={() => router.push('/nutrition/supplements' as never)} />
        </GlassGroup>
      </View>
    </View>
    <NutritionWeek refreshRevision={refreshRevision + revision} date={date} today={today} data={current?.data} onSelect={onSelect} />
    {pending ? <><NutritionDayContent key="day" data={keep} pending addControl={addControl} addChoices={addChoices} onAdd={onAdd} />{supplementCard}</>
      : !current ? state.status === 'loading' ? <NutritionDaySkeleton />
      : <UnavailableState title="No pudimos cargar este día"
        description={state.status === 'auth_required' || state.status === 'unauthorized' ? 'No pudimos confirmar tu sesión.' : 'Revisá la conexión e intentá nuevamente.'}
        action={<Button label="Reintentar" onPress={runRefresh} />} />
      : <>
        {state.status !== 'ready' ? <BlockError message="No pudimos actualizar. Mostramos la última lectura de esta fecha." onRetry={runRefresh} testID="nutrition-day-stale" /> : null}
        {plan.failed ? <BlockError message={plan.meals ? 'No pudimos actualizar lo previsto. Mostramos la última lectura.' : 'No pudimos leer lo previsto de este día.'} onRetry={() => void refreshPlan()} testID="nutrition-plan-failed" /> : null}
        <NutritionDayContent key="day" data={current.data} direction={direction} planned={plan.meals} plannedActions={plan.fresh ? plannedActions : undefined} onAdd={onAdd} addChoices={addChoices} addControl={addControl} highlightedMeal={highlightedMeal} removal={removal} mealActions={state.status === 'ready' ? mealActions : undefined}
          onCopy={onCopy && state.status === 'ready' ? (meals, moment) => onCopy({ sourceDate: date, title: `Copiar ${moment.toLocaleLowerCase('es-AR')}`, meals }) : undefined}
          onMetric={state.status === 'ready' ? onMetric : undefined} onActivity={state.status === 'ready' ? onActivity : undefined} onContext={state.status === 'ready' ? onContext : undefined} />
        {supplementCard}
      </>}
    {!current && !pending ? <>{addControl ?? <NutritionGlassButton icon="plus" label="Agregar comida" wide onPress={onAdd} />}{addChoices}</> : null}
    {selector ? <NutritionMonthSheet date={date} today={today} range={{ to: planRange(today).to }} onClose={() => setSelector(false)} onSelect={onSelect} /> : null}
  </ScrollScreen>;
}

export function NutritionDayScreen() {
  const { session } = useMobileAuth();
  return <NutritionUserDayScreen key={session?.user.id ?? 'anonymous'} userId={session?.user.id ?? 'anonymous'} />;
}
function NutritionUserDayScreen({ userId }: { userId: string }) {
  const params = useLocalSearchParams();
  const router = useRouter();
  const routeDate = selectedRouteDate(params);
  const { client } = useMobileApi();
  const [revision, setRevision] = useState(0);
  useEffect(()=>{if(client)return subscribeMetricDefinitionsChanged(client,userId,()=>setRevision(n=>n+1));},[client,userId]);
  const invalidate = useCallback(() => setRevision(v => v + 1), []);
  // Shared with Settings (one controller/intent per user); its editor is hosted by the provider.
  const config = useNutritionConfiguration(invalidate);
  const meals = useMealController(client, userId, invalidate);
  const writes = useDayWriteController(client, userId, invalidate);
  const quick = useQuickController(client, userId, invalidate);
  // #479: pinned saved meals of this account, from the same quick-options answer (no request of their own).
  const pins = useQuickPinsController(client, userId, quick?.state ?? null);
  const foods = useFoodController(client, userId);
  const plate = usePlateController(client, userId, invalidate);
  const copies = useCopyController(client, userId, invalidate);
  const copyNotice = useCopyNotice(copies?.controller);
  const plans = usePlanController(client, userId, invalidate);
  const planNotice = usePlanNotice(plans?.controller);
  const [planned, setPlanned] = useState<PlannedTarget | null>(null);
  const [copying, setCopying] = useState<CopyRequest | null>(null);
  const recipes = useRecipeController(client, userId, invalidate);
  const [recipe, setRecipe] = useState<CopyRequest | null>(null);
  const recipeNotice = useRecipeNotice(recipes?.controller);
  const [searchingHistory, setSearchingHistory] = useState(false);
  const quickController=quick?.controller;
  const invalidateQuick=useCallback(()=>{if(quickController)void quickController.loadOptions();},[quickController]);
  const saved=useSavedController(client,userId,invalidateQuick);
  // A confirmed recipe is one more saved meal: Rápido reads the lists again.
  const recipeController = recipes?.controller;
  useEffect(() => recipeController?.subscribeConfirmed(() => invalidateQuick()), [recipeController, invalidateQuick]);

  const [today, setToday] = useState(() => nutritionToday());
  const [todayPillHeight, setTodayPillHeight] = useState<number>(brandTokens.layout.minTouch);
  // The value row the user tapped: the context editor opens focused on it. Choosing a row never writes.
  const [contextField, setContextField] = useState<DayContextField>('target');
  const [selected, setSelected] = useDomainDate(routeDate);
  // Today follows Cordoba midnight on focus/foreground; a chosen date stays fixed.
  const updateToday = useCallback(() => setToday(nutritionToday()), []);
  useFocusEffect(useCallback(() => { updateToday(); }, [updateToday]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') updateToday(); });
    return () => subscription.remove();
  }, [updateToday]);
  const date = selected ?? today;
  const metricEntry = useMetricEntry(writes?.controller, date);
  const mealNotice = useMealNotice(meals?.controller, quick?.controller, date, plate?.controller);
  const editable = meals?.state.phase === 'idle' && !meals.state.intent && writes?.state.phase === 'idle' && !writes.state.intent
    && quick?.state.phase === 'idle' && !quick.state.intent && foods?.state.phase === 'idle' && !foods.state.intent && saved?.state.phase==='idle' && !saved.state.intent && config?.state.phase==='idle' && !config.state.intent
    && plate?.state.phase === 'idle' && !plate.state.intent && copies?.state.phase === 'idle' && !copies.state.intent && plans?.state.phase === 'idle' && !plans.state.intent && recipes?.state.phase === 'idle' && !recipes.state.intent;
  // #1038: a write that goes on by itself holds only its own kind of record: one stored intent each. The rest of the day stays usable.
  // Meals and metrics never hold each other once their sheet is gone, not even to be reviewed: the capsule says what is left to do.
  // A meal nobody can confirm yet does hold the other ways to add one, so it is not entered twice.
  const free = [foods, saved, config, copies, plans, recipes].every(owner => owner?.state.phase === 'idle' && !owner.state.intent) && !!meals && !!writes && !!quick && !!plate;
  const away = (owner: { state: Parameters<typeof settled>[0] }) => settled(owner.state) || owner.state.background;
  const calm = free && away(writes) && [meals, quick, plate].every(owner => apart(owner.state));
  const ready = { meals: calm && settled(meals.state), writes: free && settled(writes.state) && [meals, quick, plate].every(away), quick: calm && settled(quick.state), plate: calm && settled(plate.state) };
  const showToday = useCallback(() => { updateToday(); setSelected(null); }, [setSelected, updateToday]);
  const unfinished = useUnfinishedMeals({ userId, plate, meals, today });
  const { resume: resumeUnfinished } = unfinished;
  const [search, setSearch] = useState<AddSearch | null>(null);
  // The confirmation ended (registered, or closed keeping its attempt): the sheet that held it goes with it.
  if (search?.confirming && !quick?.state.open) setSearch(null);
  const pinsState = pins?.state;
  const pinnedIds = useMemo(() => (pinsState ? visibleQuickPins(pinsState)?.ids : null) ?? [], [pinsState]);
  const openSearch = useCallback((day: string) => {
    if (!quick || !foods) return;
    quick.controller.prepare(); void foods.controller.load();
    setSearch({ date: day, confirming: false, leaving: null });
  }, [foods, quick]);
  const openAdd = useCallback((entry: AddEntry) => {
    if (entry === 'resume') resumeUnfinished();
    else if (entry === 'manual') meals?.controller.open(today);
    else if (entry === 'food') foods?.controller.open(today);
    else if (entry === 'plate') plate?.controller.open(today);
    else if (entry === 'search') openSearch(today);
    else if (Platform.OS === 'ios') ActionSheetIOS.showActionSheetWithOptions(
      { options: [...MEAL_ADD_CHOICES, 'Cancelar'], cancelButtonIndex: MEAL_ADD_CHOICES.length },
      index => {
        if (index === 0) openSearch(today);
        else if (index === 1) meals?.controller.open(today);
        else if (index === 2) quick?.controller.open(today);
        else if (index === 3) foods?.controller.open(today);
        else if (index === 4) plate?.controller.open(today);
      });
    else openSearch(today);
  }, [foods, meals, openSearch, plate, quick, resumeUnfinished, today]);
  useNutritionHomeEntry({ add: params.add, editable: !!editable, entryRequest: params.entry, onAdd: openAdd, onShowToday: showToday, quick, quickParam: params.quick, today });
  useIntegrationRequest(['nutrition.show', 'food.log', 'supplement.log'], (request, stillOn) => {
    if (!stillOn(date, today)) return 'done';
    if (request.action !== 'food.log') {
      const target = request.date === today ? null : request.date;
      if (date !== request.date) setSelected(target);
      // Suplementos opens its own sheet once that day is the one on screen (`NutritionSupplements`).
      return request.action === 'nutrition.show' ? 'done' : 'wait';
    }
    const owners = [meals, writes, quick, foods, saved, config, plate, copies, plans, recipes];
    if (owners.some(owner => !owner || owner.state.phase === 'loading')) return 'wait';
    // A pending attempt keeps the day as it is, with its recovery visible; an open form is never replaced.
    if (!editable || search || copying || recipe || searchingHistory || planned || meals?.state.editor || quick?.state.open || foods?.state.open || plate?.state.open || saved?.state.open) return 'done';
    // It waited past midnight: land on the day it was asked for and let the person add from there.
    if (request.date !== today) { setSelected(request.date); return 'done'; }
    showToday();
    if (request.params.saved) router.setParams({ quick: `saved:${request.params.saved}`, entry: newNutritionEntryRequest() });
    else openAdd('choose');
    return 'done';
  });
  // Status and recovery messages live in the scrolling content (under "Agregar comida"), never loose over the tab bar.
  const statusBanners = <>
    {meals?.state.message && !meals.state.editor && !meals.state.background ? <View style={styles.header}><AppText accessibilityRole="alert">{meals.state.message}</AppText>
      {meals.state.intent ? <Button label="Revisar intento guardado" onPress={() => meals.controller.showRecovery()} /> : null}
      {meals.state.phase === 'blocked' ? <Button label="Comprobar almacenamiento" onPress={() => void meals.controller.recover()} /> : null}</View> : null}
    {/* A delete from the day (headless) never shows the editor: its recovery lives here instead (#499). */}
    {meals ? <MealRecoveryPanel controller={meals.controller} state={meals.state} undoing={!!mealNotice.undoing} /> : null}
    {writes?.state.message && !writes.state.draft && !metricEntry.notice && !writes.state.background && !(metricEntry.feedbackHandled && writes.state.message === 'Cambios guardados.') ? <View style={styles.header}><AppText accessibilityRole="alert">{writes.state.message}</AppText>
      {writes.state.intent ? <Button label="Revisar intento de actividad/contexto" onPress={() => writes.controller.showRecovery()} /> : null}
      {writes.state.phase === 'blocked' ? <Button label="Comprobar almacenamiento del día" onPress={() => void writes.controller.recover()} /> : null}</View> : null}
    {quick?.state.message && quick.state.message !== 'Comida registrada.' && !quick.state.open && !quick.state.background ? <View style={styles.header}><AppText accessibilityRole="alert">{quick.state.message}</AppText>
      {quick.state.intent ? <Button label="Revisar intento rápido" onPress={() => quick.controller.showRecovery()} /> : null}
      {quick.state.phase === 'blocked' ? <Button label="Comprobar almacenamiento rápido" onPress={() => void quick.controller.recover()} /> : null}</View> : null}
    {foods?.state.message && !foods.state.open ? <View style={styles.header}><AppText accessibilityRole="alert">{foods.state.message}</AppText>
      {foods.state.intent ? <Button label="Revisar intento de catálogo" onPress={() => foods.controller.showRecovery()} /> : null}
      {foods.state.phase === 'blocked' ? <Button label="Comprobar almacenamiento de alimentos" onPress={() => void foods.controller.recover()} /> : null}</View> : null}
    {plate?.state.message && !plate.state.open && !plate.state.background ? <View style={styles.header}><AppText accessibilityRole="alert">{plate.state.message}</AppText>
      {plate.state.intent ? <Button label="Revisar el plato guardado" onPress={() => plate.controller.showRecovery()} /> : null}
      {plate.state.phase === 'blocked' ? <Button label="Comprobar almacenamiento del plato" onPress={() => void plate.controller.recover()} /> : null}</View> : null}
    {copies?.state.message && !copying ? <View style={styles.header}><AppText accessibilityRole="alert">{copies.state.message}</AppText>
      {copies.state.phase !== 'idle' ? <Button label="Comprobar copia" onPress={() => void copies.controller.recover()} /> : null}</View> : null}
    {recipes?.state.message && !recipe ? <View style={styles.header}><AppText accessibilityRole="alert">{recipes.state.message}</AppText>
      {recipes.state.phase !== 'idle' ? <Button label="Comprobar la receta" onPress={() => void recipes.controller.recover()} /> : null}</View> : null}
    {plans?.state.message && !copying && !planned && !search ? <View style={styles.header}><AppText accessibilityRole="alert">{plans.state.message}</AppText>
      {plans.state.phase !== 'idle' ? <Button label="Comprobar lo previsto" onPress={() => void plans.controller.recover()} /> : null}</View> : null}
    {saved?.state.message&&!saved.state.open?<View style={styles.header}><AppText accessibilityRole="alert">{saved.state.message}</AppText>{saved.state.intent?<Button label="Revisar intento de guardadas" onPress={()=>saved.controller.showRecovery()}/>:null}{saved.state.phase==='blocked'?<Button label="Comprobar almacenamiento de guardadas" onPress={()=>void saved.controller.recover()}/>:null}</View>:null}
    {config?.state.message && !config.state.open ? <View style={styles.header}><AppText accessibilityRole="alert">{config.state.message}</AppText>{config.state.intent ? <Button label="Comprobar cambio guardado" onPress={()=>config.controller.showRecovery()} /> : null}{config.state.phase==='blocked'?<Button label="Comprobar cambio" onPress={()=>void config.controller.recover()}/>:null}</View>:null}
  </>;
  const metricBusy = !!metricEntry.undoing && !!writes && dayWriteInFlight(writes.state);
  // Everything this screen is saving, or just saved, for the one capsule above the tabs. What runs or failed goes before an older
  // confirmation of the same record.
  const tickets = oneEach([
    meals && mealTicket(meals.controller, meals.state), quick && quickTicket(quick.controller, quick.state), plate && plateTicket(plate.controller, plate.state),
    metricBusy ? plainTicket('metric', 'pending', 'Deshaciendo…', { testID: 'nutrition-metric-notice' }) : writes && metricTicket(writes.controller, writes.state),
    metricEntry.notice ? metricDoneTicket(metricEntry.notice, { disabled: !ready.writes || !!writes?.state.draft, onUndo: () => metricEntry.undoNotice(metricEntry.notice?.id), onClose: () => metricEntry.dismissNotice(metricEntry.notice?.id) })
      : metricEntry.elsewhere ? metricDoneTicket({ ...metricEntry.elsewhere, undo: null }, { disabled: false, onUndo: () => {}, onClose: () => metricEntry.dismissNotice(metricEntry.elsewhere?.id) }, true) : null,
    // One meal-side notice at a time: an add closed mid-way, a delete/undo running, its brief confirmation, or the meal with its «Deshacer».
    quick?.state.inlineKey && !quick.state.open ? plainTicket('quick', 'pending', 'Agregando…', { testID: 'nutrition-quick-pending' })
      : mealNotice.undoing ? plainTicket('meal', 'pending', mealNotice.undoing === 'undo' ? 'Deshaciendo…' : 'Eliminando…', { testID: 'nutrition-meal-pending' })
      : mealNotice.result ? plainTicket('meal', 'done', mealNotice.result.message, { key: mealNotice.result.id, testID: 'nutrition-meal-result' })
      : mealNotice.notice ? mealDoneTicket(mealNotice.notice, { disabled: !ready.meals || !!meals?.state.editor, onUndo: () => { if (mealNotice.notice) void mealNotice.undoNotice(mealNotice.notice.id); }, onClose: () => mealNotice.dismiss(mealNotice.notice?.id) })
      : mealNotice.elsewhere ? mealDoneTicket(mealNotice.elsewhere, { disabled: false, onUndo: () => {}, onClose: () => mealNotice.dismiss(mealNotice.elsewhere?.id) }, true) : null,
    copies?.state.phase === 'pending' && !copying ? plainTicket('copy', 'pending', copies.state.intent?.kind === 'undo' ? 'Deshaciendo…' : 'Comprobando…', { testID: 'nutrition-copy-pending' })
      : copyNotice.notice && !copying ? plainTicket('copy', 'done', copyNotice.notice.message, { key: copyNotice.notice.id, testID: 'nutrition-copy-notice', onDismiss: copyNotice.dismiss, dismissLabel: 'Descartar aviso de copia',
        action: copyNotice.notice.operationId ? { label: 'Deshacer', accessibilityLabel: 'Deshacer copia', disabled: !editable, onPress: copyNotice.undo } : undefined }) : null,
    recipes?.state.phase === 'pending' && !recipe ? plainTicket('recipe', 'pending', 'Comprobando…', { testID: 'nutrition-recipe-pending' })
      : recipeNotice.notice && !recipe ? plainTicket('recipe', 'done', recipeNotice.notice.message, { key: recipeNotice.notice.id, testID: 'nutrition-recipe-notice', onDismiss: recipeNotice.dismiss, dismissLabel: 'Descartar aviso de receta' }) : null,
    plans?.state.phase === 'pending' && !copying && !planned && !search ? plainTicket('plan', 'pending', plans.state.intent?.kind === 'undo' ? 'Deshaciendo…' : plans.state.intent?.kind === 'change' ? 'Guardando…' : 'Comprobando…', { testID: 'nutrition-plan-pending' })
      : planNotice.notice && !copying && !planned && !search ? plainTicket('plan', 'done', planNotice.notice.message, { key: planNotice.notice.id, testID: 'nutrition-plan-notice', onDismiss: planNotice.dismiss, dismissLabel: 'Descartar aviso de lo previsto',
        action: planNotice.notice.operationId ? { label: 'Deshacer', accessibilityLabel: 'Deshacer lo previsto', disabled: !editable, onPress: planNotice.undo } : undefined }) : null,
  ]);
  const showTodayControl = date !== today && !tickets.length;
  return <>
    <NutritionDayView revision={revision} date={date} today={today}
      bottomClearance={showTodayControl ? todayPillHeight + spacing.sm : 0}
      onSelect={setSelected} onServerToday={setToday}
      addControl={date > today ? plannable(date, today) ? <NutritionGlassButton icon="plus" label="Prever comida" wide onPress={editable ? () => openSearch(date) : undefined} /> : <></> : <NutritionAddMenu onSearch={ready.quick ? () => openSearch(date) : undefined} onManual={ready.meals ? () => meals?.controller.open(date) : undefined} onQuick={ready.quick ? () => quick?.controller.open(date) : undefined} onFood={ready.quick ? () => foods?.controller.open(date) : undefined} onPlate={ready.plate ? () => plate?.controller.open(date) : undefined} />}
      addChoices={statusBanners}
      highlightedMeal={mealNotice.notice?.meal.id} removal={{ removing: mealNotice.removing, removed: mealNotice.removed }}
      onConfigure={()=>router.push('/settings/stages')}
      onManageSaved={editable?()=>saved.controller.open():undefined}
      onManageFoods={editable ? () => foods.controller.open(null) : undefined}
      mealActions={ready.meals && meals && saved ? {
        edit: meal => meals.controller.open(date, meal),
        // "Repetir" loads it again today by default; the Día chip in the form moves it elsewhere.
        repeat: meal => meals.controller.repeat(today, meal),
        save: meal => saved.controller.prefill({ name: (meal.title || meal.description || '').slice(0, 120), description: meal.description ?? '',
          calories: meal.calories == null ? '' : String(Math.round(meal.calories)), ...Object.fromEntries((['proteinG', 'carbsG', 'fatG'] as const).map(k => [k, meal[k] == null ? '' : String(meal[k]).replace('.', ',')])) as Record<'proteinG' | 'carbsG' | 'fatG', string> }),
        remove: meal => void mealNotice.undo(meal, date),
      } : undefined}
      plannedActions={editable && plans ? { edit: meal => setPlanned({ meal, date, mode: 'edit' }), remove: meal => void plans.controller.remove(meal),
        ...(eatable(date, today) ? { eat: meal => setPlanned({ meal, date, mode: 'eat' }) } : {}) } : undefined}
      onCopy={editable ? setCopying : undefined}
      onRecipe={editable ? setRecipe : undefined}
      onHistory={client ? () => setSearchingHistory(true) : undefined}
      onMetric={ready.writes ? metricEntry.open : undefined}
      onActivity={editable ? data => writes.controller.open('metrics', data) : undefined}
      onContext={editable ? (data, field) => { setContextField(field); writes.controller.open('context', data); } : undefined} />
    {quick && !search?.confirming && !(foods?.state.open && foods.state.mode === 'register') ? <QuickEditor controller={quick.controller} state={quick.state} pins={pins ? { controller: pins.controller, state: pins.state } : null} externalLocked={!calm} onSaved={() => { quick.controller.close(); saved?.controller.open(); }}
      onEdit={option => { quick.controller.close(); void saved?.controller.openEdit(option.source.id); }} /> : null}
    {search && quick && foods && meals && plate && plans ? <AddSearchSheet plans={plans} search={search} onChange={setSearch} quick={quick} foods={foods} pinnedIds={pinnedIds}
      onManual={title => meals.controller.openTitled(search.date, title)} /> : null}
    {foods && quick && !foods.state.inside ? <FoodEditor controller={foods.controller} state={foods.state} quick={quick} onChoose={food => { quick.controller.open(foods.state.date!, foodQuickOption(food)); foods.controller.registration(); }} /> : null}
    {plate ? <PlateEditor food={foods ?? undefined} controller={plate.controller} state={plate.state} externalLocked={!calm && plate.state.phase === 'idle' && !plate.state.intent} /> : null}
    {saved?<SavedEditor controller={saved.controller} state={saved.state}/>:null}
    {planned && plans ? <PlannedSheet key={`${planned.meal.id}:${planned.mode}`} target={planned} controller={plans.controller} state={plans.state} onClose={() => setPlanned(null)} /> : null}
    {copying && copies && plans ? <CopySheet plans={plans} request={copying} controller={copies.controller} state={copies.state} onClose={() => setCopying(null)} /> : null}
    {recipe && recipes ? <RecipeSheet request={recipe} controller={recipes.controller} state={recipes.state} onClose={() => setRecipe(null)} /> : null}
    {searchingHistory ? <HistorySearchSheet client={client} onClose={() => setSearchingHistory(false)} onOpenDay={day => setSelected(day === today ? null : day)}
      onCopy={editable ? (sourceDate, meal) => setCopying({ sourceDate, title: 'Copiar comida', meals: [meal] }) : undefined} /> : null}
    {writes && metricEntry.entry && writes.state.draft && !writes.state.background ? <MetricEntrySheet id={metricEntry.entry.id} controller={writes.controller} state={writes.state} onClose={metricEntry.close} /> : null}
    {/* An undo from the notice never shows the full metrics editor; only a write that really needs recovery does. */}
    {writes && !metricEntry.entry && !writes.state.background && !metricBusy ? <DayWriteEditor controller={writes.controller} state={writes.state} contextField={contextField} /> : null}
    {/* Another day shown and no notice on screen: a discreet way back to today. */}
    {showTodayControl ? <TodayPill onPress={showToday} onHeight={setTodayPillHeight} /> : null}
    <NoticeOutlet placement="tab" tickets={tickets} />
    {meals ? <UnfinishedMealContext.Provider value={unfinished}><MealEditor controller={meals.controller} state={meals.state} /></UnfinishedMealContext.Provider> : null}
  </>;
}
const styles = StyleSheet.create({
  header: { gap: spacing.md }, topBar: { flexDirection: 'row', alignItems: 'center', gap: 8 }, title: { flex: 1, gap: 0 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
