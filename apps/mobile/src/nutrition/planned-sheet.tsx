import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useMobileApi } from '@/api';
import type { PlannedMeal } from '@/api/nutrition-plan';
import { AppText, Button, DoneTextInput, PressFeedback, SaveButton, brandTokens, useFieldSurface, useOwnlevelTheme } from '@/design-system';
import { triggerHaptic } from '@/platform/haptics';
import { shortDay } from './copy-model';
import { nutritionToday } from './day-format';
import { MealDateControl } from './meal-date-control';
import { MealSheet, mealShown as shown, mealSheetStyles as shared } from './meal-sheet';
import { MealTiming } from './meal-timing';
import { loadTime, suggestedMealLabel } from './meal-timing-model';
import type { PlanController, PlanState } from './plan-controller';
import { parsePlanQuantity, plannable, plannedTitle, plannedValues, planRange } from './plan-model';
import { confirmRemovePlanned } from './planned-row';
import { MealNutrients } from './quick-editor';
import { usePlannedMeals } from './use-plan-controller';

export type PlannedTarget = { meal: PlannedMeal; date: string; mode: 'edit' | 'eat' };
const clock = (instant?: string) => instant?.slice(11, 16) ?? null;

/** One planned meal: edit it, or «Lo comí», which reviews quantity and time before it becomes a meal of that day. */
export function PlannedSheet({ target, controller, state, onClose }: { target: PlannedTarget; controller: PlanController; state: PlanState; onClose: () => void }) {
  const { client } = useMobileApi();
  const { colors } = useOwnlevelTheme(), field = useFieldSurface();
  const { mode, date } = target, eating = mode === 'eat', today = nutritionToday();
  // The version that is stored now: after a refusal the next attempt goes with what was just read.
  const meal = usePlannedMeals(client, date).meals?.find(row => row.id === target.meal.id) ?? target.meal;
  const [visible, setVisible] = useState(true);
  const [quantity, setQuantity] = useState(() => String(target.meal.quantity).replace('.', ','));
  const [day, setDay] = useState(date);
  const [label, setLabel] = useState(target.meal.mealLabel ?? (eating ? suggestedMealLabel(date) ?? null : null));
  // The planned time is never proposed as the real one: today it is now; on a past day it is chosen, or there is none.
  const [time, setTime] = useState(eating ? clock(loadTime(date)) : target.meal.time);
  useEffect(() => { controller.clearMessage(); return controller.subscribeConfirmed(() => setVisible(false)); }, [controller]);
  const running = state.phase === 'pending', kept = !running && (!!state.intent || state.phase === 'blocked'), locked = state.phase !== 'idle' || !!state.intent;
  const parsed = parsePlanQuantity(quantity), values = parsed === null ? null : plannedValues(meal, parsed), valid = !!values && values.calories > 0;
  const step = meal.unit === null ? 0.5 : ['g', 'ml'].includes(meal.unit.toLowerCase()) ? 10 : 1;
  const move = (delta: number) => { if (parsed === null) return; triggerHaptic('stepperChange'); setQuantity(String(Math.round((parsed + delta * step) * 1000) / 1000).replace('.', ',')); };
  const unit = meal.unit ?? (parsed === 1 ? 'porción' : 'porciones');
  const save = () => { if (parsed === null) return; void (eating ? controller.eat(meal, { quantity: parsed, mealLabel: label, time }) : controller.edit(meal, { date: day, mealLabel: label, time, quantity: parsed })); };
  return <MealSheet title={plannedTitle(meal)} subtitle={`Previsto · ${shortDay(date, today)}`} visible={visible} onClosed={onClose} onClose={() => { if (!running) setVisible(false); }} dismissable={!running} running={running} testID="planned-sheet"
    right={eating || !plannable(date, today) ? undefined : <MealDateControl date={day} range={planRange(today)} disabled={locked} onChange={setDay} />}>
    <View style={styles.center}><View style={[styles.stepper, field]}>
      <PressFeedback variant="control" radius={brandTokens.radius.button} accessibilityRole="button" accessibilityLabel="Menos cantidad" disabled={locked || parsed === null || parsed <= step} onPress={() => move(-1)} style={styles.step}><AppText muted>−</AppText></PressFeedback>
      <View style={styles.amount}><DoneTextInput accessibilityLabel={`Cantidad, ${unit}`} editable={!locked} keyboardType="decimal-pad" selectTextOnFocus value={quantity} onChangeText={setQuantity} style={[styles.quantity, { color: colors.text }]} /><AppText muted variant="caption">{unit}</AppText></View>
      <PressFeedback variant="control" radius={brandTokens.radius.button} accessibilityRole="button" accessibilityLabel="Más cantidad" disabled={locked || parsed === null} onPress={() => move(1)} style={styles.step}><AppText>+</AppText></PressFeedback>
    </View></View>
    {values ? <MealNutrients value={values} /> : <AppText accessibilityRole="alert">Ingresá una cantidad positiva, con hasta tres decimales.</AppText>}
    <MealTiming date={date} value={{ mealLabel: label, ...(time ? { consumedAt: `${date}T${time}:00-03:00` } : {}) }} disabled={locked} onClear={eating && date === today ? undefined : () => setTime(null)}
      onChange={(next, instant, declared) => { setLabel(next ?? null); if (declared && instant) setTime(clock(instant)); }} />
    {!eating && meal.source === 'changed' && !kept ? <View testID="planned-changed"><AppText muted variant="footnote">Cambió desde que la previste.</AppText>
      <Button label="Traer los valores actuales" variant="quiet" disabled={locked} onPress={() => void controller.refresh(meal)} /></View> : null}
    {state.message ? <AppText accessibilityRole="alert">{state.message}</AppText> : null}
    <View style={shared.footer}>
      {kept ? <Button label="Comprobar" onPress={() => void controller.recover()} />
        : <SaveButton numeric state={running ? 'saving' : 'idle'} disabled={locked || !valid} label={eating ? `Registrar${values ? ` · ${shown(values.calories)} kcal` : ''}` : 'Guardar'} onPress={save} />}
      {eating || kept ? null : <Button label="Quitar" variant="quiet" disabled={locked} onPress={() => confirmRemovePlanned(meal, () => void controller.remove(meal))} />}
    </View>
  </MealSheet>;
}
const styles = StyleSheet.create({
  center: { alignItems: 'center' }, stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: brandTokens.radius.button, paddingVertical: 4, flexShrink: 1 },
  step: { minWidth: brandTokens.layout.minTouch, minHeight: brandTokens.layout.minTouch, alignItems: 'center', justifyContent: 'center' }, amount: { alignItems: 'center', flexShrink: 1 },
  quantity: { ...brandTokens.typeScale.title1, textAlign: 'center', minWidth: 72, maxWidth: 180, fontVariant: ['tabular-nums'] },
});
