import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { RECIPE_MEALS_MAX, RECIPE_MEALS_MIN, RECIPE_NAME_MAX } from '@/api/nutrition-saved';
import { AppTextInput, AppIcon, AppText, Button, PressFeedback, SaveButton, brandTokens, radius, spacing, useFieldSurface, useOwnlevelTheme } from '@/design-system';
import { haptics } from '@/platform/haptics';
import { mealCount, shortDay, type CopyRequest } from './copy-model';
import { amount, nutritionToday } from './day-format';
import { mealGroups } from './meal-groups';
import { mealTitle } from './meal-detail-sheet';
import { MealSheet, mealSheetStyles as shared } from './meal-sheet';
import type { RecipeController, RecipeState } from './recipe-controller';
import { recipeIntent, recipeMeals, recipeTotals, type RecipeTotal } from './recipe-model';

const macro = ({ value }: RecipeTotal) => amount(value, 'g');

/**
 * «Guardar como receta»: choose the meals of the day, name them and keep them together as one composite saved meal. The
 * meals stay exactly as they were.
 */
export function RecipeSheet({ request, controller, state, onClose }: { request: CopyRequest; controller: RecipeController; state: RecipeState; onClose: () => void }) {
  const { colors } = useOwnlevelTheme(), stacked = useWindowDimensions().fontScale > 1.3;
  const fieldSurface = useFieldSurface();
  const [visible, setVisible] = useState(true);
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => controller.subscribeConfirmed(() => setVisible(false)), [controller]);
  useEffect(() => { controller.clearMessage(); }, [controller]);
  const usable = recipeMeals(request.meals), picked = usable.filter(meal => chosen.has(meal.id));
  const left = request.meals.filter(meal => meal.entryKind === 'meal').length - usable.length;
  const running = state.phase === 'pending', kept = !!state.intent && !running, locked = state.phase !== 'idle' || !!state.intent;
  const totals = recipeTotals(picked);
  const missing = picked.length && [totals.proteinG, totals.carbsG, totals.fatG].some(total => total.missing);
  const toggle = (id: string) => {
    haptics.selection();
    setChosen(current => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  };
  const notes = [
    left ? `${mealCount(left)} sin calorías cargadas no ${left === 1 ? 'puede' : 'pueden'} ser parte de una receta.` : null,
    picked.length >= RECIPE_MEALS_MIN && totals.calories.value === 0 ? 'Una receta necesita al menos una comida con calorías.' : null,
    picked.length > RECIPE_MEALS_MAX ? `Una receta admite hasta ${RECIPE_MEALS_MAX} comidas.` : null,
    missing ? 'Si a una comida le falta un macro, la receta queda sin ese dato.' : null,
    'Cada comida queda como un ingrediente. Las comidas del día no cambian.',
  ].filter((note): note is string => note !== null);
  return <MealSheet title="Guardar como receta" subtitle={`Desde ${shortDay(request.sourceDate, nutritionToday())}`} visible={visible} onClosed={onClose}
    onClose={() => { if (!running) setVisible(false); }} dismissable={!running && !chosen.size && !name} running={running} testID="meal-recipe-sheet">
    <AppTextInput accessibilityLabel="Nombre de la receta" placeholder="Nombre de la receta" placeholderTextColor={colors.textMuted} editable={!locked} value={name} maxLength={RECIPE_NAME_MAX}
      onChangeText={value => { setName(value); controller.clearMessage(); }} style={[shared.input, { ...fieldSurface, color: colors.text }]} testID="meal-recipe-name" />
    {mealGroups(usable).filter(group => group.meals.length > 0).map(group => <View key={group.key}>
      {group.label ? <AppText muted variant="footnote" style={styles.groupLabel}>{group.label}</AppText> : null}
      {group.meals.map((meal, index) => {
        const on = chosen.has(meal.id);
        return <PressFeedback key={meal.id} variant="row" radius={radius.inner} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: locked }} disabled={locked}
          accessibilityLabel={`${mealTitle(meal)}, ${amount(meal.calories, 'kcal')}`} onPress={() => toggle(meal.id)} testID={`meal-recipe-${meal.id}`}
          style={[styles.line, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
          <View style={[styles.mark, { borderColor: on ? colors.primary : colors.border }]}>{on ? <AppIcon name="checkmark" size={17} color={colors.primary} /> : null}</View>
          <View style={[styles.text, !stacked && styles.wide]}>
            <AppText style={stacked ? undefined : styles.name}>{mealTitle(meal)}</AppText><AppText muted numeric>{amount(meal.calories, 'kcal')}</AppText>
          </View>
        </PressFeedback>;
      })}
    </View>)}
    <View style={styles.totals} testID="meal-recipe-totals">
      <AppText numeric variant="headline">Total · {amount(picked.length ? totals.calories.value : null, 'kcal')}</AppText>
      <AppText muted numeric variant="footnote">{`Proteína ${macro(totals.proteinG)}\nCarbohidratos ${macro(totals.carbsG)}\nGrasas ${macro(totals.fatG)}`}</AppText>
    </View>
    {notes.map(note => <AppText key={note} muted variant="footnote">{note}</AppText>)}
    {state.message ? <AppText accessibilityRole="alert">{state.message}</AppText> : null}
    <View style={shared.footer}>
      {kept || state.phase === 'blocked' ? <Button label="Comprobar" onPress={() => void controller.recover()} />
        : <SaveButton label={picked.length >= RECIPE_MEALS_MIN ? `Guardar receta · ${mealCount(picked.length)}` : `Elegí al menos ${RECIPE_MEALS_MIN} comidas`} numeric
          state={running ? 'saving' : 'idle'} disabled={locked || !recipeIntent(request, chosen, name, 'check')} testID="meal-recipe-save"
          onPress={() => void controller.create(key => recipeIntent(request, chosen, name, key))} />}
      {picked.length >= RECIPE_MEALS_MIN && !name.trim() ? <AppText muted variant="footnote" style={styles.center}>Poné un nombre para guardarla.</AppText> : null}
    </View>
  </MealSheet>;
}
const styles = StyleSheet.create({
  line: { minHeight: brandTokens.layout.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  mark: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: spacing.xs }, wide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }, name: { flex: 1 },
  groupLabel: { fontWeight: '600' }, totals: { gap: spacing.xs }, center: { textAlign: 'center' },
});
