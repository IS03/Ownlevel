import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { AppText, Button, PressFeedback, Surface, useOwnlevelTheme, brandTokens, useFieldSurface, Skeleton, SkeletonRows, DoneTextInput } from '@/design-system';
import { triggerHaptic } from '@/platform/haptics';
import type { QuickNutrients, QuickOption } from '@/api/nutrition-quick';
import { displayNutritionDate, nutritionToday } from './day-format';
import type { QuickController, QuickState } from './quick-controller';
import { MealSheet, mealShown as shown, mealSheetStyles as shared } from './meal-sheet';
import { MealTiming } from './meal-timing';
import { MealProjection, MomentMeals } from './meal-projection';
import { multipliable, QUICK_TIMES_MAX, quickEstimate, timesTitle } from './quick-model';
import { QuickLibrary, type QuickPins } from './quick-library';
import { MealDateControl } from './meal-date-control';
import { SaveButton } from './save-button';
import { SettingsSegmented } from '@/settings/native-segmented';
import { shortDay } from './copy-model';
import { loadTime } from './meal-timing-model';
import type { PlanController, PlanState } from './plan-controller';
import { planFromDraft, planRange } from './plan-model';
/** «Registrar» or «Prever» in the same confirmation. Planned, it writes no meal. */
export type QuickPlan = { on: boolean; onChange: (on: boolean) => void; controller: PlanController; state: PlanState };
const MODES = [{ value: 'register', label: 'Registrar' }, { value: 'plan', label: 'Prever' }] as const;
/** `pending`: an instant estimate the server is still confirming (muted, with the native spinner). */
export function MealNutrients({ value, pending = false }: { value: QuickNutrients; pending?: boolean }) {
  const { colors } = useOwnlevelTheme();
  return <View style={shared.totals}><View style={styles.total}><AppText numeric variant="title1" style={pending && { color: colors.textMuted }}>{shown(value.calories)} <AppText muted>kcal</AppText></AppText>
    {pending ? <ActivityIndicator color={colors.textMuted} accessibilityLabel="Confirmando valores" /> : null}</View>
    <AppText numeric muted variant="footnote">{`P ${shown(value.proteinG)} · C ${shown(value.carbsG)} · G ${shown(value.fatG)}`}</AppText></View>;
}
/**
 * `suggestions`: "Para vos" is hidden for now (Rápido shows only the saved meals); the code stays for later.
 * `pins` (#479): the account's pinned saved meals, from the same quick-options answer; null where pins do not apply.
 */
