import { useState } from 'react';
import { Alert, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import type { PlannedMeal } from '@/api/nutrition-plan';
import { AppText, PressFeedback, brandTokens, radius, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { TrainingContextMenu } from '@/training/routine-context-menu';
import type { TrainingMenuAction } from '@/training/routine-context-menu.types';
import { amount, number } from './day-format';
import { plannedTitle } from './plan-model';

export type PlannedActions = { edit: (meal: PlannedMeal) => void; remove: (meal: PlannedMeal) => void; /** Absent on a day that has not come, or is more than a week old. */ eat?: (meal: PlannedMeal) => void };
export function confirmRemovePlanned(meal: PlannedMeal, remove: () => void) {
  Alert.alert('¿Quitar lo previsto?', plannedTitle(meal), [{ text: 'Cancelar', style: 'cancel' }, { text: 'Quitar', style: 'destructive', onPress: remove }]);
}
/** What was planned and not eaten: the meal row muted, said in words too («Previsto»), never counted. The same whether the day is ahead or gone. */
export function PlannedRow({ meal, divider, actions }: { meal: PlannedMeal; divider: boolean; actions?: PlannedActions }) {
  const { colors } = useOwnlevelTheme(), reduced = useReduceMotion(), column = useWindowDimensions().fontScale <= 1.3;
  const [width, setWidth] = useState(0);
  const title = plannedTitle(meal);
  const eat = actions?.eat && (() => actions.eat!(meal)), remove = actions && (() => confirmRemovePlanned(meal, () => actions.remove(meal)));
  const menu: TrainingMenuAction[] = actions ? [
    ...(eat ? [{ label: 'Lo comí', symbol: 'checkmark' as const, onPress: eat }] : []),
    { label: 'Editar', symbol: 'pencil', onPress: () => actions.edit(meal) },
    { label: 'Quitar', symbol: 'trash', onPress: remove!, separated: true, destructive: true },
  ] : [];
  const row = <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" disabled={!actions} accessibilityState={{ disabled: !actions }}
    accessibilityLabel={`Previsto: ${title}, ${amount(meal.calories, 'kcal')}${meal.time ? `, ${meal.time}` : ''}`} accessibilityHint="Abre para editar. Mantené apretado para ver acciones."
    accessibilityActions={menu.map(action => ({ name: action.label, label: action.label }))} onAccessibilityAction={event => menu.find(action => action.label === event.nativeEvent.actionName)?.onPress()}
    onPress={() => actions?.edit(meal)} style={styles.row}>
    {column ? <AppText muted numeric variant="footnote" style={styles.clock}>{meal.time ?? '—'}</AppText> : null}
    <View style={styles.text}>
      <AppText muted numberOfLines={2}>{title}</AppText>
      <AppText muted numeric variant="caption">{`Previsto${column || !meal.time ? '' : ` · ${meal.time}`} · ${number(meal.calories)} kcal`}</AppText>
    </View>
  </PressFeedback>;
  return <Animated.View layout={reduced ? undefined : LinearTransition.duration(brandTokens.motion.duration.base)} exiting={FadeOut.duration(brandTokens.motion.duration.fast)}
    testID={`planned-meal-${meal.id}`} style={[styles.line, !column && styles.stacked]}>
    {divider ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
    {/* «Lo comí» sits beside the row, not inside it: two buttons, two touches. */}
    <View style={styles.main} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {actions ? <TrainingContextMenu width={width} disabled={false} name={title} onOpen={() => actions.edit(meal)} actions={menu}>{row}</TrainingContextMenu> : row}
    </View>
    {eat ? <PressFeedback variant="text" accessibilityRole="button" accessibilityLabel={`Lo comí: ${title}`} onPress={eat} style={[styles.eat, !column && styles.eatStacked]} testID={`planned-eat-${meal.id}`}>
      <AppText variant="subheadline" style={{ color: colors.primary, fontWeight: '600' }}>Lo comí</AppText>
    </PressFeedback> : null}
  </Animated.View>;
}
const styles = StyleSheet.create({
  // The same gutter as a meal row, so names and times line up.
  line: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -12 }, stacked: { flexDirection: 'column', alignItems: 'stretch' }, main: { flexGrow: 1, flexShrink: 1 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, paddingHorizontal: 12 }, clock: { width: 44, paddingTop: 2 }, text: { flex: 1, gap: 4 },
  eat: { minHeight: brandTokens.layout.minTouch, justifyContent: 'center', paddingHorizontal: 12 }, eatStacked: { alignSelf: 'flex-start' },
  divider: { position: 'absolute', top: 0, left: 12, right: 12, height: StyleSheet.hairlineWidth },
});
