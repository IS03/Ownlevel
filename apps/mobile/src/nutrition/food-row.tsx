import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText, brandTokens } from '@/design-system';
import { mealShown as shown, mealSheetStyles as shared } from './meal-sheet';

type Nutrients = { calories: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null };
/** «100 g», «1,5 unidad»: how much the values are for. */
export const portion = (quantity: number | null | undefined, unit: string | null | undefined) => quantity == null ? null : `${shown(quantity, 3)} ${unit ?? ''}`.trim();
export const macros = (n: Nutrients) => `P ${shown(n.proteinG)} · C ${shown(n.carbsG)} · G ${shown(n.fatG)}`;

/**
 * #1016 · What a meal or a food says in a list, the same everywhere it can be added: the name first, then how much it is
 * (when that is known) next to its macros in grey, and the calories as the one number that stands out. Large text stacks it.
 */
export function FoodRowContent({ name, quantity, detail, calories, caption }: {
  name: string; quantity?: string | null; detail: string; calories: number | null;
  /** One quiet word under the calories: what kind of thing it is, or when it was last eaten. */
  caption?: string | null;
}) {
  const stacked = useWindowDimensions().fontScale > 1.3;
  return <View style={[styles.content, stacked && styles.stacked]}>
    <View style={stacked ? styles.wide : shared.text}>
      <AppText variant="body">{name}</AppText>
      <AppText muted numeric variant="footnote">{quantity ? <><AppText numeric variant="footnote" style={styles.quantity}>{quantity}</AppText>{` · ${detail}`}</> : detail}</AppText>
    </View>
    <View style={stacked ? styles.inline : styles.value}>
      <AppText numeric variant="subheadline" style={styles.calories}>{shown(calories)}<AppText muted variant="footnote"> kcal</AppText></AppText>
      {caption ? <AppText muted variant="caption">{caption}</AppText> : null}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  content: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: brandTokens.space.sm }, stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: brandTokens.space.xxs },
  wide: { alignSelf: 'stretch', gap: 2 }, value: { alignItems: 'flex-end', gap: 2 }, inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: brandTokens.space.xs },
  quantity: { fontWeight: '500' }, calories: { fontWeight: '600' },
});