export function QuickEditor({ controller, state, embedded = false, onBack, onSaved, onEdit, externalLocked = false, suggestions = false, pins = null, plan }: { controller: QuickController; state: QuickState; embedded?: boolean; onBack?: () => void; onSaved?: () => void; onEdit?: (option: QuickOption) => void; externalLocked?: boolean; suggestions?: boolean; pins?: QuickPins; plan?: QuickPlan }) {
  const { colors } = useOwnlevelTheme();
  const fieldSurface = useFieldSurface();
  const draft = state.inlineKey ? null : state.draft;
  const estimate = draft ? quickEstimate(draft) : null;
  const planning = !!plan?.on, [planTime, setPlanTime] = useState<string | null>(null);
  const planRunning = plan?.state.phase === 'pending', planKept = !!plan && !planRunning && (!!plan.state.intent || plan.state.phase === 'blocked');
  const locked = planRunning || planKept || externalLocked || !!state.intent || state.phase !== 'idle' || !!state.inlineKey;
  const running = planRunning || state.phase === 'pending' || state.phase === 'loading';
  // Sent and confirmed while the day is re-read: still "saving" (no recovery choices flashing by).
  const saving = state.phase === 'pending' || (state.phase === 'confirmed' && !state.message);
  // Preview only: debounce quantity edits, cancel stale work in the controller.
  useEffect(() => {
    if (!state.open || !draft || locked || state.preview || state.previewLoading || state.message) return;
    const timer = setTimeout(() => void controller.requestPreview(), 250);
    return () => clearTimeout(timer);
  }, [controller, draft, locked, state.open, state.preview, state.previewLoading, state.message]);
  if (!state.open || !state.date) return null;
  const close = () => {
    // A "+" add in flight never holds the sheet: closing lets it finish in the background.
    if (state.inlineKey) { controller.close(); return; }
    if (running) return;
    if (!state.intent && !planKept && controller.dirty()) Alert.alert('¿Descartar ajustes?', 'Estas cantidades todavía no se registraron.', [
      { text: 'Seguir revisando', style: 'cancel' }, { text: 'Descartar', style: 'destructive', onPress: () => controller.close() },
    ]); else controller.close();
  };
  const back = () => {
    const action = onBack ?? (() => controller.back());
    if (running) return;
    if (controller.dirty() && !planKept) Alert.alert('¿Descartar ajustes?', 'Podés volver a elegir otra opción.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Descartar', style: 'destructive', onPress: action }]);
    else action();
  };
  // A real meal is of today or before; a planned one, of today or ahead. Changing the mode keeps the day when it fits both.
  const today = nutritionToday(), range = planRange(today);
  const switchMode = (mode: 'register' | 'plan') => {
    const on = mode === 'plan', date = state.date!;
    plan?.controller.clearMessage();
    if (on ? date < range.from : date > today) controller.changeDate(today);
    if (!on && draft && !draft.consumedAt && date >= today) controller.timing(draft.mealLabel, loadTime(today), true);
    plan?.onChange(on);
  };
  const kcal = state.preview ? ` · ${shown(state.preview.snapshot.calories)} kcal` : estimate && !state.message ? ` · ${shown(estimate.calories)} kcal` : '';
  // The quick-registration outcome and recovery (unchanged content). Under the review; in the library, at the top of the list
  // (not its footer): with 200 saved meals the footer is ~200 rows away, while every + is locked waiting for this very answer.
  const status = <>
    {state.message && state.message !== 'Comida registrada.' ? <AppText accessibilityRole="alert" selectable>{state.message}</AppText> : null}
    {state.phase === 'idle' && !state.preview && !state.previewLoading && state.message && state.draft ? <Button label="Reintentar vista previa" onPress={() => void controller.requestPreview()} variant="quiet" /> : null}
    {state.phase === 'conflict' ? <Surface>{state.truth ? <><AppText variant="headline">La opción cambió</AppText><AppText>{state.truth.name}</AppText><MealNutrients value={state.truth} /><Button label="Revisar la versión actual" onPress={() => { controller.reviewTruth(); void controller.requestPreview(); }} /></> : <AppText>No hay una opción actual confirmada. Conservamos tus cantidades.</AppText>}<Button label="Actualizar fuente" disabled={state.optionsLoading} onPress={() => void controller.loadOptions()} variant="quiet" /><Button label="Elegir otra opción" onPress={() => { controller.back(); }} variant="quiet" /></Surface> : null}
    {['uncertain', 'confirmed', 'blocked'].includes(state.phase) && !saving ? <Button label={state.intent?.receipt ? 'Actualizar datos confirmados' : 'Comprobar intento guardado'} onPress={() => void controller.recover()} /> : null}
    {state.intent && !saving ? <Button label="Volver al día · conservar intento" disabled={running} onPress={close} variant="quiet" /> : null}
  </>;
  const destination = !draft && !state.intent ? <AppText muted variant="caption">Destino · {displayNutritionDate(state.date)}</AppText> : null;
  // The library is always mounted (hidden during a review), so its query, view, letter and scroll survive the way back.
  const library = <QuickLibrary state={state} controller={controller} pins={pins} locked={locked} suggestions={suggestions} onSaved={onSaved} onEdit={onEdit} status={draft ? null : status} footer={destination} />;
  return <MealSheet list={library} listHidden={!!draft} title={draft?.option.name ?? 'Rápido'} subtitle={draft ? draft.option.source.kind === 'food' ? `Alimento · ${shown(draft.option.items[0].quantity, 3)} ${draft.option.items[0].unit} = ${shown(draft.option.calories)} kcal` : draft.option.templateType === 'composite' ? `Guardada · ${draft.option.items.length} ingredientes` : 'Ajustar comida' : undefined}
    onClose={draft && !state.intent ? back : close} onDismiss={close} dismissable={!!state.inlineKey || (!state.intent && !controller.dirty())}
    back={!!draft && !state.intent} running={running && !state.inlineKey} embedded={embedded} testID="quick-meal-editor"
    right={<MealDateControl date={state.date} range={planning ? range : undefined} disabled={locked} onChange={date => controller.changeDate(date)} />}>
    {draft ? <>
      {plan ? <SettingsSegmented accessibilityLabel="Registrar o prever" options={MODES} value={planning ? 'plan' : 'register'} disabled={locked} onChange={switchMode} /> : null}
      {draft.option.items.map(item => {
        const value = draft.quantities[item.id], numeric = Number(value?.replace(',', '.')), step = draft.option.source.kind === 'food' ? item.quantity : ['g', 'ml'].includes(item.unit.toLowerCase()) ? 10 : Math.min(item.quantity, 1);
        const change = (delta: number) => { if (!locked && Number.isFinite(numeric)) { triggerHaptic('stepperChange'); controller.change(item.id, String(Math.max(draft.option.source.kind === 'food' ? 0.001 : 0.01, Math.round((numeric + delta * step) * 1000) / 1000)).replace('.', ',')); } };
        return <View key={item.id} style={[shared.row, draft.option.source.kind === 'food' && styles.foodQuantity]}>
          {draft.option.source.kind !== 'food' ? <View style={shared.text}><AppText variant="headline">{item.label}</AppText><AppText muted numeric variant="caption">{shown(state.preview?.items.find(i => i.id === item.id)?.calories)} kcal</AppText></View> : null}
          <View style={[styles.stepper, { backgroundColor: colors.surface }]}>
            <PressFeedback variant="control" radius={brandTokens.radius.button} accessibilityRole="button" accessibilityLabel={`Restar ${item.label}`} disabled={locked || numeric <= step} onPress={() => change(-1)} style={styles.step}><AppText muted>−</AppText></PressFeedback>
            <View style={{ alignItems: 'center', flexShrink: 1 }}><DoneTextInput accessibilityLabel={`Cantidad de ${item.label}`} editable={!locked} keyboardType="decimal-pad" selectTextOnFocus value={value} onChangeText={v => controller.change(item.id, v)} style={[styles.quantity, draft.option.source.kind === 'food' && shared.number, { color: colors.text }]} /><AppText muted variant="caption">{item.unit}</AppText></View>
            <PressFeedback variant="control" radius={brandTokens.radius.button} accessibilityRole="button" accessibilityLabel={`Sumar ${item.label}`} disabled={locked} onPress={() => change(1)} style={styles.step}><AppText>+</AppText></PressFeedback>
          </View>
          {state.errors[item.id] ? <AppText accessibilityRole="alert">{state.errors[item.id]}</AppText> : null}
        </View>;
      })}
      {draft.option.source.kind === 'food' ? <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>{[1, 2, 3, 4].map(m => Math.round(draft.option.items[0].quantity * m * 1000) / 1000).map(n => <PressFeedback key={n} variant="control" radius={brandTokens.radius.button} accessibilityRole="button" accessibilityLabel={`Cantidad ${n}`} disabled={locked} onPress={() => controller.change(draft.option.items[0].id, String(n))} style={[styles.chip, { backgroundColor: Number(draft.quantities[draft.option.items[0].id]?.replace(',', '.')) === n ? colors.brandSubtle : colors.surface }]}><AppText numeric>{n}</AppText></PressFeedback>)}</View> : null}
      {state.previousDraft?.option.items.length ? <Surface><AppText variant="label">Tus cantidades anteriores, para revisar</AppText>{state.previousDraft.option.items.map(i => <AppText key={i.id}>{`${i.label}: ${state.previousDraft!.quantities[i.id]} ${i.unit}`}</AppText>)}</Surface> : null}
      {/* The same blocks stay put: an instant estimate first, then the server's confirmed preview. */}
      {state.preview ? <MealNutrients value={state.preview.snapshot} /> : estimate && !state.message ? <MealNutrients value={estimate} pending /> : state.previewLoading ? <Skeleton label="Calculando vista previa"><SkeletonRows count={2} detail={false} card /></Skeleton> : null}
      {multipliable(draft.option) ? <View style={styles.portions} testID="quick-portions">
        <View style={shared.text}><AppText variant="headline">Porciones</AppText>
          {draft.times ? <AppText muted variant="caption">{`Se registra como ${timesTitle(draft.option.name, draft.times)}`}</AppText> : null}</View>
        <View style={[styles.stepper, fieldSurface]}>
          <PressFeedback variant="control" radius={brandTokens.radius.button} accessibilityRole="button" accessibilityLabel="Una porción menos" disabled={locked || !draft.times} onPress={() => { triggerHaptic('stepperChange'); controller.portions((draft.times ?? 1) - 1); }} style={styles.step}><AppText muted={!draft.times}>−</AppText></PressFeedback>
          <AppText numeric variant="headline" style={styles.count} accessibilityLabel={`${draft.times ?? 1} ${draft.times ? 'porciones' : 'porción'}`}>{String(draft.times ?? 1)}</AppText>
          <PressFeedback variant="control" radius={brandTokens.radius.button} accessibilityRole="button" accessibilityLabel="Una porción más" disabled={locked || (draft.times ?? 1) >= QUICK_TIMES_MAX} onPress={() => { triggerHaptic('stepperChange'); controller.portions((draft.times ?? 1) + 1); }} style={styles.step}><AppText>+</AppText></PressFeedback>
        </View>
      </View> : null}
      {planning ? <MealTiming date={state.date} value={{ mealLabel: draft.mealLabel, ...(planTime ? { consumedAt: `${state.date}T${planTime}:00-03:00` } : {}) }} disabled={locked} onClear={() => setPlanTime(null)}
        onChange={(label, time, declared) => { if (declared && time) setPlanTime(time.slice(11, 16)); else controller.timing(label); }} />
        : <MealTiming date={state.date} value={draft} disabled={locked} onChange={(label, time, declared) => controller.timing(label, time, declared)} />}
      {planning ? null : state.preview ? <View testID="quick-preview"><MealProjection date={state.date} nutrients={state.preview.snapshot} /></View>
        : estimate && !state.message ? <View testID="quick-estimate"><MealProjection date={state.date} nutrients={estimate} pending /></View> : null}
      {planning ? null : <MomentMeals date={state.date} moment={draft.mealLabel} />}
      {planning && plan.state.message ? <AppText accessibilityRole="alert">{plan.state.message}</AppText> : null}
      <View style={shared.footer}>
        {planning ? planKept ? <Button label="Comprobar" onPress={() => void plan.controller.recover()} />
          : <SaveButton state={planRunning ? 'saving' : 'idle'} disabled={locked || !state.preview || state.previewLoading} label={`Prever para ${shortDay(state.date, today)}${kcal}`}
            onPress={() => { const intent = planFromDraft(draft, planTime); if (intent) void plan.controller.create(intent); }} />
        : <SaveButton state={saving && !state.inlineKey ? 'saving' : 'idle'} disabled={locked || !state.preview || state.previewLoading} label={`Agregar al día${kcal}`} onPress={() => void controller.save('register', true)} />}
        {draft.option.source.kind === 'suggestion' && !planning ? <Button disabled={locked || !state.preview || state.previewLoading} label="Guardar como habitual" onPress={() => void controller.save('saveSuggestion')} variant="quiet" /> : null}
      </View>
    </> : null}
    {draft ? status : null}
  </MealSheet>;
}
const styles = StyleSheet.create({ portions: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }, count: { minWidth: 32, textAlign: 'center' }, total: { flexDirection: 'row', alignItems: 'center', gap: 8 }, stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingVertical: 4, flexShrink: 1 }, step: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, quantity: { fontSize: brandTokens.typeScale.body.fontSize, fontWeight: '600', textAlign: 'center', minWidth: 50, maxWidth: 180, fontVariant: ['tabular-nums'] }, foodQuantity: { justifyContent: 'center', flexWrap: 'wrap' }, chip: { minWidth: 50, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' } });
