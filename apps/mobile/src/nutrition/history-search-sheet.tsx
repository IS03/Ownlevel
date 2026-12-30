import { useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import type { MobileApiClient } from '@/api/client';
import type { NutritionDayMeal } from '@/api/nutrition-day';
import { HISTORY_QUERY_MAX } from '@/api/nutrition-history';
import { AppText, BlockError, Button, LinkRow, PressFeedback, Skeleton, SkeletonRows, brandTokens, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { copyable } from './copy-model';
import { amount, displayNutritionDate } from './day-format';
import { mealTitle } from './meal-detail-sheet';
import { MealSearch, MealSheet, mealSheetStyles as shared } from './meal-sheet';
import { mealMoments } from './meal-timing-model';
import { useHistorySearch } from './use-history-search';

type Chosen = { date: string; meal: NutritionDayMeal };
const moment = (meal: NutritionDayMeal) => { const label = meal.mealLabel ?? meal.automaticMealLabel; return label ? mealMoments[label] : null; };
/** The second line of a meal, when it says something the title does not (a plate lists its foods here). */
const detail = (meal: NutritionDayMeal) => meal.title && meal.description && meal.description !== meal.title ? meal.description : null;

/**
 * «Buscar en el historial» (#1004, N4): the registered meals of any day, by name or by what they carried. Reading only;
 * reusing one is the person's own «Copiar a…», with its confirmation and its «Deshacer».
 */
export function HistorySearchSheet({ client, onClose, onCopy, onOpenDay }: {
  client: MobileApiClient | null; onClose: () => void;
  /** Undefined while another write is pending: nothing new starts then. */
  onCopy?: (date: string, meal: NutritionDayMeal) => void;
  onOpenDay: (date: string) => void;
}) {
  const { colors } = useOwnlevelTheme(), stacked = useWindowDimensions().fontScale > 1.3;
  const [visible, setVisible] = useState(true);
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<Chosen | null>(null);
  // iOS cannot present a sheet while another one is leaving: what comes next waits for this one's dismissal.
  const next = useRef<(() => void) | null>(null);
  const leave = (action: () => void) => { next.current = action; setVisible(false); };
  const search = useHistorySearch(client, text);
  const meal = chosen?.meal;

  return <MealSheet title={meal ? mealTitle(meal) : 'Buscar en el historial'} subtitle={chosen ? displayNutritionDate(chosen.date) : undefined} back={!!chosen}
    visible={visible} onClosed={() => { onClose(); next.current?.(); next.current = null; }} dismissable={!chosen}
    onClose={() => { if (chosen) setChosen(null); else setVisible(false); }} testID="history-search">
    {chosen && meal ? <View style={styles.block} testID="history-search-detail">
      {detail(meal) ? <AppText>{detail(meal)}</AppText> : null}
      {moment(meal) ? <AppText muted>{moment(meal)}</AppText> : null}
      <AppText numeric variant="headline">{amount(meal.calories, 'kcal')}</AppText>
      <AppText muted numeric>{`Proteína ${amount(meal.proteinG, 'g')}\nCarbohidratos ${amount(meal.carbsG, 'g')}\nGrasas ${amount(meal.fatG, 'g')}`}</AppText>
      {!copyable([meal]).length ? <AppText muted variant="footnote">Sin calorías no se puede copiar.</AppText>
        : onCopy ? <Button label="Copiar a…" onPress={() => { const { date, meal: source } = chosen; leave(() => onCopy(date, source)); }} testID="history-search-copy" />
          : <AppText muted variant="footnote">Hay un cambio pendiente. Resolvelo antes de copiar.</AppText>}
      <LinkRow label="Ver ese día" onPress={() => { const { date } = chosen; leave(() => onOpenDay(date)); }} testID="history-search-day" />
    </View> : <>
      <MealSearch label="Buscar en tus registros" value={text} onChange={value => setText(value.slice(0, HISTORY_QUERY_MAX))} />
      {search.status === 'idle' ? <AppText muted>Escribí una comida o un alimento. Se busca en todos tus días.</AppText> : null}
      {search.status === 'loading' ? <Skeleton label="Buscando" testID="history-search-loading"><SkeletonRows count={4} /></Skeleton> : null}
      {search.status === 'failed' ? <BlockError message="No pudimos buscar en tu historial." onRetry={search.retry} testID="history-search-failed" /> : null}
      {search.status === 'ready' && !search.days.length ? <AppText muted accessibilityLiveRegion="polite" testID="history-search-empty">{`No encontramos «${search.query}» en tu historial.`}</AppText> : null}
      {search.days.map(day => <View key={day.date}>
        <AppText accessibilityRole="header" muted variant="footnote" style={styles.dayLabel}>{displayNutritionDate(day.date)}</AppText>
        {day.meals.map(item => <PressFeedback key={item.id} variant="row" radius={radius.inner} accessibilityRole="button" testID={`history-result-${item.id}`}
          accessibilityLabel={`${mealTitle(item)}, ${amount(item.calories, 'kilocalorías')}, ${displayNutritionDate(day.date)}`} onPress={() => setChosen({ date: day.date, meal: item })}
          style={[shared.row, styles.result, { borderColor: colors.border }, stacked && styles.stacked]}>
          <View style={stacked ? styles.stackedText : shared.text}>
            <AppText>{mealTitle(item)}</AppText>
            {detail(item) ? <AppText muted variant="footnote" numberOfLines={stacked ? undefined : 2}>{detail(item)}</AppText> : null}
          </View>
          <AppText muted numeric variant="subheadline">{amount(item.calories, 'kcal')}</AppText>
        </PressFeedback>)}
      </View>)}
      {search.more === 'failed' ? <BlockError message="No pudimos traer más días." onRetry={search.loadMore} testID="history-search-more-failed" />
        : search.hasMore ? <Button label={search.more === 'loading' ? 'Buscando…' : 'Ver días anteriores'} variant="quiet" disabled={search.more === 'loading'} onPress={search.loadMore} /> : null}
    </>}
  </MealSheet>;
}
const styles = StyleSheet.create({
  block: { gap: spacing.md }, dayLabel: { fontWeight: '600' }, result: { borderBottomWidth: StyleSheet.hairlineWidth },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: brandTokens.space.xs }, stackedText: { alignSelf: 'stretch', gap: 2 },
});
