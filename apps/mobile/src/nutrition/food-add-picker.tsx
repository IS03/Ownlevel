import { useContext, useMemo } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { BlockError, PressFeedback, Skeleton, SkeletonRows, brandTokens, radius, useOwnlevelTheme } from '@/design-system';
import type { PersonalFood } from '@/api/nutrition-food';
import type { FoodController, FoodState } from './food-controller';
import { FoodListEmpty, FoodListTitle, FoodRowContent, macros, portion } from './food-row';
import { MealSheet, MealSearch, mealShown as shown, mealSheetStyles as shared } from './meal-sheet';
import { MealDateControl } from './meal-date-control';

/** «Alimento por cantidad»: the person's own foods. Tapping one opens its amount; «Nuevo alimento» sits next to the title. */
export function FoodAddPicker({ controller, state, onChoose, onClose }: { controller: FoodController; state: FoodState; onChoose: (food: PersonalFood) => void; onClose: () => void }) {
  const { colors } = useOwnlevelTheme(), locked = state.phase !== 'idle' || !!state.intent;
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const { foods } = state, text = state.search.trim();
  const create = locked ? undefined : (name: string) => controller.begin(undefined, name);
  const total = useMemo(() => state.catalog?.filter(food => food.isActive).length, [state.catalog]);
  const header = <View style={styles.header}>
    <MealSearch label="Buscar alimento" value={state.search} onChange={search => controller.query(search)} />
    {/* Its name starts as what was searched only when nothing matched: an existing one is already in the list. */}
    <FoodListTitle title="Tus alimentos" count={text ? foods?.length : total} onNew={create && (() => create(foods?.length ? '' : text))} />
    {state.listLoading && !foods ? <Skeleton label="Cargando alimentos" testID="food-add-picker-loading"><SkeletonRows count={5} /></Skeleton> : null}
    {state.listError ? <BlockError message={foods ? 'No pudimos actualizar tus alimentos. Mostramos la última lectura.' : 'No pudimos leer tus alimentos.'} onRetry={() => void controller.load()} testID="food-add-picker-failed" /> : null}
  </View>;
  return <MealSheet embedded title="Alimento" onClose={onClose} testID="food-add-picker" right={<MealDateControl date={state.date!} disabled={locked} onChange={date => controller.changeDate(date)} />}
    list={<FlatList data={foods ?? []} keyExtractor={food => food.id} testID="food-add-picker-list" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}
      initialNumToRender={20} windowSize={9} contentContainerStyle={{ paddingHorizontal: brandTokens.layout.screenPadding, paddingBottom: Math.max(bottomInset, 12) + brandTokens.layout.screenPadding }}
      ListHeaderComponent={header}
      ListEmptyComponent={foods && !state.listLoading && !state.listError ? <FoodListEmpty text={text} none="Todavía no tenés alimentos." onCreate={create} /> : null}
      renderItem={({ item: food }) => {
        const usable = food.calories !== null && food.calories > 0, amount = portion(food.servingQuantity, food.servingUnit);
        return <PressFeedback variant="row" radius={radius.inner} accessibilityRole="button" accessibilityLabel={`Usar ${food.name}`} accessibilityValue={{ text: usable ? `${amount}, ${shown(food.calories)} kilocalorías` : 'sin calorías' }}
          disabled={locked || state.listError || !food.isActive || !usable} onPress={() => onChoose(food)} style={[shared.row, styles.row, { borderColor: colors.border }]}>
          <FoodRowContent name={food.name} quantity={usable ? amount : null} calories={food.calories}
            detail={usable ? `${macros(food)}${food.precisionLevel === 'estimated' ? ' · estimado' : ''}` : 'Completá calorías para poder agregarlo.'} />
        </PressFeedback>;
      }} />} />;
}
const styles = StyleSheet.create({ header: { gap: brandTokens.space.sm }, row: { borderBottomWidth: StyleSheet.hairlineWidth } });
