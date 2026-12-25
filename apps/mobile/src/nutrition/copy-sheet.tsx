import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useMobileApi } from '@/api';
import { AppText, Button, SaveButton, brandTokens, spacing, useOwnlevelTheme } from '@/design-system';
import type { MealCopyController, CopyState } from './copy-controller';
import { copyIntent, copyPlan, mealCount, pickerStart, shortDay, type CopyRequest, type CopySum } from './copy-model';
import { CopyTime } from './copy-time';
import { amount, number, nutritionToday } from './day-format';
import { useNutritionDayResource } from './day-resource';
import type { PlanController, PlanState } from './plan-controller';
import { planFromCopy, planRange } from './plan-model';
import { MealDateControl } from './meal-date-control';
import { mealTitle } from './meal-detail-sheet';
import { MealSheet, mealSheetStyles as shared } from './meal-sheet';

const total = ({ value, missing }: CopySum, unit: string) => `${amount(value, unit)}${value !== null && missing ? ' · parcial' : ''}`;

/** «Copiar a…»: pick the day (one ahead only takes them as planned), see what goes, confirm. Everything is copied or nothing is. */
export function CopySheet({ request, controller, state, plans, onClose }: { plans: { controller: PlanController; state: PlanState }; request: CopyRequest; controller: MealCopyController; state: CopyState; onClose: () => void }) {
  const { client } = useMobileApi();
  const { colors } = useOwnlevelTheme(), stacked = useWindowDimensions().fontScale > 1.3;
  const [visible, setVisible] = useState(true);
  const [date, setDate] = useState(() => nutritionToday());
  const [times, setTimes] = useState<Record<string, string | null>>({});
  // Confirmed: the sheet leaves and the day's notice takes over, with its «Deshacer».
  const { controller: planner } = plans;
  useEffect(() => controller.subscribeConfirmed(() => setVisible(false)), [controller]);
  useEffect(() => planner.subscribeConfirmed(() => setVisible(false)), [planner]);
  useEffect(() => { controller.clearMessage(); planner.clearMessage(); }, [controller, planner]);
  const today = nutritionToday(), ahead = date > today, plan = copyPlan(request);
  const { state: day } = useNutritionDayResource(client, date);
  const target = day.status === 'ready' ? day.current.data : day.status === 'unavailable' ? day.previous?.data : undefined;
  // One historical summary closes the day to meals. If the day cannot be read, the server still refuses it.
  const summary = target?.nutrition.status === 'ok' && target.nutrition.data.dayState === 'recorded' && target.nutrition.data.meals.some(meal => meal.entryKind !== 'meal');
  const active = ahead ? plans.state : state, checker = ahead ? planner : controller;
  const running = active.phase === 'pending', kept = !!active.intent && !running, locked = [state, plans.state].some(s => s.phase !== 'idle' || !!s.intent);
  const notes = [
    plan.withoutCalories ? `${mealCount(plan.withoutCalories)} sin calorías no se ${plan.withoutCalories === 1 ? 'copia' : 'copian'}.` : null,
    plan.tooMany ? 'Se copian hasta 50 comidas por vez.' : null,
    ahead ? 'Quedan como previstas: cuentan recién cuando marcás «Lo comí».' : null,
    date === request.sourceDate && !summary ? 'Ya están en este día: se van a sumar otra vez.' : null,
  ].filter((note): note is string => note !== null);
  const line = [styles.line, stacked && styles.stacked];
  return <MealSheet title={request.title} subtitle={`Desde ${shortDay(request.sourceDate, today)}`} visible={visible} onClosed={onClose} onClose={() => { if (!running) setVisible(false); }}
    dismissable={!running} running={running} testID="meal-copy-sheet" right={<MealDateControl date={date} range={{ to: planRange(today).to }} disabled={locked} onChange={next => { setDate(next); controller.clearMessage(); planner.clearMessage(); }} />}>
    {plan.groups.map(group => <View key={group.key} testID={`meal-copy-group-${group.key}`}>
      {group.label || date < today ? <View style={[line, styles.groupHeading]}>
        <AppText muted variant="footnote" style={styles.groupLabel}>{group.label ?? 'Comidas'}</AppText>
        {date < today ? <CopyTime moment={group.label ?? 'las comidas'} value={times[group.key] ?? null} initial={pickerStart(group.key)} disabled={locked} onChange={time => setTimes(current => ({ ...current, [group.key]: time }))} /> : null}
      </View> : null}
      {group.meals.map((meal, index) => <View key={meal.id} accessible accessibilityLabel={`${mealTitle(meal)}, ${amount(meal.calories, 'kcal')}`}
        style={[line, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
        <AppText style={stacked ? undefined : styles.name}>{mealTitle(meal)}</AppText><AppText muted numeric>{amount(meal.calories, 'kcal')}</AppText>
      </View>)}
    </View>)}
    <View style={styles.totals} testID="meal-copy-totals">
      <AppText numeric variant="headline">Total · {number(plan.totals.calories.value ?? 0)} kcal</AppText>
      <AppText muted numeric variant="footnote">{`Proteína ${total(plan.totals.proteinG, 'g')}\nCarbohidratos ${total(plan.totals.carbsG, 'g')}\nGrasas ${total(plan.totals.fatG, 'g')}`}</AppText>
    </View>
    {notes.map(note => <AppText key={note} muted variant="footnote">{note}</AppText>)}
    {summary ? <AppText accessibilityRole="alert">Ese día tiene un resumen histórico y no admite comidas. Elegí otra fecha.</AppText> : null}
    {active.message ? <AppText accessibilityRole="alert">{active.message}</AppText> : null}
    <View style={shared.footer}>
      {kept || active.phase === 'blocked' ? <Button label="Comprobar" onPress={() => void checker.recover()} />
        : <SaveButton label={`${ahead ? 'Prever' : 'Copiar'} ${mealCount(plan.meals.length)} ${ahead ? 'para' : 'a'} ${shortDay(date, today)}`} numeric state={running ? 'saving' : 'idle'} disabled={locked || summary || day.status === 'loading' || !plan.meals.length || plan.tooMany}
          onPress={() => void (ahead ? planner.create(planFromCopy(request, date)) : controller.copy(key => copyIntent(request, date, times, key)))} />}
    </View>
  </MealSheet>;
}
const styles = StyleSheet.create({
  line: { minHeight: brandTokens.layout.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.sm },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: spacing.xs }, name: { flex: 1 },
  groupHeading: { paddingVertical: 0 }, groupLabel: { fontWeight: '600' }, totals: { gap: spacing.xs },
});
